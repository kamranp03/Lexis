"""Daily Lexis Cloud AI limit per user (UTC days)."""
from datetime import datetime, timezone

from sqlalchemy import select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.ai.providers import AIConfigError
from app.config import settings
from app.models.user import AIUsageORM


def _today():
    return datetime.now(timezone.utc).date()


async def used_today(db: AsyncSession, user_id: int) -> int:
    row = (await db.execute(
        select(AIUsageORM.count).where(AIUsageORM.user_id == user_id, AIUsageORM.day == _today())
    )).scalar_one_or_none()
    return row or 0


async def consume_cloud_request(db: AsyncSession, user_id: int) -> None:
    """Count one Cloud AI request, or raise AIConfigError if today's limit is used up."""
    limit = settings.CLOUD_AI_DAILY_LIMIT
    if limit <= 0:
        return
    day = _today()

    # Make sure today's row exists (another request may create it at the same time).
    if (await db.execute(select(AIUsageORM.id).where(AIUsageORM.user_id == user_id, AIUsageORM.day == day))).first() is None:
        db.add(AIUsageORM(user_id=user_id, day=day, count=0))
        try:
            await db.commit()
        except IntegrityError:
            await db.rollback()

    # Atomic: only increments while under the limit, so concurrent requests can't overshoot.
    result = await db.execute(
        update(AIUsageORM)
        .where(AIUsageORM.user_id == user_id, AIUsageORM.day == day, AIUsageORM.count < limit)
        .values(count=AIUsageORM.count + 1)
    )
    await db.commit()
    if result.rowcount == 0:
        alternatives = "add your own API key in AI Settings"
        if not settings.is_web:
            alternatives = "use Private Local AI or " + alternatives
        raise AIConfigError(
            f"You've used today's {limit} free Lexis Cloud AI requests. "
            f"They reset at midnight UTC. Meanwhile you can {alternatives} (no limit)."
        )

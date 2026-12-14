from sqlalchemy import Column, ForeignKey, Integer, String, Text

from app.database import Base
from app.services.crypto import EncryptedString


class AISettingsORM(Base):
    """Which AI answers. One row per user."""
    __tablename__ = "ai_settings"

    id = Column(Integer, primary_key=True, autoincrement=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), unique=True)
    mode = Column(String, nullable=False, default="cloud")      # cloud | local | own_key
    own_key_provider = Column(String, nullable=False, default="openai")  # openai | claude | groq
    models = Column(Text, nullable=False, default="{}")          # JSON {provider: model}
    api_keys = Column(EncryptedString, nullable=False, default="{}")  # JSON {provider: key}, encrypted

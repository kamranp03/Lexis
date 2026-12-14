"""Entry point of the packaged desktop backend (PyInstaller builds this file).

The app shell starts it as:  lexis-backend --port <free port>
with DESKTOP_TOKEN / DATA_DIR / CORS_ORIGINS in the environment.
It exits when the shell closes its stdin (app closed or crashed), so no
orphan server is left running.
"""
import argparse
import os
import sys
import threading


def _exit_when_parent_closes_stdin() -> None:
    try:
        sys.stdin.read()  # blocks until the pipe is closed
    finally:
        os._exit(0)


def main() -> None:
    parser = argparse.ArgumentParser(description="Lexis desktop backend")
    parser.add_argument("--port", type=int, default=8765)
    parser.add_argument("--no-stdin-watch", action="store_true", help="keep running when stdin closes")
    args = parser.parse_args()

    os.environ.setdefault("APP_MODE", "desktop")
    if os.environ["APP_MODE"] != "desktop":
        sys.exit("The desktop backend only runs with APP_MODE=desktop")

    if not args.no_stdin_watch and sys.stdin is not None:
        threading.Thread(target=_exit_when_parent_closes_stdin, daemon=True).start()

    import uvicorn

    from app.main import app

    # 127.0.0.1 only: never reachable from the network.
    uvicorn.run(app, host="127.0.0.1", port=args.port, log_level="warning")


if __name__ == "__main__":
    main()

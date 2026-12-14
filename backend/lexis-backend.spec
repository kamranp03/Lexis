# PyInstaller spec for the desktop backend.  Build:  pyinstaller lexis-backend.spec
# Output: dist/lexis-backend/ (folder build: starts faster than one-file and
# isn't unpacked to a temp folder on every launch). The Tauri app ships this folder.
from PyInstaller.utils.hooks import collect_submodules, copy_metadata

hiddenimports = (
    # DB drivers are imported lazily inside functions
    ["psycopg2", "pymysql", "pymongo", "oracledb", "dns.resolver"]
    + collect_submodules("app")
    + collect_submodules("uvicorn")
    + [
        "aiosqlite",
        "sqlalchemy.dialects.sqlite.aiosqlite",
        "keyring.backends.Windows",
        "keyring.backends.macOS",
        "keyring.backends.SecretService",
        "keyring.backends.fail",
    ]
)

datas = []
# Packages that read their own version via importlib.metadata at import time
for pkg in ("langchain-core", "langgraph", "langsmith", "keyring", "openai", "anthropic"):
    datas += copy_metadata(pkg)

a = Analysis(
    ["desktop_main.py"],
    pathex=["."],
    hiddenimports=hiddenimports,
    datas=datas,
    excludes=["tkinter", "pytest", "asyncpg"],  # asyncpg: web-only (Postgres for app data)
    noarchive=False,
)
pyz = PYZ(a.pure)
exe = EXE(
    pyz, a.scripts, [],
    exclude_binaries=True,
    name="lexis-backend",
    console=True,   # needs a real stdin (exit-on-close); the app shell hides the window
    upx=False,
)
coll = COLLECT(exe, a.binaries, a.datas, name="lexis-backend", upx=False)

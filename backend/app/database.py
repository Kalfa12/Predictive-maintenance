from sqlalchemy import create_engine
from sqlalchemy.ext.declarative import declarative_base
from sqlalchemy.orm import sessionmaker
import os

DATABASE_URL = os.getenv("DATABASE_URL", "postgresql://admin:adminpassword@localhost:5432/maintenance")

# Fallback to SQLite if PostgreSQL is not available (local dev without Docker)
if "postgresql" in DATABASE_URL:
    try:
        _test_engine = create_engine(DATABASE_URL)
        _test_engine.connect().close()
    except Exception:
        SQLITE_PATH = os.path.join(os.path.dirname(os.path.dirname(__file__)), "maintenance.db")
        DATABASE_URL = f"sqlite:///{SQLITE_PATH}"
        print(f"⚠ PostgreSQL unavailable — using SQLite: {SQLITE_PATH}")

connect_args = {"check_same_thread": False} if DATABASE_URL.startswith("sqlite") else {}
engine = create_engine(DATABASE_URL, connect_args=connect_args)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

Base = declarative_base()

def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()

import socket

from sqlalchemy import create_engine, event
from sqlalchemy.orm import declarative_base, sessionmaker
from app.core.config import settings

_db_url = settings.db_url

# MySQL en producción: pool persistente. SQLite en dev: check_same_thread=False.
if _db_url.startswith("sqlite"):
    engine = create_engine(
        _db_url,
        connect_args={"check_same_thread": False},
        pool_pre_ping=True,
    )
else:
    engine = create_engine(
        _db_url,
        pool_pre_ping=True,
        # El servidor remoto cierra conexiones tras 20 s inactivas y reconectar
        # cuesta varios viajes de red. Se amplía solo para estas sesiones y se
        # reciclan antes de ese límite.
        connect_args={"init_command": "SET SESSION wait_timeout = 1800"},
        pool_recycle=1500,
        pool_size=10,
        max_overflow=20,
        pool_use_lifo=True,  # reutiliza primero la conexión más reciente
    )

    @event.listens_for(engine, "connect")
    def _keep_idle_connection_alive(dbapi_connection, _record):
        """Detecta en ~2 min un corte de red silencioso mientras está inactiva."""
        sock = getattr(dbapi_connection, "_sock", None)
        if isinstance(sock, socket.socket) and hasattr(socket, "TCP_KEEPIDLE"):
            sock.setsockopt(socket.SOL_SOCKET, socket.SO_KEEPALIVE, 1)
            sock.setsockopt(socket.IPPROTO_TCP, socket.TCP_KEEPIDLE, 60)
            sock.setsockopt(socket.IPPROTO_TCP, socket.TCP_KEEPINTVL, 15)
            sock.setsockopt(socket.IPPROTO_TCP, socket.TCP_KEEPCNT, 4)

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

Base = declarative_base()

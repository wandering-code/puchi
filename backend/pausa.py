"""Dejar un libro en pausa y retomarlo (#163).

La pausa no es un estado más: es una marca (paused_at) sobre Leyendo o
Releyendo. Así la Puchi anterior, que no la conoce, lo sigue viendo como
Leyendo, y al retomarlo se vuelve a lo que era sin tener que recordarlo aparte.
"""
from datetime import datetime, timedelta, timezone

from database import Activity, PersonalShelf

LEYENDO = ("reading", "rereading")
# Retomarlo solo se cuenta a los demás si llevaba parado más que esto.
SE_CUENTA = timedelta(days=7)
# Lo que se corrige enseguida no deja rastro en la actividad.
SIN_QUERER = timedelta(hours=24)
RECIEN = timedelta(minutes=15)


def _ahora():
    return datetime.now(timezone.utc).replace(tzinfo=None)


def _borrar(db, e, tipo, margen):
    return db.query(Activity).filter(
        Activity.player_id == e.player_id, Activity.book_id == e.book_id,
        Activity.event_type == tipo, Activity.created_at >= _ahora() - margen,
    ).delete(synchronize_session=False)


def pausar(db, e: PersonalShelf) -> bool:
    """Devuelve si ha tocado la actividad."""
    if e.status not in LEYENDO or e.paused_at:
        return False
    e.paused_at = _ahora()
    # Pasarlo a Leyendo solo para poder pausarlo no es empezarlo.
    return bool(_borrar(db, e, "resumed", SIN_QUERER) + _borrar(db, e, "started", RECIEN))


def quitar(e: PersonalShelf) -> timedelta:
    """Quita la pausa y apunta los días parados, que no cuentan en el ritmo."""
    if not e.paused_at:
        return timedelta(0)
    parado = max(timedelta(0), _ahora() - e.paused_at)
    e.paused_days = (e.paused_days or 0) + parado.days
    e.paused_at = None
    return parado


def retomar(db, e: PersonalShelf) -> bool:
    """Devuelve si hay actividad nueva."""
    if quitar(e) <= SE_CUENTA:
        return False
    db.add(Activity(player_id=e.player_id, book_id=e.book_id, event_type="resumed"))
    return True

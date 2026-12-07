"""Eventos de temporada (Halloween, Navidad…): cuáles están puestos para todos.

Cada evento tiene sus fechas en el frontend (src/eventos). Aquí solo se guarda
lo que el admin decide por encima del calendario, para cada uno:

- "calendario": sale en sus fechas (lo de siempre, y lo que vale si no se ha
  tocado nada).
- "siempre":    sale ya, sea la fecha que sea.
- "nunca":      no sale ni en sus fechas.

Encima de esto, cada persona sigue pudiendo quitarse la decoración en
Ajustes. Y el admin puede ver uno solo para él (eso va en su propia
personalización, no aquí).
"""
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.orm import Session

from auth import require_admin
from database import GlobalSetting, Player, get_db

router = APIRouter(prefix="/eventos", tags=["eventos"])

CLAVE = "eventos"
MODOS = ("calendario", "siempre", "nunca")


def _modos(db: Session) -> dict:
    fila = db.get(GlobalSetting, CLAVE)
    return dict(fila.value or {}) if fila else {}


@router.get("")
def ver_eventos(db: Session = Depends(get_db)):
    """Público: lo necesita también el login, antes de entrar. No dice nada
    de nadie, solo qué decoración lleva la app."""
    return {"modos": _modos(db)}


class ModosEventos(BaseModel):
    modos: dict[str, str]


@router.put("")
def poner_eventos(body: ModosEventos, db: Session = Depends(get_db), _: Player = Depends(require_admin)):
    for evento, modo in body.modos.items():
        if modo not in MODOS:
            raise HTTPException(status_code=400, detail=f"Modo no válido para {evento}: {modo}")
    fila = db.get(GlobalSetting, CLAVE)
    if not fila:
        fila = GlobalSetting(key=CLAVE, value={})
        db.add(fila)
    # "calendario" es el valor por defecto: no hace falta guardarlo.
    fila.value = {e: m for e, m in {**(fila.value or {}), **body.modos}.items() if m != "calendario"}
    fila.updated_at = datetime.now(timezone.utc)
    db.commit()
    return {"modos": dict(fila.value)}

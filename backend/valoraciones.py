"""La nota que le ponen a un libro lectores de fuera de Puchi (#143).

Sale de Hardcover (hardcover.app): media y número de votos. Necesita
HARDCOVER_API_KEY; sin ella no hay nota y ya está.

Vale para cualquier libro, esté guardado en Puchi o sea un resultado de la
búsqueda: se busca por ISBN y, si no sale o casi no tiene votos (la edición
española suele estar suelta), también por título y autor. Se guarda en la
base de datos: las fichas no pueden esperar a otra web cada vez, y Hardcover
corta a las 60 peticiones por minuto.
"""
import asyncio
import difflib
import logging
import os
import re
import time
import unicodedata
from collections import deque
from datetime import datetime, timedelta, timezone
from typing import Optional

import httpx
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from auth import get_current_player
from database import Book, ExternalRating, Player, SessionLocal, get_db

router = APIRouter(tags=["valoraciones"])
log = logging.getLogger("uvicorn.error")

HARDCOVER_API_KEY = (os.getenv("HARDCOVER_API_KEY") or "").strip()
URL = "https://api.hardcover.app/v1/graphql"
VALE = timedelta(days=7)          # con nota
VALE_SIN_NOTA = timedelta(days=1)
POCOS_VOTOS = 10                  # por debajo se mira también por título
POR_MINUTO = 50                   # el tope es 60

_ultimas: deque[float] = deque()
_en_marcha: dict[str, asyncio.Task] = {}


class NoDisponible(Exception):
    """Hardcover no ha contestado bien: no es lo mismo que no tener nota."""


def _plano(s: Optional[str]) -> str:
    s = unicodedata.normalize("NFD", (s or "").lower())
    s = "".join(c for c in s if unicodedata.category(c) != "Mn")
    return re.sub(r"[^a-z0-9]+", " ", s).strip()


def _titulo_corto(titulo: Optional[str]) -> str:
    """Sin subtítulo, saga ni edición, que cambian de una fuente a otra."""
    return re.split(r"\s*[:(\[·/]", titulo or "")[0].strip() or (titulo or "").strip()


def _comparten_autor(a: str, b: str) -> bool:
    palabras = lambda s: {w for w in _plano(s).split() if len(w) > 2}
    return bool(palabras(a) & palabras(b))


def _isbn(s: Optional[str]) -> Optional[str]:
    limpio = re.sub(r"[^0-9Xx]", "", s or "").upper()
    return limpio if len(limpio) in (10, 13) else None


async def _pedir(client: httpx.AsyncClient, query: str, variables: dict) -> dict:
    ahora = time.monotonic()
    while _ultimas and ahora - _ultimas[0] > 60:
        _ultimas.popleft()
    if len(_ultimas) >= POR_MINUTO:
        raise NoDisponible("demasiadas peticiones en un minuto")
    _ultimas.append(ahora)
    clave = HARDCOVER_API_KEY if HARDCOVER_API_KEY.lower().startswith("bearer ") else f"Bearer {HARDCOVER_API_KEY}"
    try:
        r = await client.post(URL, json={"query": query, "variables": variables}, headers={"authorization": clave}, timeout=8)
        datos = r.json() if r.status_code == 200 else {}
    except Exception as e:
        raise NoDisponible(type(e).__name__) from e
    if not datos.get("data"):
        raise NoDisponible(f"respuesta {r.status_code}")
    return datos["data"]


POR_ISBN = """query($i: String!) {
  editions(where: {_or: [{isbn_13: {_eq: $i}}, {isbn_10: {_eq: $i}}]}, limit: 5) {
    book { rating ratings_count contributions { author { name } } }
  }
}"""
POR_TITULO = """query($q: String!) {
  search(query: $q, query_type: "Book", per_page: 5) { results }
}"""


async def _buscar(titulo: str, autor: Optional[str], isbn: Optional[str], original: Optional[str]) -> tuple[Optional[float], int]:
    """(media, votos) de la ficha con más votos que sea este libro."""
    nota, votos = None, 0

    def probar(n, v):
        nonlocal nota, votos
        if n and (v or 0) > votos:
            nota, votos = float(n), int(v)

    async with httpx.AsyncClient() as client:
        if isbn:
            for e in (await _pedir(client, POR_ISBN, {"i": isbn})).get("editions") or []:
                b = e.get("book") or {}
                autores = " ".join((c.get("author") or {}).get("name") or "" for c in b.get("contributions") or [])
                # Hay fichas guardadas con el ISBN de otro libro.
                if not autor or not autores or _comparten_autor(autor, autores):
                    probar(b.get("rating"), b.get("ratings_count"))
        # Sin autor, un título no basta para saber qué libro es.
        if votos < POCOS_VOTOS and autor:
            for t in dict.fromkeys(_titulo_corto(x) for x in (titulo, original) if x):
                res = (await _pedir(client, POR_TITULO, {"q": f"{t} {autor}"})).get("search") or {}
                for h in (res.get("results") or {}).get("hits") or []:
                    d = h.get("document") or {}
                    if not _comparten_autor(autor, " ".join(d.get("author_names") or [])):
                        continue
                    titulos = [d.get("title"), *(d.get("alternative_titles") or [])]
                    if any(_mismo_titulo(t, x) for x in titulos if x):
                        probar(d.get("rating"), d.get("ratings_count"))
                if votos >= POCOS_VOTOS:
                    break
    return nota, votos


def _mismo_titulo(a: str, b: str) -> bool:
    for x, y in ((_plano(a), _plano(b)), (_plano(_titulo_corto(a)), _plano(_titulo_corto(b)))):
        if not x or not y:
            continue
        if x == y:
            return True
        # "Tomo 1" y "Tomo 2" se parecen muchísimo y son dos libros.
        if re.findall(r"\d+", x) == re.findall(r"\d+", y) and difflib.SequenceMatcher(None, x, y).ratio() >= 0.88:
            return True
    return False


async def _calcular(clave: str, titulo, autor, isbn, original) -> tuple[Optional[float], int]:
    """Aparte de la petición y con su propia sesión: si se cierra la ficha a
    medias, lo pedido se guarda igual."""
    nota, votos = await _buscar(titulo, autor, isbn, original)
    db = SessionLocal()
    try:
        db.merge(ExternalRating(key=clave, rating=nota, votes=votos, fetched_at=datetime.now(timezone.utc).replace(tzinfo=None)))
        db.commit()
    finally:
        db.close()
    return nota, votos


@router.get("/external-rating")
async def nota_de_fuera(
    book_id: Optional[int] = None,
    title: Optional[str] = None,
    author: Optional[str] = None,
    isbn: Optional[str] = None,
    db: Session = Depends(get_db),
    _: Player = Depends(get_current_player),
):
    original = None
    if book_id:
        libro = db.query(Book).filter(Book.id == book_id).first()
        if not libro:
            raise HTTPException(404, "Libro no encontrado")
        title, author, isbn, original = libro.title, libro.author, libro.isbn, libro.original_title
    if not (title or "").strip():
        raise HTTPException(400, "Falta el título")
    isbn = _isbn(isbn)
    # Con los datos y no con el id: si se corrige la ficha se vuelve a buscar.
    clave = f"{_plano(title) or title.strip().lower()}|{_plano(author)}|{isbn or ''}"[:500]

    guardada = db.get(ExternalRating, clave)
    if guardada:
        edad = datetime.now(timezone.utc).replace(tzinfo=None) - guardada.fetched_at
        if edad < (VALE if guardada.votes else VALE_SIN_NOTA):
            return _salida(guardada.rating, guardada.votes)
    vieja = (guardada.rating, guardada.votes) if guardada else (None, 0)
    db.close()   # no se retiene una conexión mientras contesta Hardcover
    if not HARDCOVER_API_KEY:
        return _salida(*vieja)

    tarea = _en_marcha.get(clave)
    if tarea is None:
        tarea = _en_marcha[clave] = asyncio.create_task(_calcular(clave, title, author, isbn, original))
        tarea.add_done_callback(lambda t: (_en_marcha.pop(clave, None), t.cancelled() or t.exception()))
    try:
        return _salida(*await asyncio.shield(tarea))
    except NoDisponible as e:
        log.warning("Hardcover no responde: %s", e)
        if vieja[1]:
            return _salida(*vieja)
        raise HTTPException(503, "Ahora no se puede consultar la nota")


def _salida(nota: Optional[float], votos: int) -> dict:
    return {"rating": round(nota, 2) if nota and votos else None, "votes": votos or 0, "source": "Hardcover"}

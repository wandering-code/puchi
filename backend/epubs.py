"""Los EPUB que sube cada uno a sus libros, y el lector de la app.

Cada EPUB es SOLO de quien lo sube: nadie más lo lee ni sabe que está, tampoco
el admin. Por eso aquí no hay ninguna ruta que acepte otro jugador: todas miran
el de quien pregunta. Son aparte de los de los audiolibros (audiolibros.py).
"""
import hashlib
import json
import os
import shutil
import uuid
import zipfile
from functools import lru_cache
from typing import Literal, Optional

from fastapi import APIRouter, Depends, File, HTTPException, Query, Response, UploadFile
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from auth import get_current_player
from database import Activity, Audiobook, AudiobookBook, Book, Highlight, PersonalShelf, Player, PlayerEpub, get_db
from epub_lectura import IMAGENES, VERSION, EpubMalo, buscar, preparar, situar
from pausa import retomar
from ws_manager import manager

router = APIRouter(prefix="/epubs", tags=["epubs"])

# Dentro de datos/, como los audiolibros: fuera de uploads/, que lo sirve a
# cualquiera, y dentro de la copia de seguridad de cada noche.
DIR = os.path.join(os.path.dirname(__file__), "datos", "epubs")
MAX_EPUB = 60 * 1024 * 1024
# Al añadir de más no cabe: son marcas para volver, no un resumen del libro.
MAX_MARCAS = 500


def _ruta(player_id: int, huella: str, ext: str) -> str:
    return os.path.join(DIR, str(player_id), f"{huella}.{ext}")


def borrar_todos(player_id: int) -> None:
    """Al borrar la cuenta. Las filas se van solas (ON DELETE CASCADE)."""
    shutil.rmtree(os.path.join(DIR, str(player_id)), ignore_errors=True)


def _escribir(ruta: str, datos: bytes) -> None:
    os.makedirs(os.path.dirname(ruta), exist_ok=True)
    temporal = f"{ruta}.{uuid.uuid4().hex}.tmp"
    with open(temporal, "wb") as f:
        f.write(datos)
    os.replace(temporal, ruta)


def _preparar(player_id: int, huella: str, datos: bytes) -> dict:
    try:
        libro = preparar(datos)
    except EpubMalo as e:
        raise HTTPException(status_code=422, detail=str(e))
    except Exception:
        raise HTTPException(status_code=422, detail="No se ha podido leer el EPUB")
    _escribir(_ruta(player_id, huella, "json"), json.dumps(libro, ensure_ascii=False).encode("utf-8", "replace"))
    return libro


@lru_cache(maxsize=6)
def _abrir(player_id: int, huella: str) -> dict:
    try:
        with open(_ruta(player_id, huella, "json"), encoding="utf-8") as f:
            libro = json.load(f)
        if libro.get("version") == VERSION:
            return libro
    except (OSError, ValueError):
        pass
    try:
        with open(_ruta(player_id, huella, "epub"), "rb") as f:
            datos = f.read()
    except OSError:
        raise HTTPException(status_code=410, detail="El EPUB ya no está en el servidor. Vuelve a subirlo.")
    return _preparar(player_id, huella, datos)


def _mio(db: Session, p: Player, book_id: int) -> PlayerEpub:
    e = db.query(PlayerEpub).filter(PlayerEpub.player_id == p.id, PlayerEpub.book_id == book_id).first()
    if not e:
        raise HTTPException(status_code=404, detail="No has subido el EPUB de este libro")
    return e


def _copia(db: Session, p: Player, book_id: int) -> Optional[PersonalShelf]:
    return db.query(PersonalShelf).filter(PersonalShelf.player_id == p.id, PersonalShelf.book_id == book_id).first()


def _ficha(e: PlayerEpub) -> dict:
    return {"book_id": e.book_id, "v": e.epub_hash[:16], "title": e.title, "author": e.author, "size": e.size,
            "frac": e.pos_frac}


@router.get("")
def los_mios(db: Session = Depends(get_db), p: Player = Depends(get_current_player)):
    return [_ficha(e) for e in db.query(PlayerEpub).filter(PlayerEpub.player_id == p.id).all()]


def _audiolibro_mio(db: Session, p: Player, book_id: int) -> Optional[Audiobook]:
    """El EPUB que subió esta misma persona para el audiolibro de este libro."""
    ab = (db.query(Audiobook).join(AudiobookBook, AudiobookBook.audiobook_id == Audiobook.id)
          .filter(AudiobookBook.book_id == book_id, Audiobook.created_by == p.id).first())
    return ab if ab and os.path.exists(ab.epub_path) else None


@router.get("/book/{book_id}/audiobook")
def hay_del_audiolibro(book_id: int, db: Session = Depends(get_db), p: Player = Depends(get_current_player)):
    return {"available": _audiolibro_mio(db, p, book_id) is not None}


# Síncronos: leer un EPUB es CPU, y así van en un hilo aparte.
@router.post("/book/{book_id}")
def subir(book_id: int, epub_file: UploadFile = File(...), db: Session = Depends(get_db),
          p: Player = Depends(get_current_player)):
    datos = epub_file.file.read(MAX_EPUB + 1)
    if len(datos) > MAX_EPUB:
        raise HTTPException(status_code=413, detail="El EPUB pasa de 60 MB")
    return _guardar(db, p, book_id, datos)


@router.post("/book/{book_id}/from-audiobook")
def del_audiolibro(book_id: int, db: Session = Depends(get_db), p: Player = Depends(get_current_player)):
    ab = _audiolibro_mio(db, p, book_id)
    if not ab:
        raise HTTPException(status_code=404, detail="Ese EPUB ya no está")
    with open(ab.epub_path, "rb") as f:
        return _guardar(db, p, book_id, f.read())


def _guardar(db: Session, p: Player, book_id: int, datos: bytes) -> dict:
    if not _copia(db, p, book_id):
        raise HTTPException(status_code=404, detail="Ese libro no está en tu estantería")
    huella = hashlib.sha256(datos).hexdigest()
    libro = _preparar(p.id, huella, datos)
    _escribir(_ruta(p.id, huella, "epub"), datos)
    _abrir.cache_clear()
    e = db.query(PlayerEpub).filter(PlayerEpub.player_id == p.id, PlayerEpub.book_id == book_id).first()
    vieja = e.epub_hash if e else None
    if not e:
        e = PlayerEpub(player_id=p.id, book_id=book_id, bookmarks=[])
        db.add(e)
    elif vieja != huella and e.pos_frac is not None:
        # Otra edición: se sigue por el mismo punto del libro. Las marcas
        # apuntaban al texto del anterior.
        e.pos_doc, e.pos_char = _en(libro, e.pos_frac)
        e.bookmarks = []
    if vieja != huella:
        e.page_anchors = []
    e.epub_hash, e.size = huella, len(datos)
    e.title, e.author = (libro["title"] or "")[:300] or None, (libro["author"] or "")[:300] or None
    _recolocar(db, p, book_id, huella, libro)
    db.commit()
    if vieja and vieja != huella:
        _tirar(db, p.id, vieja)
    return _ficha(e)


def _recolocar(db: Session, p: Player, book_id: int, huella: str, libro: dict) -> None:
    """Con otro EPUB, lo subrayado se busca por su texto."""
    c = _copia(db, p, book_id)
    total = c.custom_total_pages or c.book.num_pages
    for h in _subrayados(db, p, book_id):
        if h.epub_hash == huella:
            continue
        cerca = h.page / total if h.page and total else 0
        h.epub_hash = huella
        h.doc, h.start, h.end = situar(libro, h.text, cerca) or (None, None, None)


def _tirar(db: Session, player_id: int, huella: str) -> None:
    """Borra los archivos, salvo que los use otro libro de la misma persona."""
    if db.query(PlayerEpub.id).filter(PlayerEpub.player_id == player_id, PlayerEpub.epub_hash == huella).first():
        return
    for ext in ("epub", "json"):
        try:
            os.remove(_ruta(player_id, huella, ext))
        except OSError:
            pass


@router.delete("/book/{book_id}")
def quitar(book_id: int, db: Session = Depends(get_db), p: Player = Depends(get_current_player)):
    e = _mio(db, p, book_id)
    huella = e.epub_hash
    db.delete(e)
    db.commit()
    _tirar(db, p.id, huella)
    _abrir.cache_clear()
    return {"ok": True}


def _en(libro: dict, frac: float) -> tuple[int, int]:
    c = int(max(0.0, min(1.0, frac)) * libro["total"])
    for i, d in enumerate(libro["docs"]):
        if c < d["desde"] + d["largo"]:
            return i, c - d["desde"]
    return len(libro["docs"]) - 1, 0


@router.get("/book/{book_id}")
def abrir(book_id: int, db: Session = Depends(get_db), p: Player = Depends(get_current_player)):
    e = _mio(db, p, book_id)
    libro = _abrir(p.id, e.epub_hash)
    c = _copia(db, p, book_id)
    return {
        **_ficha(e), "total": libro["total"],
        "docs": [[d["desde"], d["largo"]] for d in libro["docs"]],
        "toc": libro["indice"], "pages": libro["paginas"],
        "pos": {"doc": e.pos_doc, "car": e.pos_char} if e.pos_doc is not None else None,
        "bookmarks": e.bookmarks or [], "page_anchors": e.page_anchors or [],
        "highlights": [_subrayado(h, e.epub_hash) for h in _subrayados(db, p, book_id)],
        # Por dónde va la ficha ahora mismo: la de la app puede ir un poco por detrás.
        "shelf": {"status": c.status, "current_page": c.current_page} if c else None,
    }


# Con la versión en la dirección, no cambian nunca.
_GUARDAR = {"Cache-Control": "private, max-age=31536000, immutable", "X-Content-Type-Options": "nosniff"}


@router.get("/book/{book_id}/doc/{n}")
def documento(book_id: int, n: int, response: Response, db: Session = Depends(get_db),
              p: Player = Depends(get_current_player)):
    libro = _abrir(p.id, _mio(db, p, book_id).epub_hash)
    if not 0 <= n < len(libro["docs"]):
        raise HTTPException(status_code=404, detail="Esa parte no está")
    d = libro["docs"][n]
    response.headers.update(_GUARDAR)
    return {"html": d["html"], "css": d["css"], "clase": d["clase"], "lengua": d["lengua"], "anclas": libro["anclas"][n]}


@router.get("/book/{book_id}/image")
def imagen(book_id: int, path: str = Query(...), db: Session = Depends(get_db), p: Player = Depends(get_current_player)):
    e = _mio(db, p, book_id)
    tipo = _abrir(p.id, e.epub_hash)["imagenes"].get(path)
    if tipo not in IMAGENES:
        raise HTTPException(status_code=404, detail="Esa imagen no está")
    try:
        with zipfile.ZipFile(_ruta(p.id, e.epub_hash, "epub")) as z:
            datos = z.read(path)
    except (OSError, KeyError, zipfile.BadZipFile):
        raise HTTPException(status_code=404, detail="Esa imagen no está")
    # Un SVG abierto suelto puede llevar scripts: así no corren.
    return Response(datos, media_type=tipo, headers={
        **_GUARDAR, "Content-Security-Policy": "sandbox; default-src 'none'; style-src 'unsafe-inline'; img-src data:"})


@router.get("/book/{book_id}/search")
def buscar_en(book_id: int, q: str = Query(..., min_length=2, max_length=100), db: Session = Depends(get_db),
              p: Player = Depends(get_current_player)):
    return buscar(_abrir(p.id, _mio(db, p, book_id).epub_hash), q) if q.strip() else []


class Posicion(BaseModel):
    v: str
    doc: int = Field(ge=0)
    car: int = Field(ge=0)
    # La página del libro. Solo si se ha llegado leyendo: saltar por el índice
    # no es haber leído hasta ahí.
    page: Optional[int] = Field(default=None, ge=0)


@router.put("/book/{book_id}/position")
async def guardar_posicion(book_id: int, cuerpo: Posicion, db: Session = Depends(get_db),
                           p: Player = Depends(get_current_player)):
    e = _mio(db, p, book_id)
    # De otro dispositivo que aún tenía abierto el EPUB de antes.
    if cuerpo.v != e.epub_hash[:16]:
        raise HTTPException(status_code=409, detail="Has cambiado el EPUB de este libro. Vuelve a abrirlo.")
    libro = _abrir(p.id, e.epub_hash)
    if cuerpo.doc >= len(libro["docs"]):
        raise HTTPException(status_code=422, detail="Esa parte no está")
    d = libro["docs"][cuerpo.doc]
    e.pos_doc, e.pos_char = cuerpo.doc, min(cuerpo.car, d["largo"])
    e.pos_frac = (d["desde"] + e.pos_char) / max(1, libro["total"])
    estanteria = actividad = False
    if cuerpo.page is not None:
        estanteria, actividad = _llevar_a_la_estanteria(db, p, book_id, cuerpo.page, e.pos_frac)
    db.commit()
    if estanteria:
        await manager.broadcast({"type": "luni_update", "scope": "shelf"})
    if actividad:
        await manager.broadcast({"type": "luni_update", "scope": "activity"})
    return {"ok": True}


def _llevar_a_la_estanteria(db: Session, p: Player, book_id: int, pagina: int, frac: float) -> tuple[bool, bool]:
    """Lo leído, en la ficha. Solo hacia delante, y lo terminado o dejado no se
    toca. Terminarlo se dice a mano: aquí se queda en la penúltima."""
    c = _copia(db, p, book_id)
    if not c:
        return False, False
    cambio = actividad = False
    if c.status == "want_to_read":
        from datetime import datetime, timezone
        c.status = "reading"
        c.started_at = c.started_at or datetime.now(timezone.utc).replace(tzinfo=None)
        db.add(Activity(player_id=p.id, book_id=book_id, event_type="started"))
        cambio = actividad = True
    if c.status not in ("reading", "rereading"):
        return cambio, actividad
    total = c.custom_total_pages or (c.book.num_pages if c.book else None) or c.ereader_total_pages
    if total:
        pagina = min(pagina, total - 1)
        if pagina > (c.current_page or 0):
            c.current_page, c.progress, cambio = pagina, pagina / total, True
            actividad = retomar(db, c) or actividad
    elif frac > (c.progress or 0) + 0.005:
        c.progress, cambio = min(frac, .99), True
        actividad = retomar(db, c) or actividad
    return cambio, actividad


class Ajuste(BaseModel):
    doc: int = Field(ge=0)
    car: int = Field(ge=0)
    page: int = Field(ge=1, le=100000)


class Ajustes(BaseModel):
    v: str
    page_anchors: list[Ajuste] = Field(max_length=MAX_MARCAS)
    # Las páginas de lo subrayado, que cambian con el ajuste: { id: página }.
    pages: dict[int, int] = {}


@router.put("/book/{book_id}/page-anchors")
def guardar_ajustes(book_id: int, cuerpo: Ajustes, db: Session = Depends(get_db), p: Player = Depends(get_current_player)):
    e = _mio(db, p, book_id)
    if cuerpo.v != e.epub_hash[:16]:
        raise HTTPException(status_code=409, detail="Has cambiado el EPUB de este libro. Vuelve a abrirlo.")
    docs = len(_abrir(p.id, e.epub_hash)["docs"])
    if any(a.doc >= docs for a in cuerpo.page_anchors):
        raise HTTPException(status_code=422, detail="Esa parte no está")
    e.page_anchors = [a.model_dump() for a in cuerpo.page_anchors]
    for h in _subrayados(db, p, book_id):
        h.page = cuerpo.pages.get(h.id, h.page)
    db.commit()
    return {"ok": True}


class Marca(BaseModel):
    doc: int = Field(ge=0)
    car: int = Field(ge=0)
    texto: str = Field(default="", max_length=200)


class Marcas(BaseModel):
    v: str
    bookmarks: list[Marca] = Field(max_length=MAX_MARCAS)


@router.put("/book/{book_id}/bookmarks")
def guardar_marcas(book_id: int, cuerpo: Marcas, db: Session = Depends(get_db), p: Player = Depends(get_current_player)):
    e = _mio(db, p, book_id)
    if cuerpo.v != e.epub_hash[:16]:
        raise HTTPException(status_code=409, detail="Has cambiado el EPUB de este libro. Vuelve a abrirlo.")
    e.bookmarks = [m.model_dump() for m in cuerpo.bookmarks]
    db.commit()
    return {"ok": True}


# ─── Lo subrayado ────────────────────────────────────────────────────────────

MAX_SUBRAYADOS = 2000
Tinta = Literal["amarillo", "verde", "azul", "rosa"]


def _subrayados(db: Session, p: Player, book_id: int) -> list[Highlight]:
    """En el orden del libro. Lo que no se sabe dónde está, al final."""
    suyos = db.query(Highlight).filter(Highlight.player_id == p.id, Highlight.book_id == book_id).all()
    return sorted(suyos, key=lambda h: (h.doc is None, h.doc or 0, h.start or h.page or 0, h.id))


def _subrayado(h: Highlight, huella: Optional[str]) -> dict:
    esta = h.doc is not None and h.epub_hash == huella
    return {"id": h.id, "texto": h.text, "note": h.note, "color": h.color, "page": h.page, "doc": h.doc if esta else None,
            "car": h.start if esta else None, "fin": h.end if esta else None}


@router.get("/book/{book_id}/highlights")
def subrayados(book_id: int, db: Session = Depends(get_db), p: Player = Depends(get_current_player)):
    # También sin EPUB: lo subrayado se queda.
    e = db.query(PlayerEpub).filter(PlayerEpub.player_id == p.id, PlayerEpub.book_id == book_id).first()
    return [_subrayado(h, e.epub_hash if e else None) for h in _subrayados(db, p, book_id)]


class NuevoSubrayado(BaseModel):
    v: str
    doc: int = Field(ge=0)
    car: int = Field(ge=0)
    fin: int = Field(ge=1)
    texto: str = Field(min_length=1, max_length=20000)
    page: Optional[int] = Field(default=None, ge=1, le=100000)
    color: Tinta = "amarillo"
    note: Optional[str] = Field(default=None, max_length=5000)


@router.post("/book/{book_id}/highlights")
def subrayar(book_id: int, cuerpo: NuevoSubrayado, db: Session = Depends(get_db), p: Player = Depends(get_current_player)):
    e = _mio(db, p, book_id)
    if cuerpo.v != e.epub_hash[:16]:
        raise HTTPException(status_code=409, detail="Has cambiado el EPUB de este libro. Vuelve a abrirlo.")
    docs = _abrir(p.id, e.epub_hash)["docs"]
    if cuerpo.doc >= len(docs) or not cuerpo.car < cuerpo.fin <= docs[cuerpo.doc]["largo"]:
        raise HTTPException(status_code=422, detail="Esa parte no está")
    hay = _subrayados(db, p, book_id)
    # Lo que pisa se junta: el nuevo ya lo trae dentro. Sus notas, seguidas.
    notas = []
    for h in hay:
        if h.epub_hash == e.epub_hash and h.doc == cuerpo.doc and h.start < cuerpo.fin and h.end > cuerpo.car:
            notas.append(h.note)
            db.delete(h)
    notas.append((cuerpo.note or "").strip())
    if len(hay) >= MAX_SUBRAYADOS:
        raise HTTPException(status_code=422, detail="Ya no caben más subrayados en este libro")
    db.add(Highlight(player_id=p.id, book_id=book_id, text=cuerpo.texto.strip(), page=cuerpo.page,
                     note="\n\n".join(n for n in notas if n) or None, color=cuerpo.color,
                     epub_hash=e.epub_hash, doc=cuerpo.doc, start=cuerpo.car, end=cuerpo.fin))
    db.commit()
    return [_subrayado(h, e.epub_hash) for h in _subrayados(db, p, book_id)]


class CambioSubrayado(BaseModel):
    color: Optional[Tinta] = None
    note: Optional[str] = Field(default=None, max_length=5000)


@router.patch("/highlights/{highlight_id}")
def cambiar_subrayado(highlight_id: int, cuerpo: CambioSubrayado, db: Session = Depends(get_db),
                      p: Player = Depends(get_current_player)):
    h = db.query(Highlight).filter(Highlight.id == highlight_id, Highlight.player_id == p.id).first()
    if not h:
        raise HTTPException(status_code=404, detail="Ese subrayado ya no está")
    if cuerpo.color:
        h.color = cuerpo.color
    if cuerpo.note is not None:
        h.note = cuerpo.note.strip() or None
    db.commit()
    return {"ok": True}


@router.delete("/highlights/{highlight_id}")
def quitar_subrayado(highlight_id: int, db: Session = Depends(get_db), p: Player = Depends(get_current_player)):
    db.query(Highlight).filter(Highlight.id == highlight_id, Highlight.player_id == p.id).delete()
    db.commit()
    return {"ok": True}

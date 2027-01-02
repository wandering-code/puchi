from datetime import datetime, timedelta, timezone
from fastapi import FastAPI, Depends, HTTPException, Response, WebSocket, WebSocketDisconnect, Query, File, UploadFile, Form
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from sqlalchemy.orm import Session
from sqlalchemy import func, and_, or_
from pydantic import BaseModel
from typing import Optional
from io import BytesIO
from PIL import Image
import httpx
import asyncio
import os, uuid, shutil, re, unicodedata, hmac, hashlib, base64, time, difflib, logging
from urllib.parse import urlsplit
from jose import JWTError, jwt

from database import (
    get_db, crear_tablas, SessionLocal, engine,
    Player, Book, BookCover, BookSpine, PersonalShelf, ClubShelf, ClubReadingLog, Vote, RelatedCache,
    Channel, ChannelMember, Message, Activity, ShopItem,
    Session as ClubSession,
)
from auth import hash_pin, verify_pin, create_token, get_current_player, require_admin, SECRET_KEY, ALGORITHM
from ws_manager import manager
import audiolibros
import audiolibros_escuchar
import audiolibros_peticiones
import epubs
import pausa
import avisos_audiolibros
import push
import novedades
import valoraciones
import eventos


# Caché en memoria (vive mientras el proceso esté arriba, se pierde al
# reiniciar) para respuestas de APIs externas gratuitas con cuota limitada
# (Open Library, Wikidata, Google Books) — issue reportada: "no me gusta que
# nos podamos quedar sin peticiones". Sin caché, cada visita a la ficha de
# un libro repetía la misma cadena de llamadas externas una y otra vez
# aunque nada hubiera cambiado — en una sola sesión de pruebas ya bastó
# para que Open Library nos bloqueara la conexión. `ttl_seconds=None` cachea
# para siempre (correcto para datos que nunca cambian, como qué obra de
# Open Library corresponde a un ISBN concreto).
_memory_cache: dict = {}
_CACHE_MISS = object()

def _cache_get(key: str):
    entry = _memory_cache.get(key)
    if not entry:
        return _CACHE_MISS
    expires_at, value = entry
    if expires_at is not None and time.time() > expires_at:
        del _memory_cache[key]
        return _CACHE_MISS
    return value

def _cache_set(key: str, value, ttl_seconds: float | None = None) -> None:
    expires_at = (time.time() + ttl_seconds) if ttl_seconds is not None else None
    _memory_cache[key] = (expires_at, value)


async def _notify_luni(scope: str, **extra):
    """Avisa por WebSocket a todos los clientes conectados de un cambio en datos
    de Luniteca visibles para otros jugadores (actividad, club, sesiones), para
    que las pestañas correspondientes se refresquen solas sin recargar."""
    await manager.broadcast({"type": "luni_update", "scope": scope, **extra})

# Estado en memoria de la llamada grupal de #club-general (efímero, como el resto de señalización de llamadas).
# "active" solo pasa a True cuando hay >=2 participantes a la vez (llamada "iniciada" de verdad);
# se mantiene True mientras el conteo no baje a 0, para permitir reincorporarse aunque baje a 1 temporalmente.
general_call: dict = {
    "active": False,
    "participants": set(),   # player_ids actualmente en el mesh
    "call_type": "video",
}

# Estado en memoria de las llamadas 1-a-1 activas (efímero, igual que
# general_call) — antes no hacía falta ninguno: la señalización 1-a-1 era
# puro relé sin memoria del servidor. Con varios dispositivos por cuenta,
# hace falta saber "este jugador está en una llamada, y es SU dispositivo X
# el que la tiene" para poder avisar a otro dispositivo suyo de que existe, y
# para poder pasarla de uno a otro ("mover aquí"). Una entrada por cada
# jugador que esté en la llamada (dos entradas por llamada, una por cada
# lado), no por llamada.
active_1to1_calls: dict[int, dict] = {}
# player_id -> {"device": str, "peer_id": int, "peer_device": str, "call_type": str}


def _call_elsewhere_msg(player_id: int) -> Optional[dict]:
    """Para avisar a un dispositivo de un jugador de que YA tiene una llamada
    1-a-1 activa en otro de sus dispositivos (al conectarse, o justo después
    de que se la quiten a él con "mover aquí") — con quién es y qué tipo,
    para poder ofrecer el botón de traérsela aquí."""
    state = active_1to1_calls.get(player_id)
    if not state:
        return None
    return {
        "type": "call_active_elsewhere",
        "active": True,
        "peer": state["peer_out"],
        "callType": state["call_type"],
    }


def _general_member_ids(db) -> list[int]:
    general = db.query(Channel).filter(Channel.name == "club-general").first()
    if not general:
        return []
    return [m.player_id for m in db.query(ChannelMember).filter_by(channel_id=general.id).all()]


def _general_call_state() -> dict:
    return {
        "type": "group_call_state",
        "active": general_call["active"],
        "callType": general_call["call_type"],
        "participantIds": list(general_call["participants"]),
    }

# ── TURN (coturn propio en el mini PC) ──────────────────────────────────────
# Solo STUN (Google) no basta para conectar dos dispositivos si alguno está
# detrás de un NAT simétrico (frecuente en redes móviles) — ahí hace falta un
# TURN que retransmita el vídeo. En vez de un servicio de terceros (facturan
# por GB, y las llamadas del club son largas — 3h+ — así que salía caro),
# coturn propio expuesto en COTURN_EXTERNAL_IP:3478, con credenciales
# efímeras generadas aquí vía el mecanismo REST estándar de coturn
# (use-auth-secret): usuario "<expiry>:<id>", contraseña
# base64(HMAC-SHA1(secret, usuario)) — el propio coturn valida el HMAC sin
# necesitar consultarnos.
COTURN_STATIC_SECRET = os.getenv("COTURN_STATIC_SECRET")
COTURN_EXTERNAL_IP   = os.getenv("COTURN_EXTERNAL_IP")
TURN_CRED_TTL_S       = 24 * 3600  # de sobra para una sesión de varias horas

# Mapeo de etiquetas Open Library → géneros canónicos en español (orden = prioridad)
_GENRE_MAP = [
    ('Fantasía',              ['fantasy']),
    ('Ciencia ficción',       ['science fiction', 'sci-fi', 'scifi']),
    ('Misterio',              ['mystery', 'detective']),
    ('Thriller',              ['thriller', 'suspense']),
    ('Romance',               ['romance']),
    ('Ficción histórica',     ['historical fiction', 'historical novel']),
    ('Terror',                ['horror']),
    ('Aventura',              ['adventure fiction', 'adventure stories']),
    ('Literatura infantil',   ['juvenile fiction', 'juvenile literature', "children's fiction"]),
    ('Juvenil',               ['young adult', 'ya fiction']),
    ('Ficción literaria',     ['literary fiction']),
    ('Novela gráfica',        ['graphic novel', 'comics']),
    ('Biografía',             ['biography', 'biographical']),
    ('Memorias',              ['memoir', 'autobiography']),
    ('Autoayuda',             ['self-help', 'personal development']),
    ('No ficción',            ['nonfiction', 'non-fiction']),
    ('Poesía',                ['poetry', 'poems']),
    ('Drama',                 ['drama', 'plays']),
    ('Distopía',              ['dystopian', 'dystopia']),
    ('Realismo mágico',       ['magical realism']),
    ('Crimen',                ['crime fiction', 'noir']),
    ('Western',               ['western stories', 'western fiction']),
    ('Clásico',               ['classic', 'classics']),
    ('Ficción',               ['fiction']),
]

def _pick_genre(subjects: list) -> str | None:
    """Devuelve el primer género canónico que coincida con las etiquetas, o None."""
    if not subjects:
        return None
    lowered = [s.lower() for s in subjects]
    for genre_name, keywords in _GENRE_MAP:
        for s in lowered:
            for kw in keywords:
                if kw in s:
                    return genre_name
    return None


_UPLOAD_DIR = os.path.join(os.path.dirname(__file__), 'uploads', 'covers')
os.makedirs(_UPLOAD_DIR, exist_ok=True)

_SPINE_UPLOAD_DIR = os.path.join(os.path.dirname(__file__), 'uploads', 'spines')
os.makedirs(_SPINE_UPLOAD_DIR, exist_ok=True)
_BACKCOVER_UPLOAD_DIR = os.path.join(os.path.dirname(__file__), 'uploads', 'backcovers')
os.makedirs(_BACKCOVER_UPLOAD_DIR, exist_ok=True)

_COVER_CACHE_MAX_BYTES = 8 * 1024 * 1024  # portada razonable ~cientos de KB; 8MB da margen sin abrir la puerta a abusos

def _cover_cache_path(url: str) -> tuple[str, str]:
    """Ruta local + URL pública deterministas (hash de la propia URL externa)
    para la copia cacheada de una portada — así una portada ya bajada, para
    el libro/jugador que sea, nunca se vuelve a descargar."""
    ext = os.path.splitext(urlsplit(url).path)[1].lower()
    if ext not in ('.jpg', '.jpeg', '.png', '.webp', '.gif'):
        ext = '.jpg'
    name = hashlib.sha1(url.encode()).hexdigest() + ext
    return os.path.join(_UPLOAD_DIR, name), f"/uploads/covers/{name}"

async def _cache_cover_url(url: Optional[str]) -> Optional[str]:
    """Si `url` es una portada externa (Open Library u otra fuente por
    internet), la descarga una única vez y la deja servida desde el propio
    backend — evita que cargar Luniteca dependa en cada visita de la
    latencia/disponibilidad de un tercero. Ya local (empieza por '/') se
    devuelve tal cual. Cualquier fallo (timeout, 404, tipo raro, demasiado
    grande...) devuelve la URL externa sin cambios — nunca debe romper el
    alta/edición de un libro por un problema de red ajeno."""
    if not url or url.startswith('/'):
        return url
    try:
        path, public_url = _cover_cache_path(url)
        if os.path.exists(path):
            return public_url
        async with httpx.AsyncClient(follow_redirects=True, timeout=8) as client:
            r = await client.get(url)
            if r.status_code != 200 or not r.content:
                return url
            if len(r.content) > _COVER_CACHE_MAX_BYTES:
                return url
            ctype = r.headers.get('content-type', '')
            if ctype and not ctype.startswith('image/'):
                return url
            with open(path, 'wb') as f:
                f.write(r.content)
        return public_url
    except Exception:
        return url

def _normalize_title(s: Optional[str]) -> str:
    if not s:
        return ""
    s = unicodedata.normalize("NFD", s)
    s = "".join(c for c in s if unicodedata.category(c) != "Mn")
    return re.sub(r"[^a-z0-9]+", " ", s.lower()).strip()

def _titles_match(a: Optional[str], b: Optional[str]) -> bool:
    """Compara dos títulos con tolerancia a acentos/mayúsculas/subtítulos,
    pero rechazando coincidencias por "se parece un poco" — sin esto, una
    búsqueda de texto libre (sin ISBN) puede devolver datos de OTRO libro
    con un título parecido (p. ej. "El filatelista" encontrando una novela
    homónima distinta de otro autor) y pisar campos buenos con los de un
    libro que no es. Solo se usa para descartar resultados de búsquedas por
    texto — un lookup por ISBN ya es exacto y no pasa por aquí."""
    na, nb = _normalize_title(a), _normalize_title(b)
    if not na or not nb:
        return False
    if na == nb or na in nb or nb in na:
        return True
    return difflib.SequenceMatcher(None, na, nb).ratio() >= 0.82


def _core_title_key(title: Optional[str]) -> str:
    """Título "pelado" de anotaciones de edición/colección/idioma dual — para
    agrupar como el MISMO libro cosas como "El Pozo de la Ascensión
    (Trilogía Original Mistborn 2)" y "...(edición ilustrada 2)", o
    "El marciano / The Martian" y "El marciano" a secas. Sin esto, la
    bibliografía de un autor con muchas ediciones/traducciones (habitual en
    Google Books) sale llena de libros repetidos bajo títulos ligeramente
    distintos — issue reportada en "Más del mismo autor"."""
    if not title:
        return ""
    t = re.split(r"\s*/\s*", title)[0]           # "X / Y" (título bilingüe) -> "X"
    t = _strip_bracketed(t)                       # quita "(...)"/"[...]", con anidados y todo
    t = re.sub(r":\s*$", "", t)                   # ":" suelto que deja el corte anterior
    return _normalize_title(t)



# Marcadores casi exclusivos de inglés/alemán/italiano como PALABRA suelta
# (nunca como subcadena — "the" no debe descartar "esther") — usados para
# preferir español en "Más del mismo autor" cuando la propia fuente no da un
# idioma fiable (ver _open_library_works_by_author: Open Library casi nunca
# separa ediciones por idioma). Es un filtro por EXCLUSIÓN a propósito: solo
# se descarta un título con evidencia positiva de ser inglés/alemán/italiano,
# nunca hace falta demostrar que uno SÍ es español — así un título ambiguo
# (una sola palabra, un nombre propio) no se pierde por no tener ningún
# marcador. "trilogy"/"vol" se cuelan a veces como sufijo en inglés dentro de
# un título por lo demás en otro idioma (p.ej. italiano) — issue reportada:
# "L'eco del tempo futuro. Licanius trilogy (Vol. 2)" pasaba como "español"
# al no llevar ningún marcador de inglés/alemán.
_NON_SPANISH_WORDS = {
    'the', 'of', 'and', 'an', 'a', 'to', 'is', 'was', 'his', 'her', 'this', 'that', 'trilogy',
    'der', 'die', 'das', 'und', 'von', 'des', 'ein', 'eine',
    'il', 'gli', 'della', 'dello', 'degli', 'sono', 'perché', 'tempo',
}

def _looks_spanish(title: Optional[str]) -> bool:
    if not title:
        return False
    words = set(re.findall(r"[a-záéíóúñü']+", title.lower()))
    return not (words & _NON_SPANISH_WORDS)


# Títulos claramente franceses, portugueses o italianos, que _looks_spanish no
# mira: "La volonté du nombre" salía en "Más de James Islington" siendo el
# mismo libro que se estaba viendo, en francés (#142). Solo palabras que no
# existen en español; con una que sí es solo española ("el", "los"...) delante,
# no se descarta nada.
_SPANISH_ONLY_WORDS = {'el', 'los', 'las', 'del', 'y', 'una', 'con', 'para', 'por'}
_ROMANCE_WORDS = {
    'du', 'des', 'et', 'une', 'dans', 'pour', 'avec', 'aux', 'au', 'est', 'sur',
    'um', 'uma', 'não', 'dos', 'das', 'ao', 'em', 'com',
    'il', 'gli', 'della', 'dello', 'degli', 'delle', 'nel', 'nella', 'di', 'che',
}

def _otro_romance(title: Optional[str]) -> bool:
    words = re.findall(r"[^\W\d_]+", title or "")
    lower = {w.lower() for w in words}
    if lower & _SPANISH_ONLY_WORDS:
        return False
    # "dos" es también un número en español: solo cuenta acompañado.
    if (lower & _ROMANCE_WORDS) - {'dos'}:
        return True
    # "O Príncipe da Brétema", "A Guerra dos Tronos" — pero no "Leonardo da Vinci".
    if words and words[0].lower() in {'o', 'a', 'os', 'as'} and lower & {'da', 'do', 'dos'}:
        return True
    # Letras que no tienen ni el español ni el catalán, salvo en nombres propios.
    return any(w[0].islower() and re.search(r"[ìùâêîôûãõœ]", w) for w in words)


# Palabras vacías muy frecuentes y casi exclusivas de cada idioma, para saber
# en qué idioma está un libro por lo que se LEE de él (título y sinopsis) —
# issue #7: las sugerencias tienen que seguir el idioma del libro que se está
# viendo. El ISBN no sirve para esto: en la biblioteca real muchos libros en
# español llevan guardado el ISBN de otra edición ("El ritmo de la guerra"
# con el de la inglesa, "El camino de los reyes" con el de la alemana).
# Las palabras compartidas entre idiomas ("a", "de", "la", "en"...) se dejan
# fuera a propósito: solo cuentan las que inclinan la balanza.
_LANG_WORDS = {
    "es": {"el", "los", "las", "del", "y", "que", "por", "para", "con", "una", "sus", "pero", "como", "más", "este", "esta", "cuando", "sobre", "entre", "hasta", "donde", "también", "ya", "muy", "sin"},
    "en": {"the", "of", "and", "to", "is", "was", "his", "her", "this", "that", "with", "for", "from", "they", "their", "has", "have", "who", "which", "when", "into", "but", "not", "its", "an"},
    "fr": {"le", "les", "des", "et", "est", "une", "dans", "qui", "pour", "pas", "sur", "avec", "au", "aux", "ses", "mais", "où", "cette"},
    "it": {"il", "gli", "della", "dello", "degli", "delle", "e", "che", "per", "sono", "nel", "nella", "una", "con", "non", "questo", "anche", "tempo"},
    "de": {"der", "die", "das", "und", "ist", "von", "den", "dem", "ein", "eine", "nicht", "mit", "sich", "auf", "für", "auch", "wird"},
    "pt": {"o", "os", "da", "do", "das", "dos", "e", "que", "não", "uma", "com", "para", "seu", "sua", "mas", "também", "em"},
    "ca": {"els", "les", "del", "i", "que", "amb", "per", "una", "és", "als", "seu", "seva", "però", "també"},
}
# Código de idioma de Open Library para cada uno de los de arriba.
_OL_LANG = {"es": "spa", "en": "eng", "fr": "fre", "it": "ita", "de": "ger", "pt": "por", "ca": "cat"}


def _detect_language(title: Optional[str], synopsis: Optional[str] = None, default: Optional[str] = "es") -> Optional[str]:
    """Idioma de un libro contando palabras vacías de su título y sinopsis.
    El título pesa más (es lo que el jugador ve y eligió), pero solo con él
    rara vez hay bastante ("Dune", "It"), así que la sinopsis suele decidir.
    Sin evidencia clara, `default` — la biblioteca es mayoritariamente en
    español."""
    counts: dict[str, float] = {}
    for text, weight in ((title, 3.0), ((synopsis or "")[:1500], 1.0)):
        if not text:
            continue
        for w in re.findall(r"[a-zà-ÿ']+", text.lower()):
            for lang, words in _LANG_WORDS.items():
                if w in words:
                    counts[lang] = counts.get(lang, 0) + weight
    if not counts:
        return default
    ranked = sorted(counts.items(), key=lambda kv: kv[1], reverse=True)
    best, score = ranked[0]
    runner_up = ranked[1][1] if len(ranked) > 1 else 0
    # Un empate (o casi) no es evidencia de nada: mejor el idioma por defecto.
    if score < 2 or score < runner_up * 1.3:
        return default
    return best


def _title_fits_lang(title: Optional[str], lang: str) -> bool:
    """Un título "cabe" en un idioma salvo que haya evidencia clara de que es
    de otro — mismo espíritu que _looks_spanish (filtrar por exclusión): un
    título de una palabra o un nombre propio no dice nada y no se descarta."""
    detected = _detect_language(title, default=None)
    return detected is None or detected == lang


# Lotes, estuches y packs: no son "otro libro del autor", son varios que ya
# salen sueltos — issue #7 ("Pack George Orwell" en Más del autor).
_BUNDLE_RE = re.compile(r"\b(pack|estuche|box ?set|lote|bundle|coffret|cofanetto|schuber)\b", re.I)


def _is_bundle(title: Optional[str]) -> bool:
    return bool(title and _BUNDLE_RE.search(title))


# Coletillas de edición que no forman parte del título ("1984 Español George
# Orwell", "Sin Blanca en París y Londres - ORWELL") y hacen que la misma obra
# salga repetida en Más del autor.
_EDITION_WORDS = {"espanol", "spanish", "edicion", "edition", "ed", "version", "castellano", "ilustrada", "illustrated", "nueva", "new", "de", "bolsillo", "ebook"}


def _related_title_key(title: Optional[str], author: Optional[str] = None) -> str:
    """_core_title_key con un paso más, solo para comparar sugerencias entre sí
    (issue #7): quita lo que va detrás de un " - " suelto, el nombre del
    autor metido en el título y las coletillas de edición al final."""
    if not title:
        return ""
    t = re.split(r"\s+[-–—]\s+", title)[0]
    key = _core_title_key(t)
    if not key:
        return ""
    words = key.split()
    author_words = set(_normalize_title(author).split()) if author else set()
    # Por el final, para no mutilar un título que empieza por el apellido del
    # autor o por una de estas palabras.
    while len(words) > 1 and (words[-1] in author_words or words[-1] in _EDITION_WORDS):
        words.pop()
    return " ".join(words)


def _same_related_book(a: str, b: str) -> bool:
    """¿Dos claves de _related_title_key son el mismo libro? Además del
    parecido difuso de siempre, cuenta como el mismo libro "X" frente a
    "X: subtítulo" ("1984" / "1984: Mil novecientos ochenta y cuatro") y
    el mismo título con las palabras en otro orden ("Sin blanca en París y
    Londres" / "...en Londres y París"). Lo de los dos puntos solo cuando la
    parte de antes es el título ENTERO del otro: "Star Wars: A" y "Star
    Wars: B" siguen siendo dos libros."""
    if not a or not b:
        return False
    if a == b:
        return True
    # En títulos cortos una sola letra o cifra distinta ya da un parecido
    # altísimo ("Tomo 1"/"Tomo 2", "Star Wars A"/"Star Wars B"): si lo que
    # cambia es una palabra suelta entera, no es una errata, son dos libros.
    wa, wb = a.split(), b.split()
    if len(wa) == len(wb) and sum(x != y for x, y in zip(wa, wb)) == 1 and any(
        len(x) <= 2 or x.isdigit() for x, y in zip(wa, wb) if x != y
    ):
        return False
    if difflib.SequenceMatcher(None, a, b).ratio() >= 0.87:
        return True
    if sorted(a.split()) == sorted(b.split()):
        return True
    return False


def _is_excluded_title(title: Optional[str], exclude_title: Optional[str], author: Optional[str] = None) -> bool:
    """¿Es `title` el propio libro que se está viendo? Algo más permisivo que
    _same_related_title (0.82, como antes): repetir el libro actual en sus
    propias sugerencias queda peor que perder alguno muy parecido."""
    if not title or not exclude_title:
        return False
    if _same_related_title(title, exclude_title, author):
        return True
    a, b = _core_title_key(title), _core_title_key(exclude_title)
    return bool(a and b) and difflib.SequenceMatcher(None, a, b).ratio() >= 0.82


def _same_related_title(ta: Optional[str], tb: Optional[str], author: Optional[str] = None) -> bool:
    """Versión con títulos crudos de _same_related_book, que sí ve los ":"
    (la clave ya los ha perdido al normalizar)."""
    ka, kb = _related_title_key(ta, author), _related_title_key(tb, author)
    if _same_related_book(ka, kb):
        return True
    ha = _related_title_key((ta or "").split(":")[0], author)
    hb = _related_title_key((tb or "").split(":")[0], author)
    return bool(ha and hb) and ((ha == kb and ":" in (ta or "")) or (hb == ka and ":" in (tb or "")))


def _strip_bracketed(s: str) -> str:
    """Quita cualquier bloque entre paréntesis o corchetes, contando el
    anidamiento en vez de un regex simple — una anotación de saga puede
    llevar otra dentro (p.ej. "El pozo de la ascensión (Nacidos de la Bruma
    (Mistborn) 2)"): un regex que solo entiende un nivel se para en el
    PRIMER cierre que encuentra y deja colgando el resto ("...2)") — issue
    reportada. Un cierre de más sin apertura previa (texto mal formado) se
    descarta igual, nunca se deja un paréntesis suelto en el resultado."""
    out = []
    depth = 0
    for ch in s:
        if ch in "([":
            depth += 1
        elif ch in ")]":
            depth = max(0, depth - 1)
        elif depth == 0:
            out.append(ch)
    return "".join(out)


def _clean_display_title(title: Optional[str]) -> str:
    """Título de verdad, para guardar y enseñar en pantalla — a diferencia de
    _core_title_key (que lo achata a minúsculas sin acentos, solo para
    comparar), esto conserva mayúsculas/tildes pero igual quita anotaciones
    de edición/colección que no son parte del título ("[Edición ilustrada]",
    "(El mar Quebrado 2)", "(Trilogía Original Mistborn 2)") y se queda con
    un único idioma en un título bilingüe ("Medio Rey / Half a King" ->
    "Medio Rey") — issue reportada: la ficha de saga/edición se piensa
    mostrar aparte (ver conversación), así que repetirla dentro del propio
    título solo estorba. Nunca lanza ni devuelve vacío: si el recorte deja
    el título en blanco (un título rarísimo hecho solo de paréntesis), se
    cae al original tal cual — mejor un título "sucio" que ninguno."""
    if not title:
        return title or ""
    original = title.strip()
    # Bilingüe "X / Y": casi siempre el mismo libro en dos idiomas — se
    # queda con la mitad que "parece español"; si ninguna (o las dos) lo
    # parece (nombres propios, título de una sola palabra...) se queda con
    # la primera, que es la que suelen anteponer Open Library/Google Books.
    parts = re.split(r"\s*/\s*", original)
    if len(parts) > 1:
        spanish_parts = [p for p in parts if _looks_spanish(p)]
        original = (spanish_parts or parts)[0].strip()
    cleaned = _strip_bracketed(original)
    cleaned = re.sub(r"\s*:\s*$", "", cleaned)
    cleaned = re.sub(r"\s+", " ", cleaned).strip(" -:")
    return cleaned or original


def _dedupe_candidates(candidates: list[dict], author: Optional[str] = None) -> list[dict]:
    """Funde candidatos que son EL MISMO libro (ediciones/traducciones,
    título casi idéntico salvo alguna anotación que _core_title_key no pilló)
    — issue reportada: "aparecen aparte de sus mismas versiones sin
    portada... el mismo título en diferentes idiomas". Comparación de
    _same_related_title contra cada candidato ya aceptado.

    Al fundir dos, se queda la base del más completo (con portada > sin ella,
    con ISBN > sin él) pero se rellenan sus huecos con lo que tuviera el otro
    — issue #7 (revisión): antes se sustituía el dict entero y se perdían
    sinopsis, páginas o año que solo tenía el descartado. Los packs/estuches
    se quitan aquí mismo (_is_bundle)."""
    def score(c):
        return (bool(c.get('cover_url')), bool(c.get('isbn')))

    accepted: list[dict] = []
    for cand in candidates:
        title = cand.get('title')
        # "Untitled Rothfuss 3 Of 3": un libro anunciado sin título aún.
        if not _core_title_key(title) or _is_bundle(title) or re.match(r"\s*untitled\b", title or "", re.I):
            continue
        dup_idx = next(
            (i for i, a in enumerate(accepted) if _same_related_title(a.get('title'), title, author)),
            None,
        )
        if dup_idx is None:
            accepted.append(dict(cand))
            continue
        existing = accepted[dup_idx]
        base, other = (cand, existing) if score(cand) > score(existing) else (existing, cand)
        merged = dict(base)
        for k, v in other.items():
            if merged.get(k) in (None, "") and v not in (None, ""):
                merged[k] = v
        # El título más corto es casi siempre el limpio: "1984" antes que
        # "1984 Español George Orwell" o "1984: Mil novecientos...".
        merged['title'] = min((base.get('title'), other.get('title')), key=lambda t: len(t or "") or 10**6)
        accepted[dup_idx] = merged
    return accepted


# Google Books complementa a Open Library: a diferencia de esta, soporta
# filtrar resultados por idioma (`langRestrict`), así que es la fuente que
# permite conseguir sinopsis en español para libros traducidos, cosa que
# Open Library no ofrece (su `description` es un único campo por "work",
# normalmente en el idioma en el que se catalogó originalmente, casi
# siempre inglés). Funciona sin API key con una cuota reducida; con
# GOOGLE_BOOKS_API_KEY puesta la cuota sube.
GOOGLE_BOOKS_API_KEY = os.getenv("GOOGLE_BOOKS_API_KEY")

# Si Google deja de responder bien (sin cuota, clave caducada...) las
# búsquedas siguen con Open Library y nadie se entera: pasó durante días
# (#57). Se apunta en el log del backend, como mucho una vez cada 10 minutos
# por código, para que se vea sin llenarlo.
_google_avisado: dict[int, float] = {}

def _avisar_google(r: httpx.Response) -> None:
    ahora = time.monotonic()
    if ahora - _google_avisado.get(r.status_code, -1e9) < 600:
        return
    _google_avisado[r.status_code] = ahora
    motivo = " ".join(r.text[:200].split())
    logging.getLogger("uvicorn.error").warning(
        "Google Books responde %s (%s): %s", r.status_code,
        "con clave" if GOOGLE_BOOKS_API_KEY else "SIN GOOGLE_BOOKS_API_KEY", motivo)

async def _google_books_lookup(client: httpx.AsyncClient, query: str, isbn: Optional[str] = None, lang: Optional[str] = None, expect_title: Optional[str] = None) -> Optional[dict]:
    """Primer resultado de Google Books normalizado al mismo formato que ya
    usan los endpoints de Open Library. Devuelve None ante cualquier fallo
    (sin resultados, error de red, timeout...) — nunca lanza, para que quien
    llame pueda simplemente caer a la siguiente fuente.

    Sin ISBN, Google Books es una búsqueda de texto libre y puede devolver
    un libro distinto con un título parecido (homónimos, otra obra de la
    saga...) — con `expect_title` se descarta el resultado si su título no
    coincide razonablemente, en vez de devolver datos de un libro que no es."""
    q = f"isbn:{isbn}" if isbn else query
    if not q:
        return None
    params = {"q": q, "maxResults": 1}
    if lang:
        params["langRestrict"] = lang
    if GOOGLE_BOOKS_API_KEY:
        params["key"] = GOOGLE_BOOKS_API_KEY
    try:
        r = await client.get("https://www.googleapis.com/books/v1/volumes", params=params, timeout=10)
        if r.status_code != 200:
            _avisar_google(r)
            return None
        items = r.json().get("items") or []
        if not items:
            return None
    except Exception:
        return None

    info = items[0].get("volumeInfo", {})
    if not isbn and expect_title and not _titles_match(info.get("title"), expect_title):
        return None
    return _google_book_fields(info)


def _google_book_fields(info: dict) -> dict:
    """El `volumeInfo` de Google Books con los nombres de campo de la app."""
    found_isbn = None
    for ident in info.get("industryIdentifiers") or []:
        if ident.get("type") == "ISBN_13":
            found_isbn = ident.get("identifier")
            break
        if ident.get("type") == "ISBN_10" and not found_isbn:
            found_isbn = ident.get("identifier")
    year_match = re.search(r"\d{4}", info.get("publishedDate") or "")
    images = info.get("imageLinks") or {}
    cover = images.get("thumbnail") or images.get("smallThumbnail")
    return {
        "title":     info.get("title"),
        "author":    ", ".join(info.get("authors") or []) or None,
        "synopsis":  info.get("description"),
        "isbn":      found_isbn,
        "num_pages": info.get("pageCount") or None,   # Google pone 0 si no lo sabe
        "year":      int(year_match.group()) if year_match else None,
        "genre":     _pick_genre(info.get("categories") or []),
        "cover_url": _clean_google_cover(cover.replace("http://", "https://")) if cover else None,
    }


async def _google_books_search(client: httpx.AsyncClient, q: str) -> list[dict]:
    """Búsqueda libre en Google Books para el buscador de libros (#142). Nunca
    lanza, y con un tope de 4 s en total: a ratos responde 503 o tarda, y la
    búsqueda no puede esperarle."""
    params = {"q": q, "maxResults": 20, "printType": "books"}
    if GOOGLE_BOOKS_API_KEY:
        params["key"] = GOOGLE_BOOKS_API_KEY

    async def pedir():
        for _ in range(2):
            r = await client.get("https://www.googleapis.com/books/v1/volumes", params=params, timeout=4)
            if r.status_code != 503:
                break
        if r.status_code != 200:
            _avisar_google(r)
            return []
        return [i.get("volumeInfo") or {} for i in r.json().get("items") or []]

    try:
        infos = await asyncio.wait_for(pedir(), timeout=4)
    except Exception:
        return []
    return _filter_google_search(infos, q)


_SEARCH_LANGS = {"es", "en", "ca", "gl", "eu"}

def _has_all_words(q: str, *textos: Optional[str]) -> bool:
    """¿Están todas las palabras buscadas en esos textos? Una errata suelta
    no cuenta como que falte ("sandersom")."""
    todas = _normalize_title(q).split()
    texto = _normalize_title(" ".join(t for t in textos if t))
    palabras = texto.split()
    return all(
        w in texto or (len(w) >= 5 and bool(difflib.get_close_matches(w, palabras, 1, 0.8)))
        for w in ([w for w in todas if len(w) >= 3] or todas)
    )


def _filter_google_search(infos: list[dict], q: str) -> list[dict]:
    """Google rellena con lo que sea cuando no tiene el libro ("Hábito y
    Mortaja" daba poesías de 1877): solo vale lo que lleva TODAS las palabras
    buscadas en el título, el subtítulo o el autor. Fuera también los packs y
    los idiomas que aquí no lee nadie, salvo que se busque justo eso."""
    clave_q = _core_title_key(q)
    out = []
    for info in infos:
        title = info.get("title")
        if not (title or "").strip():
            continue
        if not _has_all_words(q, title, info.get("subtitle"), *(info.get("authors") or [])):
            continue
        if _core_title_key(title) != clave_q:
            if (info.get("language") or "es").split("-")[0] not in _SEARCH_LANGS:
                continue
            if _is_bundle(title) and not _is_bundle(q):
                continue
        out.append({**_google_book_fields(info), "title": _clean_display_title(title)})
    return out


async def _google_books_by_author(client: httpx.AsyncClient, author: str, exclude_title: Optional[str] = None, lang: str = "es", max_results: int = 20) -> list[dict]:
    """Otros libros del mismo autor vía Google Books, para "Más del mismo
    autor" — a diferencia de _google_books_lookup, aquí interesan VARIOS
    resultados, no el primero. Nunca lanza (mismo criterio que el resto de
    llamadas a APIs externas de este archivo): ante cualquier fallo devuelve
    lista vacía y quien llame simplemente no muestra la sección.

    Restringido al idioma del libro que se está viendo (`lang`, ver
    _detect_language — antes siempre español): sin esto, un autor con obra muy
    traducida devuelve el mismo libro una y otra vez en varios idiomas
    (edición original en inglés, edición en español, "Classroom Edition"...)
    — la app y la biblioteca del jugador son en español, así que no aporta
    nada y solo duplica. El deduplicado por `_core_title_key` (en vez de
    título normalizado a secas) se encarga del resto: distintas ediciones
    del mismo libro EN ESPAÑOL (edición ilustrada, con subtítulo de saga...)
    siguen siendo, para esto, "el mismo libro".

    Google Books tope a 20 resultados por petición pase lo que sea en
    "maxResults" — con un autor muy prolífico y muy reeditado (Sanderson:
    300 resultados totales), los libros base de una saga bien pueden quedar
    enterrados más allá de esos primeros 20, tapados por ediciones
    ilustradas/reediciones más recientes — issue reportada: "de Nacidos de
    la Bruma no me sale ninguno". Se piden 3 páginas EN PARALELO
    (startIndex 0/20/40, hasta 60 resultados en bruto) en vez de solo la
    primera — el coste en latencia es el de la más lenta, no la suma,
    porque van con asyncio.gather."""
    async def fetch_page(start_index: int) -> list[dict]:
        params = {"q": f'inauthor:"{author}"', "maxResults": max_results, "startIndex": start_index, "langRestrict": lang}
        if GOOGLE_BOOKS_API_KEY:
            params["key"] = GOOGLE_BOOKS_API_KEY
        try:
            r = await client.get("https://www.googleapis.com/books/v1/volumes", params=params, timeout=10)
            # Google responde 503 a ratos a estas búsquedas (visto el
            # 2026-10-18, #57): se reintenta una vez, y sin langRestrict, que
            # es lo que más le cuesta. El idioma se filtra igual abajo, por el
            # `language` de cada resultado.
            if r.status_code == 503:
                params.pop("langRestrict", None)
                r = await client.get("https://www.googleapis.com/books/v1/volumes", params=params, timeout=10)
            if r.status_code != 200:
                _avisar_google(r)
                return []
            return r.json().get("items") or []
        except Exception:
            return []

    pages = await asyncio.gather(*(fetch_page(i * max_results) for i in range(3)))
    items = [item for page in pages for item in page]

    target_author = _normalize_title(author)
    raw = []
    for item in items:
        info = item.get("volumeInfo", {})
        title = info.get("title")
        if not title:
            continue
        # `langRestrict` en la petición es, en la práctica, solo orientativo
        # — Google Books lo ignora a menudo con "inauthor:" y devuelve igual
        # ediciones en inglés/alemán/etc. mezcladas con las de español (visto
        # en pruebas reales) — el campo `language` de cada resultado sí es
        # fiable, así que el filtro real va aquí.
        if info.get("language") != lang:
            continue
        key = _core_title_key(title)
        if not key:
            continue
        if exclude_title and _is_excluded_title(title, exclude_title, author):
            continue
        # inauthor: es una búsqueda difusa que puede devolver un libro donde
        # nuestro autor solo aparece de refilón (antología con muchos
        # colaboradores, libro de otra persona con nombre parecido/coincidente
        # — "John Williams" es autor de "Stoner" Y también el compositor de
        # cine, entre otros) — se exige una coincidencia EXACTA (normalizada)
        # con alguno de los autores del resultado, no solo "se parece", y se
        # descartan antologías con muchos colaboradores (un libro con más de
        # 3 autores casi nunca es "una obra más de este autor" en el sentido
        # que le interesa a esta sección) para no llenar "Más del mismo
        # autor" de libros que no son realmente de este autor.
        authors = info.get("authors") or []
        if len(authors) > 3 or not any(_normalize_title(a) == target_author for a in authors):
            continue
        found_isbn = None
        for ident in info.get("industryIdentifiers") or []:
            if ident.get("type") == "ISBN_13":
                found_isbn = ident.get("identifier")
                break
            if ident.get("type") == "ISBN_10" and not found_isbn:
                found_isbn = ident.get("identifier")
        year_match = re.search(r"\d{4}", info.get("publishedDate") or "")
        images = info.get("imageLinks") or {}
        cover = images.get("thumbnail") or images.get("smallThumbnail")
        raw.append({
            "title":       title,
            "author":      ", ".join(info.get("authors") or []) or author,
            "isbn":        found_isbn,
            "year":        int(year_match.group()) if year_match else None,
            "genre":       _pick_genre(info.get("categories") or []),
            "num_pages":   info.get("pageCount"),
            "cover_url":   cover.replace("http://", "https://") if cover else None,
            "synopsis":    info.get("description"),
            "open_lib_key": None,
        })
    return _dedupe_candidates(raw, author)


async def _open_library_isbn_for_book(client: httpx.AsyncClient, isbn: Optional[str], open_lib_key: Optional[str]) -> Optional[str]:
    """El etiquetado de saga ("series:...") de Open Library vive en los datos
    de EDICIÓN (bibkey por ISBN), no en los de "work" — sin ISBN guardado no
    hay forma directa de consultarlo. Si el libro solo tiene open_lib_key
    (p.ej. añadido por búsqueda de texto sin ISBN), se intenta sacar un ISBN
    de cualquiera de sus ediciones antes de rendirse."""
    if isbn:
        return isbn
    if not open_lib_key:
        return None
    try:
        clean = open_lib_key.lstrip('/')
        r = await client.get(f"https://openlibrary.org/{clean}/editions.json", params={"limit": 5}, timeout=10)
        if r.status_code != 200:
            return None
        for entry in r.json().get("entries", []):
            ids = entry.get("isbn_13") or entry.get("isbn_10") or []
            if ids:
                return ids[0]
    except Exception:
        pass
    return None


async def _open_library_work_key_for_isbn(client: httpx.AsyncClient, isbn: Optional[str]) -> Optional[str]:
    """El "work" (obra, independiente de edición/idioma/traducción) al que
    pertenece una edición concreta — clave para reconocer el libro actual
    dentro de un grupo de saga aunque el título guardado sea una traducción
    distinta del título con el que Open Library indexa la obra (su etiquetado
    de sagas es casi siempre en el idioma original). Sin esto, un libro
    traducido nunca se reconocería a sí mismo dentro de su propia saga.

    Cacheado para siempre (ver _cache_get/_cache_set) SOLO cuando la
    respuesta llega bien: qué obra corresponde a un ISBN concreto no cambia
    nunca, así que hasta un "no tiene works" de verdad es un hecho estable
    y se cachea igual que un resultado positivo. Un fallo de red o de
    Open Library en sí, en cambio, nunca se cachea — podría ser temporal,
    y cachear "no se encontró nada" por eso dejaría el ISBN sin resolver
    para siempre aunque el servicio se recupere al minuto siguiente."""
    if not isbn:
        return None
    cache_key = f"isbn_work_key:{isbn}"
    cached = _cache_get(cache_key)
    if cached is not _CACHE_MISS:
        return cached
    try:
        r = await client.get(f"https://openlibrary.org/isbn/{isbn}.json", timeout=10, follow_redirects=True)
    except Exception:
        return None
    if r.status_code != 200:
        return None
    works = r.json().get("works") or []
    result = works[0].get("key") if works else None
    _cache_set(cache_key, result)
    return result


async def _open_library_edition_in(client: httpx.AsyncClient, work_key: str, lang: str = "es") -> Optional[dict]:
    """Edición en el idioma `lang` de una obra de Open Library (issue
    reportada: "Sigue con..." mostraba título y portada en el idioma original
    de catalogación, casi siempre inglés; issue #7: ahora el idioma es el del
    libro que se está viendo, no siempre español) — de entre todas las
    ediciones catalogadas en ese idioma, la de año de publicación más
    reciente (mejor proxy de "portada actual"); a igualdad de año, la que
    tenga portada (issue #7, revisión: antes ganaba la última procesada
    aunque no la tuviera). None si no hay ninguna en ese idioma — quien
    llame se queda con los datos originales antes que sin nada."""
    ol_lang = _OL_LANG.get(lang)
    if not ol_lang:
        return None
    try:
        clean = work_key.lstrip('/')
        r = await client.get(f"https://openlibrary.org/{clean}/editions.json", params={"limit": 50}, timeout=10)
        if r.status_code != 200:
            return None
        entries = r.json().get("entries") or []
    except Exception:
        return None
    best, best_rank = None, None
    for e in entries:
        langs = [l.get("key") for l in (e.get("languages") or [])]
        if f"/languages/{ol_lang}" not in langs:
            continue
        year_match = re.search(r"\d{4}", e.get("publish_date") or "")
        year = int(year_match.group()) if year_match else 0
        cover_id = next((c for c in (e.get("covers") or []) if c and c > 0), None)
        rank = (year, cover_id is not None)
        if best_rank is not None and rank <= best_rank:
            continue
        best_rank = rank
        best = {
            "title":     e.get("title"),
            "cover_url": f"https://covers.openlibrary.org/b/id/{cover_id}-M.jpg" if cover_id else None,
            "isbn":      (e.get("isbn_13") or e.get("isbn_10") or [None])[0],
            "year":      year or None,
        }
    return best


async def _prefer_edition_in(client: httpx.AsyncClient, book: dict, lang: str = "es") -> dict:
    """Sustituye título/portada/ISBN/año de un libro de un grupo de saga por
    los de su edición en `lang` más reciente si existe (ver
    _open_library_edition_in) — el orden del grupo ya se decide ANTES de
    esta sustitución (por año de publicación ORIGINAL, no el de la
    traducción), así que esto solo cambia lo que se muestra, nunca el
    orden."""
    if not book.get("open_lib_key"):
        return book
    edition = await _open_library_edition_in(client, book["open_lib_key"], lang)
    if not edition:
        return book
    return {
        **book,
        "title":      edition["title"] or book["title"],
        "cover_url":  edition["cover_url"] or book["cover_url"],
        "isbn":       edition["isbn"] or book["isbn"],
        "year":       edition["year"] or book["year"],
    }


async def _open_library_series_groups(client: httpx.AsyncClient, lookup_isbn: str, lang: str = "es") -> list[dict]:
    """Sagas que Open Library tiene etiquetadas para este libro (dado ya un
    ISBN resuelto — ver _open_library_isbn_for_book), cada una como grupo
    independiente (p.ej. un libro del Cosmere de Sanderson puede llevar
    "series:mistborn" o "series:stormlight_archive", nunca un "series:cosmere"
    que mezclaría sub-sagas incompatibles en un único orden inventado) — así
    un libro con varias etiquetas de saga da varios grupos separados, y un
    libro sin ninguna (standalone) no devuelve nada en vez de forzar una
    relación que no existe.

    Solo se usa el prefijo estructurado "series:" — se probó también a
    aceptar subjects sueltos sin prefijo que "parecían" nombre de saga
    (mayúsculas, tamaño pequeño del subject) para casos como "El nombre del
    viento" (etiquetado solo como "The Kingkiller Chronicle", sin prefijo),
    pero salió mal en la práctica: con "El imperio final" (Mistborn), un
    subject suelto llamado "Covert Operations" (por la trama de intriga)
    coló como si fuera una saga y mezcló libros de un autor completamente
    distinto. Mejor quedarse sin sección de saga en algún caso (como
    Kingkiller) que arriesgarse a mostrar una relación falsa.

    El orden dentro de cada grupo es first_publish_year (mejor proxy gratuito
    disponible); el propio dato de qué libros pertenecen a la saga es el
    etiquetado manual/colectivo de Open Library, así que puede estar
    incompleto (una saga larga con solo 2 de 5 tomos etiquetados) — no es
    incorrecto, solo puede faltar algún volumen. Por el mismo motivo, un
    libro puede tener más de una etiqueta "series:" que en realidad
    describen la misma saga (variantes de catalogación) — se descartan
    grupos cuyos libros ya estén todos cubiertos por otro grupo mayor."""
    try:
        r = await client.get(
            f"https://openlibrary.org/api/books?bibkeys=ISBN:{lookup_isbn}&format=json&jscmd=data",
            timeout=10,
        )
        data = r.json().get(f"ISBN:{lookup_isbn}", {})
    except Exception:
        return []
    subjects = data.get("subjects") or []
    series_urls = []
    for s in subjects:
        name, url = s.get("name") or "", s.get("url") or ""
        if url and name.lower().startswith("series:"):
            series_urls.append((name.split(":", 1)[1].strip(), url))
    if not series_urls:
        return []

    async def fetch_group(label: str, url: str) -> Optional[dict]:
        slug = url.rstrip("/").rsplit("/", 1)[-1]
        try:
            r = await client.get(f"https://openlibrary.org/subjects/{slug}.json", params={"limit": 50}, timeout=10)
            if r.status_code != 200:
                return None
            works = r.json().get("works") or []
        except Exception:
            return None
        books = []
        for w in works:
            author_name = ", ".join(a.get("name") for a in (w.get("authors") or []) if a.get("name"))
            books.append({
                "title":        w.get("title"),
                "author":       author_name or None,
                "year":         w.get("first_publish_year"),
                "cover_url":    f"https://covers.openlibrary.org/b/id/{w['cover_id']}-M.jpg" if w.get("cover_id") else None,
                "isbn":         None,
                "genre":        None,
                "num_pages":    None,
                "open_lib_key": w.get("key"),
            })
        # Una "saga" de un único libro no aporta nada aquí — o el volumen
        # que falta simplemente no está etiquetado, o el subject no era de
        # verdad una saga; en ambos casos, mejor no mostrar el grupo.
        if len(books) < 2:
            return None
        # El orden se decide con el año de publicación ORIGINAL (arriba),
        # antes de sustituir por la edición en español — la traducción se
        # muestra, pero el orden de la saga no depende de cuándo se tradujo.
        books.sort(key=lambda b: (b["year"] is None, b["year"] or 0, b["title"] or ""))
        books = list(await asyncio.gather(*(_prefer_edition_in(client, b, lang) for b in books)))
        return {"label": label, "books": books, "_keys": {b["open_lib_key"] for b in books if b.get("open_lib_key")}}

    results = await asyncio.gather(*(fetch_group(label, url) for label, url in series_urls))
    groups = [g for g in results if g]

    # Un mismo libro puede llevar varias etiquetas "series:" que en el fondo
    # describen la misma saga (catalogación duplicada) — si el conjunto de
    # libros de un grupo está enteramente contenido en otro grupo mayor, es
    # el mismo grupo repetido bajo otro nombre; se descarta el más pequeño.
    groups.sort(key=lambda g: len(g["_keys"]), reverse=True)
    kept = []
    for g in groups:
        if any(g["_keys"] and g["_keys"] <= kept_g["_keys"] for kept_g in kept):
            continue
        kept.append(g)
    for g in kept:
        del g["_keys"]
    return kept


# Wikidata requiere un User-Agent identificable en sus condiciones de uso
# (si no, algunas peticiones se limitan/rechazan sin aviso claro).
_WIKIDATA_HEADERS = {"User-Agent": "Puchi-Luniteca/1.0 (proyecto personal; github.com/wandering-code/puchi)"}


async def _wikidata_find_work(client: httpx.AsyncClient, title: str, author: Optional[str], lang: str = "es") -> Optional[dict]:
    """Respaldo de _open_library_series_groups cuando Open Library no tiene
    la saga etiquetada — issue reportada: pasa muy a menudo, ni Harry Potter
    la tiene completa allí (2 de 7 tomos). Wikidata modela "parte de la
    serie" (P179) con un número de posición explícito (P1545) en vez de un
    simple tag de texto, así que da orden de verdad, no solo agrupación.

    La búsqueda por título es de texto libre y puede devolver homónimos (dos
    novelas distintas con el mismo título) — se descarta cualquier candidato
    cuya descripción no mencione al autor esperado, igual de estricto que
    _google_books_by_author con "inauthor:"."""
    try:
        r = await client.get(
            "https://www.wikidata.org/w/api.php",
            params={"action": "wbsearchentities", "search": title, "language": lang, "format": "json", "type": "item", "limit": 8},
            headers=_WIKIDATA_HEADERS, timeout=10,
        )
        candidates = r.json().get("search", []) if r.status_code == 200 else []
    except Exception:
        candidates = []
    if not candidates:
        return None

    target_words = [w for w in _normalize_title(author).split() if len(w) > 2] if author else []

    for cand in candidates:
        if target_words:
            desc = (cand.get("description") or "").lower()
            if not desc or not any(w in desc for w in target_words):
                continue
        try:
            r = await client.get(
                f"https://www.wikidata.org/wiki/Special:EntityData/{cand['id']}.json",
                headers=_WIKIDATA_HEADERS, timeout=10,
            )
            claims = r.json()["entities"][cand["id"]]["claims"] if r.status_code == 200 else {}
        except Exception:
            claims = {}
        if "P179" not in claims:  # "parte de la serie" — sin esto no hay saga que mostrar
            continue
        p179 = claims["P179"][0]
        series_qid = p179.get("mainsnak", {}).get("datavalue", {}).get("value", {}).get("id")
        if not series_qid:
            continue
        ordinal = None
        for q in p179.get("qualifiers", {}).get("P1545", []):
            try:
                ordinal = float(q["datavalue"]["value"])
            except (KeyError, ValueError, TypeError):
                pass
        return {"qid": cand["id"], "series_qid": series_qid, "ordinal": ordinal}
    return None


async def _wikidata_label(client: httpx.AsyncClient, qid: str, lang: str = "es") -> Optional[str]:
    """Nombre para enseñar de una entidad de Wikidata (la serie) — en el
    idioma del libro si existe, si no en inglés antes que enseñar el QID en
    bruto."""
    try:
        r = await client.get(
            "https://www.wikidata.org/w/api.php",
            params={"action": "wbgetentities", "ids": qid, "props": "labels", "languages": f"{lang}|en", "format": "json"},
            headers=_WIKIDATA_HEADERS, timeout=10,
        )
        if r.status_code != 200:
            return None
        labels = r.json().get("entities", {}).get(qid, {}).get("labels", {})
        return (labels.get(lang) or labels.get("en") or {}).get("value")
    except Exception:
        return None


# Tipos de Wikidata que son una saga (o sub-saga), no un libro: "Wax &
# Wayne" cuelga de "Nacidos de la bruma" como si fuera un tomo más — issue #7.
_WIKIDATA_SERIES_TYPES = "wd:Q277759 wd:Q1667921 wd:Q7725310"


async def _wikidata_series_members(client: httpx.AsyncClient, series_qid: str, lang: str = "es") -> list[dict]:
    """Todos los miembros conocidos de la saga en Wikidata, con su posición
    si la tienen (algún spin-off/relato suelto puede no llevar número) — en
    español si hay etiqueta, si no en inglés. A diferencia del listado de
    subjects de Open Library (visto en la práctica limitado a 1-2 libros por
    saga), esto suele devolver la saga completa en una sola consulta."""
    query = f"""
    SELECT ?work ?workLabel ?ordinal ?native WHERE {{
      ?work wdt:P179 wd:{series_qid}.
      FILTER NOT EXISTS {{ ?work wdt:P31 ?t. VALUES ?t {{ {_WIKIDATA_SERIES_TYPES} }} }}
      OPTIONAL {{ ?work p:P179 ?st. ?st ps:P179 wd:{series_qid}; pq:P1545 ?ordinal. }}
      OPTIONAL {{ ?work rdfs:label ?native. FILTER(lang(?native) = "{lang}") }}
      SERVICE wikibase:label {{ bd:serviceParam wikibase:language "{lang},en". }}
    }}
    """
    try:
        r = await client.get(
            "https://query.wikidata.org/sparql", params={"query": query, "format": "json"},
            headers=_WIKIDATA_HEADERS, timeout=15,
        )
        bindings = r.json().get("results", {}).get("bindings", []) if r.status_code == 200 else []
    except Exception:
        bindings = []
    members = []
    for b in bindings:
        label = b.get("workLabel", {}).get("value")
        # Sin etiqueta en español NI en inglés, el propio servicio de
        # Wikidata rellena `workLabel` con el identificador en bruto
        # ("Q3211068") en vez de dejarlo vacío — issue reportada: salía tal
        # cual como si fuera el título del libro. Mejor no mostrar ese
        # miembro que enseñar un código sin sentido para el jugador.
        if not label or re.fullmatch(r"Q\d+", label):
            continue
        ordinal_raw = b.get("ordinal", {}).get("value")
        try:
            ordinal = float(ordinal_raw) if ordinal_raw is not None else None
        except ValueError:
            ordinal = None
        # Sin número de tomo Y sin título en el idioma del libro: casi
        # siempre un relato corto o un recopilatorio nunca traducido
        # ("Dawnshard", "The Stormlight Archive (Part One)") — issue #7:
        # salían en inglés en mitad de una saga en español. Un tomo con
        # número se queda aunque no esté traducido: quitarlo dejaría un
        # hueco en el orden.
        if ordinal is None and not b.get("native"):
            continue
        members.append({"qid": b["work"]["value"].rsplit("/", 1)[-1], "title": label, "ordinal": ordinal})

    # Wikidata puede tener MÁS DE UNA entidad para el mismo libro dentro de
    # la misma saga (dos catalogaciones distintas que nadie fusionó nunca)
    # — issue reportada: "La espada de fuego" salía duplicado, cada libro
    # de la saga por dos, con QIDs distintos pero mismo título y posición.
    # Mismo criterio de deduplicado por título que _dedupe_candidates: si
    # dos miembros comparten título (o muy parecido), se funden en uno,
    # quedándose con el que sí tenga posición si el otro no la tiene.
    deduped: list[dict] = []
    for m in members:
        key = _core_title_key(m["title"])
        dup = next(
            (d for d in deduped if d["_key"] == key or (key and difflib.SequenceMatcher(None, d["_key"], key).ratio() >= 0.87)),
            None,
        ) if key else None
        if dup is None:
            deduped.append({**m, "_key": key})
        elif dup["ordinal"] is None and m["ordinal"] is not None:
            dup.update(m)
    for d in deduped:
        del d["_key"]

    deduped.sort(key=lambda m: (m["ordinal"] is None, m["ordinal"] or 0, m["title"]))
    return deduped


async def _open_library_work_title(client: httpx.AsyncClient, work_key: Optional[str]) -> Optional[str]:
    """Título de la "obra" de Open Library (independiente de edición/
    traducción) — a menudo es el título ORIGINAL, útil como segundo intento
    en Wikidata cuando el título en español no tiene alias allí (bastante
    frecuente en libros menos mainstream — issue reportada: "La voluntad de
    muchos" no se encontraba así, pero sí existe en Wikidata bajo su título
    original "The Shadow of What Was Lost"). `work_key` ya viene resuelto
    por quien llama (related_books ya lo calcula para las sagas de OL)."""
    if not work_key:
        return None
    try:
        r = await client.get(f"https://openlibrary.org{work_key}.json", timeout=10)
        if r.status_code != 200:
            return None
        return r.json().get("title")
    except Exception:
        return None


async def _wikidata_series_group(client: httpx.AsyncClient, db: Session, title: str, author: Optional[str], lang: str = "es") -> Optional[dict]:
    """Grupo de saga con la misma forma que devuelve _open_library_series_groups
    (label + books), pero resuelto vía Wikidata — solo se llama como
    respaldo cuando Open Library no dio ninguno. Wikidata no cataloga
    portada/páginas de forma fiable (no es su objetivo, es una enciclopedia
    de datos, no un catálogo de ediciones), así que cada miembro se
    enriquecería con eso vía Google Books — PERO solo para los que no
    tengamos ya en el catálogo local: si el jugador (o cualquiera) ya añadió
    ese libro, sus datos guardados sirven igual y nos ahorramos la llamada.
    Con una saga de 7-9 tomos y una cuota diaria de Google Books compartida
    por toda la app (ver issue reportada: "no quiero estar creando una
    clave nueva cada vez"), pedir solo lo que de verdad falta es la única
    forma de que esto sea sostenible a diario, no solo un parche puntual."""
    found = await _wikidata_find_work(client, title, author, lang)
    if not found:
        return None
    members, series_label = await asyncio.gather(
        _wikidata_series_members(client, found["series_qid"], lang),
        _wikidata_label(client, found["series_qid"], lang),
    )
    if len(members) < 2:
        return None

    # Candidatos locales del mismo autor, indexados por título "pelado" —
    # una sola consulta a la BBDD para toda la saga, no una por libro.
    local_by_key: dict[str, Book] = {}
    if author:
        for local in db.query(Book).filter(Book.author.ilike(f"%{author}%")).all():
            key = _core_title_key(local.title)
            if key:
                local_by_key[key] = local

    def find_local(book_title: str) -> Optional[Book]:
        key = _core_title_key(book_title)
        if not key:
            return None
        if key in local_by_key:
            return local_by_key[key]
        for k, local in local_by_key.items():
            if difflib.SequenceMatcher(None, key, k).ratio() >= 0.87:
                return local
        return None

    locals_by_member = [find_local(m["title"]) for m in members]
    to_fetch = [m for m, loc in zip(members, locals_by_member) if loc is None]
    fetched = await asyncio.gather(*(
        _google_books_lookup(client, f"{m['title']} {author or ''}".strip(), lang=lang, expect_title=m["title"])
        for m in to_fetch
    ))
    fetched_by_qid = dict(zip((m["qid"] for m in to_fetch), fetched))

    books = []
    for m, local in zip(members, locals_by_member):
        if local:
            extra = {
                "author": local.author, "year": local.year, "cover_url": local.cover_url,
                "isbn": local.isbn, "genre": local.genre, "num_pages": local.num_pages,
            }
        else:
            extra = fetched_by_qid.get(m["qid"]) or {}
        books.append({
            "title":        m["title"],
            "author":       extra.get("author") or author,
            "year":         extra.get("year"),
            "cover_url":    extra.get("cover_url"),
            "isbn":         extra.get("isbn"),
            "genre":        extra.get("genre"),
            "num_pages":    extra.get("num_pages"),
            "open_lib_key": None,
            # Wikidata no tiene un equivalente a open_lib_key con el que
            # _related_candidate_out reconozca "este es el libro actual" —
            # se marca aquí directamente, comparando el propio qid.
            "is_current":   m["qid"] == found["qid"],
            "position":     m["ordinal"],
        })
    return {"label": series_label or "Saga", "books": books}


async def _open_library_author_key_for_work(client: httpx.AsyncClient, work_key: Optional[str]) -> Optional[str]:
    """El autor (id estable de Open Library, no un nombre de texto) al que
    pertenece esta obra — permite listar el resto de su bibliografía sin el
    problema de los homónimos (dos personas reales distintas con el mismo
    nombre, p.ej. hay más de un "John Williams" publicado)."""
    if not work_key:
        return None
    try:
        clean = work_key.lstrip('/')
        r = await client.get(f"https://openlibrary.org/{clean}.json", timeout=10)
        if r.status_code != 200:
            return None
        for a in r.json().get("authors") or []:
            key = (a.get("author") or {}).get("key")
            if key:
                return key
    except Exception:
        pass
    return None


async def _open_library_works_by_author(client: httpx.AsyncClient, author_key: str, author_label: Optional[str], exclude_title: Optional[str], lang: str = "es", max_results: int = 40) -> list[dict]:
    """Bibliografía de un autor por su id de Open Library (vía search.json
    filtrado por `author_key:`, no por nombre) — a diferencia de
    _google_books_by_author (búsqueda de texto sobre "inauthor:", que puede
    devolver libros de otra persona distinta con el mismo nombre, o
    antologías donde nuestro autor solo es uno más entre muchos
    colaboradores), aquí no hay ambigüedad posible: son EXACTAMENTE las obras
    catalogadas bajo ese id — y a diferencia del listado de bibliografía
    (/authors/{id}/works.json, usado antes), search.json sí trae portada e
    ISBN por edición.

    Open Library no separa fiablemente por idioma (su campo `language` casi
    nunca está relleno) — así que el mismo libro puede aparecer una vez por
    cada idioma en el que tenga edición catalogada. Tras deduplicar
    ediciones del mismo libro (_dedupe_candidates), se filtra a las que
    "parecen español" (_looks_spanish, ver comentario ahí); si eso deja la
    lista vacía (autor sin ninguna edición en español conocida), se enseña
    la lista sin filtrar antes que no enseñar nada — "predominio", no
    "exclusividad"."""
    try:
        clean_key = author_key.lstrip('/').rsplit('/', 1)[-1]
        r = await client.get("https://openlibrary.org/search.json", params={
            "q": f"author_key:{clean_key}",
            "fields": "title,first_publish_year,cover_i,isbn,key",
            "limit": max_results,
        }, timeout=10)
        if r.status_code != 200:
            return []
        docs = r.json().get("docs") or []
    except Exception:
        return []

    raw = []
    for d in docs:
        title = d.get("title")
        key = _core_title_key(title)
        # Los títulos en alfabetos no latinos normalizan a cadena vacía — se
        # descartan en vez de enseñar entradas que el jugador no podría leer.
        if not key:
            continue
        if exclude_title and _is_excluded_title(title, exclude_title, author_label):
            continue
        raw.append({
            "title":        title,
            "author":       author_label,
            "isbn":         (d.get("isbn") or [None])[0],
            "year":         d.get("first_publish_year"),
            "genre":        None,
            "num_pages":    None,
            "cover_url":    f"https://covers.openlibrary.org/b/id/{d['cover_i']}-M.jpg" if d.get("cover_i") else None,
            "open_lib_key": d.get("key"),
        })
    deduped = _dedupe_candidates(raw, author_label)
    # En español, el filtro afinado de siempre; en otro idioma (issue #7),
    # el genérico por palabras vacías.
    fits = (lambda t: _looks_spanish(t) and not _otro_romance(t)) if lang == "es" else (lambda t: _title_fits_lang(t, lang))
    in_lang = [c for c in deduped if fits(c["title"])]
    return in_lang or deduped


async def _fetch_book_metadata(title: Optional[str] = None, author: Optional[str] = None, isbn: Optional[str] = None) -> dict:
    """Combina Google Books y Open Library para autocompletar los datos de un
    libro. Prioridad por campo: Google Books en español > Google Books en
    cualquier idioma > Open Library — así se consigue sinopsis en español
    cuando existe, sin perder los datos de Open Library (portadas, páginas...)
    cuando Google Books no tiene el libro. Usado tanto por la carga masiva
    por Excel como por el refresco de datos de un libro ya guardado."""
    query = " ".join(w for w in (title, author) if w).strip()
    open_lib_key = None
    ol_data: dict = {}

    async with httpx.AsyncClient() as client:
        google_es  = await _google_books_lookup(client, query, isbn=isbn, lang="es", expect_title=title)
        google_any = await _google_books_lookup(client, query, isbn=isbn, expect_title=title)

        if isbn:
            try:
                r = await client.get(
                    f"https://openlibrary.org/api/books?bibkeys=ISBN:{isbn}&format=json&jscmd=data",
                    timeout=10,
                )
                data = r.json().get(f"ISBN:{isbn}", {})
                if data:
                    cover = data.get("cover", {})
                    subjects = [s.get("name") for s in (data.get("subjects") or []) if s.get("name")]
                    year_match = re.search(r"\d{4}", data.get("publish_date") or "")
                    ol_data = {
                        "author":    (data.get("authors") or [{}])[0].get("name"),
                        "cover_url": cover.get("medium") or cover.get("small"),
                        "num_pages": data.get("number_of_pages"),
                        "year":      int(year_match.group()) if year_match else None,
                        "genre":     _pick_genre(subjects),
                    }
                    edition = await client.get(f"https://openlibrary.org/isbn/{isbn}.json", timeout=10, follow_redirects=True)
                    if edition.status_code == 200:
                        works = edition.json().get("works") or []
                        if works:
                            open_lib_key = works[0].get("key")
            except Exception:
                pass
        elif query:
            ol_fields = "key,title,author_name,isbn,cover_i,number_of_pages_median,first_publish_year,subject"
            try:
                r = await client.get(
                    "https://openlibrary.org/search.json",
                    params={"q": query, "limit": 1, "fields": ol_fields},
                    timeout=10,
                )
                docs = r.json().get("docs", [])
                # A veces el buscador de Open Library devuelve 0 resultados
                # para título+autor combinados sin motivo aparente (p. ej.
                # ciertas iniciales con puntos como "J.K." junto a un título
                # con tilde) aunque el título solo sí encuentre el libro —
                # capricho del analizador de su buscador (Solr), no algo que
                # podamos arreglar del lado del autor. Si falla la combinada,
                # se reintenta solo con el título antes de rendirse.
                if not docs and author and title:
                    r = await client.get(
                        "https://openlibrary.org/search.json",
                        params={"q": title, "limit": 1, "fields": ol_fields},
                        timeout=10,
                    )
                    docs = r.json().get("docs", [])
                # Sin ISBN esto es texto libre — igual que con Google Books,
                # se descarta si el título del resultado no es razonablemente
                # el mismo libro (ver _titles_match), para no devolver datos
                # de un homónimo o de otra obra distinta.
                if docs and _titles_match(docs[0].get("title"), title):
                    d = docs[0]
                    open_lib_key = d.get("key")
                    ol_data = {
                        "author":    (d.get("author_name") or [None])[0],
                        "isbn":      (d.get("isbn") or [None])[0],
                        "cover_url": f"https://covers.openlibrary.org/b/id/{d['cover_i']}-M.jpg" if d.get("cover_i") else None,
                        "num_pages": d.get("number_of_pages_median"),
                        "year":      d.get("first_publish_year"),
                        "genre":     _pick_genre(d.get("subject") or []),
                    }
            except Exception:
                pass

        # Sinopsis de Open Library: solo se llega aquí si ni Google ES ni
        # Google (cualquier idioma) tenían descripción — sirve de último
        # recurso, casi siempre en inglés.
        if open_lib_key and not (google_es or {}).get("synopsis") and not (google_any or {}).get("synopsis"):
            try:
                r = await client.get(f"https://openlibrary.org{open_lib_key}.json", timeout=10)
                if r.status_code == 200:
                    desc = r.json().get("description")
                    if isinstance(desc, dict):
                        desc = desc.get("value")
                    ol_data["synopsis"] = desc
            except Exception:
                pass

    merged = {}
    for field in ("author", "synopsis", "cover_url", "isbn", "num_pages", "year", "genre"):
        merged[field] = (
            (google_es or {}).get(field)
            or (google_any or {}).get(field)
            or ol_data.get(field)
        )
    merged["isbn"] = merged.get("isbn") or isbn
    merged["open_lib_key"] = open_lib_key
    merged["source"] = "isbn" if isbn else ("search" if title else None)
    return merged


class _SubidasEstaticas(StaticFiles):
    """Lomos, portadas y avatares se guardan para siempre en el navegador: sus nombres
    no se reutilizan nunca (uuid al subir, hash de la URL de origen al
    cachear una portada externa), así que el mismo nombre es siempre el mismo
    archivo. Sin esto Cloudflare les ponía 4 horas y, pasadas, cada apertura
    de la estantería volvía a pedir todos los lomos y se veían llegar. Los
    avatares entraron después: con esas 4 horas, la foto de la barra de
    arriba se volvía a descargar y a veces se quedaba pintada a medias."""
    async def get_response(self, path, scope):
        respuesta = await super().get_response(path, scope)
        if respuesta.status_code == 200 and path.startswith(('spines/', 'covers/', 'avatars/')):
            respuesta.headers['Cache-Control'] = 'public, max-age=31536000, immutable'
        return respuesta


app = FastAPI(title="Luni API")
app.mount("/uploads", _SubidasEstaticas(directory=os.path.join(os.path.dirname(__file__), 'uploads')), name="uploads")
# Audiolibros (#58-#71): su propio módulo, para no engordar más este archivo.
app.include_router(audiolibros.router)
app.include_router(audiolibros.worker_router)
app.include_router(audiolibros_escuchar.router)
app.include_router(audiolibros_peticiones.router)
app.include_router(avisos_audiolibros.router)
app.include_router(push.router)
app.include_router(novedades.router)
app.include_router(eventos.router)
app.include_router(valoraciones.router)
app.include_router(epubs.router)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5175",
        "http://localhost:5176",
        "http://192.168.1.94:5175",
        "http://192.168.1.89:5176",
        "https://luni.wanderingcode.dev",
    ],
    allow_methods=["*"],
    allow_headers=["*"],
    allow_credentials=True,
)


@app.get("/turn-credentials")
async def turn_credentials(player: Player = Depends(get_current_player)):
    if not COTURN_STATIC_SECRET or not COTURN_EXTERNAL_IP:
        return []
    username = f"{int(time.time()) + TURN_CRED_TTL_S}:{player.id}"
    digest = hmac.new(COTURN_STATIC_SECRET.encode(), username.encode(), hashlib.sha1).digest()
    credential = base64.b64encode(digest).decode()
    host = f"{COTURN_EXTERNAL_IP}:3478"
    return [
        {"urls": f"stun:{host}"},
        {"urls": f"turn:{host}?transport=udp", "username": username, "credential": credential},
        {"urls": f"turn:{host}?transport=tcp", "username": username, "credential": credential},
    ]


def _esperar_bd(intentos=60, pausa=2):
    """Espera a que Postgres acepte conexiones (issue #56).

    Tras un corte de luz Docker levanta todos los contenedores a la vez, y
    Postgres tarda unos segundos en recuperarse. Sin esta espera el arranque
    fallaba y, con --reload, el contenedor seguía "Up" pero sin servir (502).
    """
    from sqlalchemy import text
    from sqlalchemy.exc import OperationalError
    for n in range(1, intentos + 1):
        try:
            with engine.connect() as conn:
                conn.execute(text("SELECT 1"))
            return
        except OperationalError:
            if n == intentos:
                raise
            logging.warning("La base de datos aún no está lista (intento %d/%d)", n, intentos)
            time.sleep(pausa)


@app.on_event("startup")
def startup():
    _esperar_bd()
    crear_tablas()
    _migrate()
    audiolibros.migrar(engine)
    push.migrar()
    _seed_channels()
    _seed_shop_items()


def _migrate():
    """Añade columnas nuevas a tablas existentes sin romper datos. Idempotente."""
    from sqlalchemy import text
    stmts = [
        # books: metadatos enriquecidos
        "ALTER TABLE books ADD COLUMN IF NOT EXISTS num_pages INTEGER",
        "ALTER TABLE books ADD COLUMN IF NOT EXISTS synopsis TEXT",
        "ALTER TABLE books ADD COLUMN IF NOT EXISTS year INTEGER",
        "ALTER TABLE books ADD COLUMN IF NOT EXISTS genre VARCHAR",
        "ALTER TABLE books ADD COLUMN IF NOT EXISTS original_title VARCHAR",

        # personal_shelf: estado y orden físico
        "ALTER TABLE personal_shelf ADD COLUMN IF NOT EXISTS status VARCHAR NOT NULL DEFAULT 'read'",
        "ALTER TABLE personal_shelf ADD COLUMN IF NOT EXISTS sort_order INTEGER",
        # NOTA: hubo aquí un backfill "UPDATE ... SET status='reading' WHERE
        # status='read' AND finished_at IS NULL AND progress>0" pensado para
        # ejecutarse una sola vez al añadir la columna. Al no tener guarda,
        # se repetía en CADA arranque del backend (cada despliegue) y volvía
        # a bajar a "reading" cualquier libro marcado "Leído" sin fecha (su
        # progress se pone a 1.0 al marcarlo leído, así que siempre volvía a
        # encajar en el filtro). Detectado 2026-08-08. Eliminado sin
        # sustituto: el backfill original ya se aplicó hace tiempo.

        # personal_shelf: progreso por páginas y carpetas
        "ALTER TABLE personal_shelf ADD COLUMN IF NOT EXISTS current_page INTEGER",
        "ALTER TABLE personal_shelf ADD COLUMN IF NOT EXISTS custom_total_pages INTEGER",
        "ALTER TABLE personal_shelf ADD COLUMN IF NOT EXISTS folder VARCHAR",

        # personal_shelf: en qué formato se lee (físico/eReader/ambos) y la
        # paginación propia del eReader
        "ALTER TABLE personal_shelf ADD COLUMN IF NOT EXISTS reading_format VARCHAR",
        "ALTER TABLE personal_shelf ADD COLUMN IF NOT EXISTS ereader_total_pages INTEGER",
        # personal_shelf: además se escucha en audiolibro (audiolibros, #67)
        "ALTER TABLE personal_shelf ADD COLUMN IF NOT EXISTS listening BOOLEAN NOT NULL DEFAULT false",

        # personal_shelf: lo que costó esta copia (dato personal, base para
        # estadísticas futuras)
        "ALTER TABLE personal_shelf ADD COLUMN IF NOT EXISTS price FLOAT",

        # books: el lomo de la vista de estantería, generado o subido a mano
        # (ver Book.spine_url en database.py), y su propia copia por jugador
        "ALTER TABLE books ADD COLUMN IF NOT EXISTS spine_url VARCHAR",
        "ALTER TABLE books ADD COLUMN IF NOT EXISTS spine_custom BOOLEAN NOT NULL DEFAULT false",
        # books: el alto real del libro en mm, para que la vista de lomos no
        # tenga que inventárselo (ver Book.height_mm en database.py)
        "ALTER TABLE books ADD COLUMN IF NOT EXISTS height_mm INTEGER",
        "ALTER TABLE personal_shelf ADD COLUMN IF NOT EXISTS spine_url VARCHAR",

        # personal_shelf: rating pasa a float para admitir medios puntos
        """DO $$ BEGIN
             IF (SELECT data_type FROM information_schema.columns
                 WHERE table_name='personal_shelf' AND column_name='rating') = 'integer'
             THEN ALTER TABLE personal_shelf ALTER COLUMN rating TYPE FLOAT USING rating::float;
             END IF;
           END $$""",

        # votes (puntuaciones del club): mismo cambio, mismo motivo — medios puntos
        """DO $$ BEGIN
             IF (SELECT data_type FROM information_schema.columns
                 WHERE table_name='votes' AND column_name='rating') = 'integer'
             THEN ALTER TABLE votes ALTER COLUMN rating TYPE FLOAT USING rating::float;
             END IF;
           END $$""",

        # activity: registro de eventos de lectura
        """CREATE TABLE IF NOT EXISTS activity (
             id         SERIAL PRIMARY KEY,
             player_id  INTEGER NOT NULL REFERENCES players(id) ON DELETE CASCADE,
             book_id    INTEGER NOT NULL REFERENCES books(id)   ON DELETE CASCADE,
             event_type VARCHAR NOT NULL,
             rating     FLOAT,
             created_at TIMESTAMP WITH TIME ZONE DEFAULT now()
           )""",

        # club_shelf: estado del libro en el ciclo de vida del club
        "ALTER TABLE club_shelf ADD COLUMN IF NOT EXISTS status VARCHAR NOT NULL DEFAULT 'finished'",
        "ALTER TABLE club_shelf ADD COLUMN IF NOT EXISTS activated_at TIMESTAMP WITH TIME ZONE",
        # Hasta qué página hay que leer para la próxima quedada: el objetivo
        # vigente del libro. Nullable y sin default: un libro sin objetivo
        # puesto no debe empezar diciendo "hasta la página 0".
        "ALTER TABLE club_shelf ADD COLUMN IF NOT EXISTS next_page INTEGER",
        # Portada y lomo propios del club (ver ClubShelf.cover_url en
        # database.py). NULL = los del libro, así que las filas que ya hay
        # siguen viéndose exactamente igual.
        "ALTER TABLE club_shelf ADD COLUMN IF NOT EXISTS cover_url VARCHAR",
        "ALTER TABLE club_shelf ADD COLUMN IF NOT EXISTS spine_url VARCHAR",
        "ALTER TABLE club_shelf ADD COLUMN IF NOT EXISTS height_mm INTEGER",
        # Renombrar added_by → proposed_by (ADD + UPDATE + DROP es seguro y repetible)
        "ALTER TABLE club_shelf ADD COLUMN IF NOT EXISTS proposed_by INTEGER REFERENCES players(id)",
        """DO $$ BEGIN
             IF EXISTS (SELECT 1 FROM information_schema.columns
                        WHERE table_name='club_shelf' AND column_name='added_by')
             THEN UPDATE club_shelf SET proposed_by = added_by WHERE proposed_by IS NULL AND added_by IS NOT NULL;
                  ALTER TABLE club_shelf DROP COLUMN added_by;
             END IF;
           END $$""",

        # sessions: hora fin y parte a comentar
        "ALTER TABLE sessions ADD COLUMN IF NOT EXISTS end_time VARCHAR",
        "ALTER TABLE sessions ADD COLUMN IF NOT EXISTS part_to_discuss TEXT",
        # sessions: hasta qué página hay que leer PARA LA SIGUIENTE quedada,
        # acordado al cerrar esta. Nullable y sin default: una sesión donde no
        # se acordó nada no debe decir "hasta la página 0".
        "ALTER TABLE sessions ADD COLUMN IF NOT EXISTS next_page INTEGER",

        # channel_members: hasta cuándo ha leído cada jugador ese canal (indicador de no leído)
        "ALTER TABLE channel_members ADD COLUMN IF NOT EXISTS last_read_at TIMESTAMP",

        # players: foto de perfil subida (sustituye al emoji si está presente)
        "ALTER TABLE players ADD COLUMN IF NOT EXISTS avatar_url VARCHAR",

        # players: aprobación de cuenta + pertenencia al club (app de admin).
        # Los defaults protegen a las cuentas ya existentes (quedan aprobadas
        # y con acceso al club, sin cambio de comportamiento); los registros
        # nuevos fijan explícitamente 'pending'/false en el INSERT.
        "ALTER TABLE players ADD COLUMN IF NOT EXISTS status VARCHAR NOT NULL DEFAULT 'approved'",
        "ALTER TABLE players ADD COLUMN IF NOT EXISTS club_member BOOLEAN NOT NULL DEFAULT true",

        # players: apps "adminOnly" concedidas a mano a un jugador que no es
        # admin (p.ej. dejarle probar Luniteca (nueva) sin ser del club).
        "ALTER TABLE players ADD COLUMN IF NOT EXISTS extra_apps JSON NOT NULL DEFAULT '[]'::json",

        # personal_shelf: portada elegida por este jugador para su copia — si es
        # NULL se usa la del libro (books.cover_url). Evita que elegir/subir una
        # portada distinta a la del catálogo se la cambie a todo el mundo.
        "ALTER TABLE personal_shelf ADD COLUMN IF NOT EXISTS cover_url VARCHAR",

        # personal_shelf: veces leído (relecturas) — nuevo estado "rereading"
        # (Releyendo) en el frontend, sin cambio de esquema propio (status
        # sigue siendo VARCHAR libre, como "dropped" ya antes). Filas ya
        # marcadas "Leído" se backfillan a 1 para que el contador no empiece
        # en 0 en libros leídos antes de que existiera esta columna.
        "ALTER TABLE personal_shelf ADD COLUMN IF NOT EXISTS times_read INTEGER NOT NULL DEFAULT 0",
        "UPDATE personal_shelf SET times_read = 1 WHERE status = 'read' AND times_read = 0",

        # activity: número de lectura al terminar (para "terminó X por 2ª vez"
        # en el feed de Amigos) — solo relevante en eventos 'finished'.
        "ALTER TABLE activity ADD COLUMN IF NOT EXISTS times_read INTEGER",

        # personal_shelf: origen del alta — 'search' (buscado/alta manual/carga
        # masiva) o 'copied' (copiado de la estantería de un amigo). Sin
        # backfill: no hay forma de reconstruirlo para filas ya existentes,
        # se quedan en NULL.
        "ALTER TABLE personal_shelf ADD COLUMN IF NOT EXISTS origin VARCHAR",

        # personal_shelf: en pausa (#163, ver pausa.py)
        "ALTER TABLE personal_shelf ADD COLUMN IF NOT EXISTS paused_at TIMESTAMP",
        "ALTER TABLE personal_shelf ADD COLUMN IF NOT EXISTS paused_days INTEGER NOT NULL DEFAULT 0",

        # player_epubs: las páginas del EPUB cuadradas con las del papel
        "ALTER TABLE player_epubs ADD COLUMN IF NOT EXISTS page_anchors JSON NOT NULL DEFAULT '[]'::json",
    ]
    with engine.connect() as conn:
        for stmt in stmts:
            conn.execute(text(stmt))
        conn.commit()

    # Las tablas club_reading_logs y book_covers se crean solas con create_all (modelos nuevos)


def _seed_channels():
    """Crea el canal general del club y añade todos los jugadores."""
    db = next(get_db())
    general = db.query(Channel).filter(Channel.name == "club-general").first()
    if not general:
        general = Channel(name="club-general", type="group")
        db.add(general)
        db.flush()
    players = db.query(Player).all()
    for p in players:
        exists = db.query(ChannelMember).filter_by(channel_id=general.id, player_id=p.id).first()
        if not exists:
            db.add(ChannelMember(channel_id=general.id, player_id=p.id))
    db.commit()
    db.close()


def _seed_shop_items():
    """Precarga en BD los fondos de pantalla que antes venían hardcodeados en
    el frontend — idempotente, no hace nada si ya hay fondos guardados."""
    db = next(get_db())
    if db.query(ShopItem).filter_by(type="wallpaper").count() == 0:
        defaults = [
            ("default",  "Noche púrpura",   "radial-gradient(ellipse at 30% 20%, #1a1040 0%, #0a0a14 60%)"),
            ("ocean",    "Océano profundo", "radial-gradient(ellipse at 70% 30%, #0c1a3a 0%, #060d1f 60%)"),
            ("forest",   "Bosque nocturno", "radial-gradient(ellipse at 20% 80%, #0a2010 0%, #060f08 60%)"),
            ("ember",    "Brasas",          "radial-gradient(ellipse at 80% 20%, #2a0f00 0%, #0f0500 60%)"),
            ("galaxy",   "Galaxia",         "radial-gradient(ellipse at 50% 50%, #1a0a2e 0%, #06030f 70%)"),
            ("midnight", "Medianoche",      "linear-gradient(135deg, #0d0d0d 0%, #1a1a1a 100%)"),
            ("teal",     "Abismo teal",     "radial-gradient(ellipse at 40% 60%, #041a18 0%, #020d0c 70%)"),
            ("rose",     "Rosa oscuro",     "radial-gradient(ellipse at 60% 40%, #2a0a1a 0%, #0f0308 70%)"),
        ]
        for item_id, label, bg in defaults:
            db.add(ShopItem(type="wallpaper", item_id=item_id, label=label, data={"bg": bg}, price=0))
        db.commit()
    db.close()


def _add_player_to_general(player_id: int, db):
    general = db.query(Channel).filter(Channel.name == "club-general").first()
    if general:
        exists = db.query(ChannelMember).filter_by(channel_id=general.id, player_id=player_id).first()
        if not exists:
            db.add(ChannelMember(channel_id=general.id, player_id=player_id))


def require_club_member(current: Player = Depends(get_current_player)) -> Player:
    """Dependency para endpoints de Club/sesiones/DM — quien no es miembro del
    club no debe poder acceder aunque conozca la URL (defensa en profundidad,
    además de ocultarse en el frontend)."""
    if not current.club_member:
        raise HTTPException(status_code=403, detail="Esto es solo para miembros del club de lectura")
    return current


# ── Auth ────────────────────────────────────────────────────────────────────

class LoginRequest(BaseModel):
    player_id: int
    pin: str

@app.post("/auth/login")
def login(body: LoginRequest, response: Response, db: Session = Depends(get_db)):
    player = db.query(Player).filter(Player.id == body.player_id).first()
    if not player or not verify_pin(body.pin, player.pin_hash):
        raise HTTPException(status_code=401, detail="PIN incorrecto")
    if player.status == "pending":
        raise HTTPException(status_code=403, detail="Tu cuenta está pendiente de aprobación.")
    if player.status == "rejected":
        raise HTTPException(status_code=403, detail="Tu solicitud de acceso fue rechazada.")
    token = create_token(player.id)
    response.set_cookie(
        "luni_token", token,
        httponly=True, samesite="lax", max_age=60 * 60 * 24 * 30
    )
    return {"token": token, "player": _player_out(player)}

@app.post("/auth/logout")
def logout(response: Response):
    response.delete_cookie("luni_token")
    return {"ok": True}

@app.get("/auth/me")
def me(player: Player = Depends(get_current_player)):
    return _player_out(player)

@app.post("/auth/register")
async def register(
    name: str = Form(...),
    pin: str = Form(...),
    color: str = Form("#60a5fa"),
    # Foto propia (recortada en el cliente) o URL de un preset de la galería —
    # mutuamente excluyentes, el fichero manda si por lo que sea llegan los
    # dos. Van en el mismo request porque el registro no emite token (cuenta
    # "pending" hasta que la apruebe el admin, ver más abajo) — no hay forma
    # de llamar después a POST /players/me/avatar, que exige sesión.
    avatar_url:  Optional[str]      = Form(None),
    avatar_file: Optional[UploadFile] = File(None),
    db: Session = Depends(get_db),
):
    name = name.strip()
    if not name or len(name) > 30:
        raise HTTPException(422, "Nombre inválido")
    if db.query(Player).filter(Player.name == name).first():
        raise HTTPException(400, "Ese nombre ya está en uso")
    if not pin.isdigit() or not (4 <= len(pin) <= 8):
        raise HTTPException(422, "El PIN debe tener entre 4 y 8 dígitos")

    final_avatar_url = _save_avatar_file(avatar_file) if avatar_file is not None else (avatar_url or None)

    # Cuenta pendiente de aprobación por el admin — sin acceso a nada todavía:
    # no se emite cookie/token y no se une a #club-general (eso ocurre cuando el
    # admin la apruebe, ver PATCH /admin/players). Lo único que sale de aquí es
    # el aviso al admin, unas líneas más abajo.
    player = Player(
        name=name, pin_hash=hash_pin(pin),
        color=color, avatar_url=final_avatar_url,
        customization={}, status="pending", club_member=False,
    )
    db.add(player)
    db.commit()
    db.refresh(player)

    # Avisar al admin, y SOLO a él: una cuenta pendiente no le importa a nadie
    # más, y enterarse de que existe ya sería contar algo que no toca. Sin esto,
    # una solicitud podía quedarse días esperando a que al admin le diera por
    # entrar en Administración a mirar si había algo.
    admin = db.query(Player).filter(func.lower(Player.name) == "wander").first()
    if admin:
        await manager.send_to_players([admin.id], {
            "type": "cuenta_pendiente",
            "player": _admin_player_out(player),
        })

    return {"pending": True, "message": "Cuenta creada. Un admin tiene que aprobarla antes de que puedas entrar."}


# ── Players ─────────────────────────────────────────────────────────────────

class CustomizationUpdate(BaseModel):
    customization: dict

@app.patch("/players/{player_id}/customization")
def update_customization(
    player_id: int,
    body: CustomizationUpdate,
    db: Session = Depends(get_db),
    current: Player = Depends(get_current_player),
):
    if current.id != player_id:
        raise HTTPException(status_code=403, detail="Solo puedes editar tu propio personaje")
    player = db.query(Player).filter(Player.id == player_id).first()
    if not player:
        raise HTTPException(status_code=404, detail="Jugador no encontrado")
    player.customization = body.customization
    db.commit()
    db.refresh(player)
    return _player_out(player)


@app.get("/players")
def list_players(db: Session = Depends(get_db)):
    """Público — necesario para la pantalla de login. Solo cuentas aprobadas:
    una pendiente/rechazada no debe ni aparecer como opción para entrar."""
    return [_player_out(p) for p in db.query(Player).filter(Player.status == "approved").all()]


# ── Administración (app "Admin", solo wander) ────────────────────────────────

# require_admin vive en auth.py: lo usa también audiolibros.py.

def _admin_player_out(p: Player) -> dict:
    return {
        "id":          p.id,
        "name":        p.name,
        "avatar_emoji": p.avatar_emoji,
        "avatar_url":  p.avatar_url,
        "color":       p.color,
        "status":      p.status,
        "club_member": p.club_member,
        "extra_apps":  p.extra_apps or [],
        "created_at":  p.created_at.isoformat() + "Z" if p.created_at else None,
    }

@app.get("/admin/players")
def admin_list_players(db: Session = Depends(get_db), _: Player = Depends(require_admin)):
    """Todos los jugadores (cualquier status), para las pestañas Pendientes/Jugadores del panel."""
    players = db.query(Player).order_by(Player.created_at.desc()).all()
    return [_admin_player_out(p) for p in players]

class AdminPlayerUpdate(BaseModel):
    status:      Optional[str]       = None   # approved | rejected | deactivated
    club_member: Optional[bool]      = None
    extra_apps:  Optional[list[str]] = None   # ids de app "adminOnly" concedidos a mano

@app.patch("/admin/players/{player_id}")
async def admin_update_player(
    player_id: int,
    body: AdminPlayerUpdate,
    db: Session = Depends(get_db),
    admin: Player = Depends(require_admin),
):
    player = db.query(Player).filter(Player.id == player_id).first()
    if not player:
        raise HTTPException(404, "Jugador no encontrado")
    if player.id == admin.id and body.status is not None and body.status != "approved":
        raise HTTPException(403, "No puedes desactivarte/rechazarte a ti mismo")

    was_deactivating = False
    if body.status is not None:
        if body.status not in ("approved", "rejected", "deactivated"):
            raise HTTPException(422, "Estado inválido")
        was_deactivating = body.status == "deactivated" and player.status != "deactivated"
        player.status = body.status
        # Desactivar es "pausa reversible, sin dejar rastro social" — igual
        # que quitar club_member (ver más abajo) pero sin exigir que el admin
        # lo marque aparte: se implica siempre que se desactiva. Al
        # reactivar (status vuelve a 'approved') el panel Admin ya manda
        # club_member:true en el mismo PATCH, así que no hace falta tocarlo
        # aquí en sentido contrario.
        if body.status == "deactivated":
            player.club_member = False

    if body.club_member is not None:
        player.club_member = body.club_member

    if body.extra_apps is not None:
        player.extra_apps = body.extra_apps

    # Sin acceso al club (por lo de arriba, o porque venía ya así, o porque
    # esta llamada se lo ha quitado) — se le saca también de todos los
    # canales (general + DMs). Conservaba membership real en channel_members
    # y, como el WS deja conectarse a cualquier aprobado (ver
    # websocket_endpoint), habría podido seguir viendo/mandando mensajes
    # aunque su icono desaparezca del resto de la app.
    if not player.club_member:
        db.query(ChannelMember).filter(ChannelMember.player_id == player.id).delete()

    # Si queda aprobado y con acceso al club (ya sea por esta llamada o por
    # una anterior), asegurar que esté en #club-general — igual que hacía el
    # registro automáticamente antes de exigir aprobación.
    if player.status == "approved" and player.club_member:
        _add_player_to_general(player.id, db)

    db.commit()
    db.refresh(player)
    await _notify_luni("players")

    # Si se acaba de desactivar y tenía la sesión abierta, se le avisa y se
    # le echa al instante — "no tenga acceso a la app" tiene que ser ya, no
    # "la próxima vez que recargue".
    if was_deactivating:
        await manager.send_to_players([player.id], {"type": "account_deactivated"})
        await manager.kick(player.id)

    return _admin_player_out(player)


@app.delete("/admin/players/{player_id}")
async def admin_delete_player(
    player_id: int,
    db: Session = Depends(get_db),
    admin: Player = Depends(require_admin),
):
    """Borrado total de la cuenta de otro jugador — mismo efecto que borrar
    la propia (ver DELETE /players/me), sin pedir PIN porque lo hace el
    admin. Si tenía sesión abierta se le avisa y se le echa antes de borrar."""
    if player_id == admin.id:
        raise HTTPException(403, "Usa 'Zona de peligro' en Ajustes para borrar tu propia cuenta")
    player = db.query(Player).filter(Player.id == player_id).first()
    if not player:
        raise HTTPException(404, "Jugador no encontrado")

    await manager.send_to_players([player.id], {"type": "account_deleted"})
    await manager.kick(player.id)

    db.query(ChannelMember).filter(ChannelMember.player_id == player.id).delete()
    db.query(PersonalShelf).filter(PersonalShelf.player_id == player.id).delete()
    db.query(ClubReadingLog).filter(ClubReadingLog.player_id == player.id).delete()
    db.query(Vote).filter(Vote.player_id == player.id).delete()
    db.query(ClubShelf).filter(ClubShelf.proposed_by == player.id).update({"proposed_by": None})

    db.delete(player)
    db.commit()
    epubs.borrar_todos(player_id)
    await _notify_luni("players")
    return {"ok": True}


class DeleteAccountRequest(BaseModel):
    pin: str

@app.delete("/players/me")
def delete_account(
    body: DeleteAccountRequest,
    response: Response,
    db: Session = Depends(get_db),
    current: Player = Depends(get_current_player),
):
    player = db.query(Player).filter(Player.id == current.id).first()
    if not verify_pin(body.pin, player.pin_hash):
        raise HTTPException(401, "PIN incorrecto")

    # Los mensajes quedan en BD con player_id = NULL (SET NULL)
    # Limpiar membresías, shelf, votos
    from database import ChannelMember, PersonalShelf, Vote, ClubShelf, ClubReadingLog
    db.query(ChannelMember).filter(ChannelMember.player_id == player.id).delete()
    db.query(PersonalShelf).filter(PersonalShelf.player_id == player.id).delete()
    db.query(ClubReadingLog).filter(ClubReadingLog.player_id == player.id).delete()
    db.query(Vote).filter(Vote.player_id == player.id).delete()
    db.query(ClubShelf).filter(ClubShelf.proposed_by == player.id).update({"proposed_by": None})

    suyo = player.id
    db.delete(player)
    db.commit()
    epubs.borrar_todos(suyo)

    response.delete_cookie("luni_token")
    return {"ok": True}

class ProfileUpdate(BaseModel):
    name:         Optional[str] = None
    color:        Optional[str] = None
    avatar_emoji: Optional[str] = None
    # URL de un preset de la galería (frontend/public/avatars/*.svg) — mismo
    # campo Player.avatar_url que usa la foto subida, solo cambia de dónde
    # sale el valor.
    avatar_url:   Optional[str] = None

@app.patch("/players/me/profile")
async def update_profile(
    body: ProfileUpdate,
    db: Session = Depends(get_db),
    current: Player = Depends(get_current_player),
):
    player = db.query(Player).filter(Player.id == current.id).first()
    if body.name is not None:
        new_name = body.name.strip()
        if not new_name:
            raise HTTPException(422, "El nombre no puede estar vacío")
        exists = db.query(Player).filter(
            func.lower(Player.name) == new_name.lower(), Player.id != player.id
        ).first()
        if exists:
            raise HTTPException(409, "Ya hay un jugador con ese nombre")
        player.name = new_name
    if body.color:
        player.color = body.color
    if body.avatar_emoji:
        # Elegir un icono del sistema sustituye a la foto subida, si había una.
        player.avatar_emoji = body.avatar_emoji
        player.avatar_url   = None
    elif body.avatar_url:
        player.avatar_url = body.avatar_url
    db.commit()
    db.refresh(player)
    await _notify_luni("players")
    return _player_out(player)

_AVATAR_UPLOAD_DIR = os.path.join(os.path.dirname(__file__), 'uploads', 'avatars')
os.makedirs(_AVATAR_UPLOAD_DIR, exist_ok=True)

def _save_avatar_file(file: UploadFile) -> str:
    ext = os.path.splitext(file.filename or '')[1].lower()
    if ext not in ('.jpg', '.jpeg', '.png', '.webp', '.gif'):
        ext = '.jpg'
    filename = f"{uuid.uuid4().hex}{ext}"
    with open(os.path.join(_AVATAR_UPLOAD_DIR, filename), 'wb') as f:
        shutil.copyfileobj(file.file, f)
    return f"/uploads/avatars/{filename}"

@app.post("/players/me/avatar")
async def upload_avatar(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current: Player = Depends(get_current_player),
):
    player = db.query(Player).filter(Player.id == current.id).first()
    player.avatar_url = _save_avatar_file(file)
    db.commit()
    db.refresh(player)
    await _notify_luni("players")
    return _player_out(player)

@app.delete("/players/me/avatar")
async def remove_avatar(
    db: Session = Depends(get_db),
    current: Player = Depends(get_current_player),
):
    player = db.query(Player).filter(Player.id == current.id).first()
    player.avatar_url = None
    db.commit()
    db.refresh(player)
    await _notify_luni("players")
    return _player_out(player)


# ── Pirestore ────────────────────────────────────────────────────────────────

_WALLPAPER_UPLOAD_DIR = os.path.join(os.path.dirname(__file__), 'uploads', 'wallpapers')
os.makedirs(_WALLPAPER_UPLOAD_DIR, exist_ok=True)

# Requisitos de las imágenes de fondo de pantalla que sube el admin.
_WALLPAPER_MAX_BYTES = 5 * 1024 * 1024   # 5 MB
_WALLPAPER_MIN_W      = 1280              # HD — por debajo se ve pixelado al cubrir pantallas grandes
_WALLPAPER_MIN_H      = 720
_WALLPAPER_MAX_W      = 2560              # se reescala hacia abajo si la imagen es más ancha
_WALLPAPER_EXTS = {'.jpg': 'JPEG', '.jpeg': 'JPEG', '.png': 'PNG', '.webp': 'WEBP'}

def _slugify(s: str) -> str:
    s = unicodedata.normalize('NFKD', s).encode('ascii', 'ignore').decode('ascii')
    s = re.sub(r'[^a-zA-Z0-9]+', '-', s).strip('-').lower()
    return s or uuid.uuid4().hex[:8]

def _shop_item_out(i: ShopItem) -> dict:
    return {
        "id":      i.id,
        "type":    i.type,
        "item_id": i.item_id,
        "label":   i.label,
        "data":    i.data,
        "price":   i.price,
    }

@app.get("/shop/items")
def list_shop_items(
    type: Optional[str] = None,
    db: Session = Depends(get_db),
    current: Player = Depends(get_current_player),
):
    q = db.query(ShopItem)
    if type:
        q = q.filter(ShopItem.type == type)
    return [_shop_item_out(i) for i in q.order_by(ShopItem.created_at).all()]

class ShopItemCreate(BaseModel):
    type:    str
    item_id: str
    label:   str
    data:    dict

@app.post("/shop/items")
async def create_shop_item(
    body: ShopItemCreate,
    db: Session = Depends(get_db),
    current: Player = Depends(get_current_player),
):
    """Solo el admin (wander) puede añadir contenido al catálogo de Pirestore."""
    if current.name.lower() != "wander":
        raise HTTPException(403, "Solo el admin puede gestionar la tienda")
    item_id = body.item_id.strip()
    label   = body.label.strip()
    if not item_id or not label:
        raise HTTPException(422, "Faltan campos")
    exists = db.query(ShopItem).filter_by(type=body.type, item_id=item_id).first()
    if exists:
        raise HTTPException(409, "Ya hay un item con ese identificador para ese tipo")
    item = ShopItem(type=body.type, item_id=item_id, label=label, data=body.data, price=0)
    db.add(item)
    db.commit()
    db.refresh(item)
    await _notify_luni("shop")
    return _shop_item_out(item)

@app.post("/shop/items/wallpaper-image")
async def upload_wallpaper_image(
    label: str = Form(...),
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current: Player = Depends(get_current_player),
):
    """Solo el admin (wander): sube una imagen como fondo de pantalla nuevo.
    Requisitos: JPG/PNG/WEBP, máx. 5 MB, mínimo 1280x720px — se reescala si
    es más ancha de 2560px para no acumular archivos innecesariamente pesados."""
    if current.name.lower() != "wander":
        raise HTTPException(403, "Solo el admin puede gestionar la tienda")
    label = label.strip()
    if not label:
        raise HTTPException(422, "Falta el nombre")

    ext = os.path.splitext(file.filename or '')[1].lower()
    if ext not in _WALLPAPER_EXTS:
        raise HTTPException(422, "Formato no soportado — usa JPG, PNG o WEBP")

    content = await file.read()
    if len(content) > _WALLPAPER_MAX_BYTES:
        raise HTTPException(422, "La imagen pesa demasiado (máximo 5 MB)")

    try:
        img = Image.open(BytesIO(content))
        img.load()
    except Exception:
        raise HTTPException(422, "El archivo no es una imagen válida")

    w, h = img.size
    if w < _WALLPAPER_MIN_W or h < _WALLPAPER_MIN_H:
        raise HTTPException(422, f"La imagen es demasiado pequeña (mínimo {_WALLPAPER_MIN_W}x{_WALLPAPER_MIN_H}px, esta es {w}x{h}px)")

    save_format = _WALLPAPER_EXTS[ext]
    if save_format == "JPEG":
        img = img.convert("RGB")
    if w > _WALLPAPER_MAX_W:
        new_h = round(h * _WALLPAPER_MAX_W / w)
        img = img.resize((_WALLPAPER_MAX_W, new_h), Image.LANCZOS)

    item_id = _slugify(label)
    if db.query(ShopItem).filter_by(type="wallpaper", item_id=item_id).first():
        raise HTTPException(409, "Ya hay un fondo con ese nombre")

    filename = f"{uuid.uuid4().hex}{ext}"
    save_kwargs = {"quality": 88} if save_format == "JPEG" else {}
    img.save(os.path.join(_WALLPAPER_UPLOAD_DIR, filename), format=save_format, **save_kwargs)

    item = ShopItem(
        type="wallpaper", item_id=item_id, label=label,
        data={"image_url": f"/uploads/wallpapers/{filename}"}, price=0,
    )
    db.add(item)
    db.commit()
    db.refresh(item)
    await _notify_luni("shop")
    return _shop_item_out(item)

@app.patch("/shop/items/{id}/wallpaper-image")
async def update_wallpaper_image(
    id: int,
    label: Optional[str] = Form(None),
    file: Optional[UploadFile] = File(None),
    db: Session = Depends(get_db),
    current: Player = Depends(get_current_player),
):
    """Edita un fondo ya existente sin borrarlo y recrearlo — nombre y/o
    imagen, cada uno opcional e independiente. A propósito NO toca `item_id`
    (el slug identificador) aunque cambie el nombre: cualquiera que lo tenga
    equipado ahora mismo (Player.customization.wallpaper guarda el item_id,
    no el label) tiene que seguir apuntando al mismo fondo tras editarlo."""
    if current.name.lower() != "wander":
        raise HTTPException(403, "Solo el admin puede gestionar la tienda")
    item = db.query(ShopItem).filter(ShopItem.id == id, ShopItem.type == "wallpaper").first()
    if not item:
        raise HTTPException(404, "Fondo no encontrado")

    if label is not None:
        label = label.strip()
        if not label:
            raise HTTPException(422, "El nombre no puede quedar vacío")
        item.label = label

    if file is not None:
        ext = os.path.splitext(file.filename or '')[1].lower()
        if ext not in _WALLPAPER_EXTS:
            raise HTTPException(422, "Formato no soportado — usa JPG, PNG o WEBP")
        content = await file.read()
        if len(content) > _WALLPAPER_MAX_BYTES:
            raise HTTPException(422, "La imagen pesa demasiado (máximo 5 MB)")
        try:
            img = Image.open(BytesIO(content))
            img.load()
        except Exception:
            raise HTTPException(422, "El archivo no es una imagen válida")
        w, h = img.size
        if w < _WALLPAPER_MIN_W or h < _WALLPAPER_MIN_H:
            raise HTTPException(422, f"La imagen es demasiado pequeña (mínimo {_WALLPAPER_MIN_W}x{_WALLPAPER_MIN_H}px, esta es {w}x{h}px)")

        save_format = _WALLPAPER_EXTS[ext]
        if save_format == "JPEG":
            img = img.convert("RGB")
        if w > _WALLPAPER_MAX_W:
            new_h = round(h * _WALLPAPER_MAX_W / w)
            img = img.resize((_WALLPAPER_MAX_W, new_h), Image.LANCZOS)

        old_url = (item.data or {}).get("image_url")
        filename = f"{uuid.uuid4().hex}{ext}"
        save_kwargs = {"quality": 88} if save_format == "JPEG" else {}
        img.save(os.path.join(_WALLPAPER_UPLOAD_DIR, filename), format=save_format, **save_kwargs)
        item.data = {"image_url": f"/uploads/wallpapers/{filename}"}
        # Borra el fichero viejo del disco — si no, cada edición de imagen
        # deja un huérfano acumulándose en uploads/wallpapers/ para siempre.
        # Los gradientes CSS (data.bg, los 8 de fábrica) no tienen fichero.
        if old_url and old_url.startswith("/uploads/wallpapers/"):
            old_path = os.path.join(_WALLPAPER_UPLOAD_DIR, os.path.basename(old_url))
            try: os.remove(old_path)
            except OSError: pass

    db.commit()
    db.refresh(item)
    await _notify_luni("shop")
    return _shop_item_out(item)

@app.delete("/shop/items/{id}")
async def delete_shop_item(
    id: int,
    db: Session = Depends(get_db),
    current: Player = Depends(get_current_player),
):
    """Solo el admin (wander) puede quitar contenido del catálogo de Pirestore."""
    if current.name.lower() != "wander":
        raise HTTPException(403, "Solo el admin puede gestionar la tienda")
    item = db.query(ShopItem).filter(ShopItem.id == id).first()
    if not item:
        raise HTTPException(404, "Item no encontrado")
    db.delete(item)
    db.commit()
    await _notify_luni("shop")
    return {"ok": True}

class PinChange(BaseModel):
    current_pin: str
    new_pin:     str

@app.patch("/players/me/pin")
def change_pin(
    body: PinChange,
    db: Session = Depends(get_db),
    current: Player = Depends(get_current_player),
):
    player = db.query(Player).filter(Player.id == current.id).first()
    if not verify_pin(body.current_pin, player.pin_hash):
        raise HTTPException(status_code=401, detail="PIN actual incorrecto")
    if not body.new_pin.isdigit() or not (4 <= len(body.new_pin) <= 8):
        raise HTTPException(status_code=422, detail="El nuevo PIN debe tener entre 4 y 8 dígitos")
    player.pin_hash = hash_pin(body.new_pin)
    db.commit()
    return {"ok": True}


# ── Books — Open Library proxy ───────────────────────────────────────────────

def _altura_valida(mm: Optional[int]) -> Optional[int]:
    """El alto de un libro en mm, o None si lo que llega no puede serlo. Fuera
    de rango se descarta en vez de guardarse: son milímetros, y un 24
    (centímetros, mal convertidos) o un 2400 no son un libro."""
    return mm if mm is not None and 80 <= mm <= 500 else None


class BookUpdateRequest(BaseModel):
    title:     Optional[str] = None
    author:    Optional[str] = None
    genre:     Optional[str] = None
    synopsis:  Optional[str] = None
    cover_url: Optional[str] = None
    year:      Optional[int] = None
    isbn:      Optional[str] = None
    num_pages: Optional[int] = None
    # Alto del libro en mm. 0 (no null) es la forma de dejarlo "sin definir":
    # un null aquí no se distingue de "este PATCH no toca este campo".
    height_mm: Optional[int] = None

@app.patch("/books/{book_id}")
async def update_book(
    book_id: int,
    body: BookUpdateRequest,
    db: Session = Depends(get_db),
    current: Player = Depends(get_current_player),
):
    book = db.query(Book).filter(Book.id == book_id).first()
    if not book:
        raise HTTPException(status_code=404, detail="Libro no encontrado")
    if body.title     is not None: book.title     = body.title.strip()
    if body.author    is not None: book.author    = body.author.strip()
    if body.genre     is not None: book.genre     = body.genre.strip()
    if body.synopsis  is not None: book.synopsis  = body.synopsis.strip()
    if body.cover_url is not None:
        book.cover_url = await _cache_cover_url(body.cover_url.strip() or None)
        # Elegir una portada (de la API o subiendo un archivo aparte, ver
        # POST /books/{id}/cover) deja constancia de quién la puso — antes
        # solo se guardaba en book.cover_url sin más, así que esa elección
        # nunca podía volver a aparecer en "tus portadas" más adelante. Si
        # la URL ya está en la galería (una ya subida por alguien, o esta
        # misma elegida antes), no se duplica ni se le cambia el autor.
        if book.cover_url and not db.query(BookCover).filter_by(book_id=book.id, url=book.cover_url).first():
            db.add(BookCover(book_id=book.id, uploaded_by=current.id, url=book.cover_url))
    if body.year      is not None: book.year      = body.year
    if body.isbn      is not None: book.isbn      = body.isbn.strip() or None
    if body.num_pages is not None: book.num_pages = body.num_pages
    if body.height_mm is not None:
        book.height_mm = _altura_valida(body.height_mm)
    db.commit()
    db.refresh(book)
    # El mismo Book es compartido entre estanterías personales y del club —
    # cualquiera con este libro visible (aunque no lo haya editado él) debe
    # verlo actualizado sin recargar.
    await _notify_luni("books", book_id=book.id)
    return _book_out(book)


@app.post("/books/{book_id}/cover")
async def upload_cover(
    book_id: int,
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current: Player = Depends(get_current_player),
):
    """Sube una portada nueva a la galería del libro (con atribución a quien la
    sube) — NO sustituye la portada del libro para nadie más; cada jugador
    elige de la galería la que quiere ver en su propia estantería (ver
    PersonalShelf.cover_url). El admin del club elige igual la que se ve en
    el club (ClubShelf.cover_url, PATCH /shelf/club/{id})."""
    book = db.query(Book).filter(Book.id == book_id).first()
    if not book:
        raise HTTPException(404, "Libro no encontrado")
    ext = os.path.splitext(file.filename or '')[1].lower()
    if ext not in ('.jpg', '.jpeg', '.png', '.webp', '.gif'):
        ext = '.jpg'
    filename = f"{uuid.uuid4().hex}{ext}"
    with open(os.path.join(_UPLOAD_DIR, filename), 'wb') as f:
        shutil.copyfileobj(file.file, f)
    url = f"/uploads/covers/{filename}"
    cover = BookCover(book_id=book.id, uploaded_by=current.id, url=url)
    db.add(cover)
    # Si el libro no tiene ninguna portada todavía, esta pasa a ser el valor
    # por defecto (mejor que dejarlo sin portada) — no pisa una ya elegida.
    if not book.cover_url:
        book.cover_url = url
    db.commit()
    await _notify_luni("books", book_id=book.id)
    return {"url": url}


@app.post("/books/{book_id}/backcover")
async def upload_backcover(
    book_id: int,
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current: Player = Depends(get_current_player),
):
    """La foto de la contraportada, que se ve en la vitrina del top 5 (#136). No
    entra en la galería de portadas ni toca el libro: quien la sube guarda la URL
    en su cuenta (customization.next.contraportadas)."""
    if not db.query(Book.id).filter(Book.id == book_id).first():
        raise HTTPException(404, "Libro no encontrado")
    ext = os.path.splitext(file.filename or '')[1].lower()
    if ext not in ('.jpg', '.jpeg', '.png', '.webp', '.gif'):
        ext = '.jpg'
    filename = f"{uuid.uuid4().hex}{ext}"
    with open(os.path.join(_BACKCOVER_UPLOAD_DIR, filename), 'wb') as f:
        shutil.copyfileobj(file.file, f)
    return {"url": f"/uploads/backcovers/{filename}"}


@app.get("/books/{book_id}/covers")
async def get_book_covers(
    book_id: int,
    db: Session = Depends(get_db),
    _: Player = Depends(get_current_player),
):
    """Devuelve las portadas disponibles para el libro: automáticas (Open
    Library) y subidas a mano por cualquier jugador (con atribución)."""
    book = db.query(Book).filter(Book.id == book_id).first()
    if not book:
        raise HTTPException(404, "Libro no encontrado")

    seen, covers = set(), []

    def add(url):
        if url and url not in seen:
            seen.add(url); covers.append(url)

    if book.open_lib_key:
        clean = book.open_lib_key.lstrip('/')
        async with httpx.AsyncClient() as client:
            try:
                r = await client.get(
                    f"https://openlibrary.org/{clean}/editions.json",
                    params={"limit": 30}, timeout=10,
                )
                if r.status_code == 200:
                    for entry in r.json().get("entries", []):
                        for cid in (entry.get("covers") or []):
                            if cid > 0:
                                add(f"https://covers.openlibrary.org/b/id/{cid}-M.jpg")
                            if len(covers) >= 16:
                                break
                        if len(covers) >= 16:
                            break
            except Exception:
                pass

    if book.isbn:
        add(f"https://covers.openlibrary.org/b/isbn/{book.isbn}-M.jpg")

    uploads = (
        db.query(BookCover)
        .filter(BookCover.book_id == book_id)
        .order_by(BookCover.created_at.desc())
        .all()
    )
    # Todas las subidas, siempre — antes se descartaba de esta lista
    # cualquiera cuya URL coincidiera con la portada activa del libro
    # (`seen`, pensado solo para no repetir automáticas entre sí), así que
    # si la portada activa la habías subido tú mismo, desaparecía de "tus
    # portadas"/"subidas por otros" sin dejar rastro de que existía.
    user_uploads = [
        {
            "id":              u.id,
            "url":             u.url,
            "uploaded_by":     u.uploader.name if u.uploader else None,
            "uploaded_by_id":  u.uploaded_by,
        }
        for u in uploads
    ]

    # La portada activa se añade a "covers" (automáticas) solo si no es
    # ninguna subida ya listada arriba — cubre el caso de una URL pegada a
    # mano hace tiempo, sin duplicar una subida real bajo dos apartados.
    upload_urls = {u.url for u in uploads}
    if book.cover_url and book.cover_url not in upload_urls:
        add(book.cover_url)

    # Para que el cliente pueda saber si una de "De la API" es la elegida
    # ahora mismo, sin exponerle el mecanismo de cacheo: no basta comparar
    # la URL tal cual, porque al elegir una portada externa se descarga y
    # sirve desde una ruta local con nombre determinista (hash de la URL
    # externa, ver _cover_cache_path) que nunca vuelve a coincidir con la
    # URL externa aunque sea la misma imagen. Solo hashea (no comprueba si
    # ya está cacheada de verdad) — es la misma cuenta que hará
    # _cache_cover_url si se llega a elegir. Campo nuevo y aparte — el
    # array `covers` en sí no cambia de forma (sigue siendo texto plano),
    # así que no afecta a quien ya lo lea así (LunitecaV2.jsx).
    cover_cache_map = {url: _cover_cache_path(url)[1] for url in covers}

    # `default_url`: la portada del libro compartido, la que ve quien no ha
    # elegido una propia. El cliente no la tiene: en la estantería le llega
    # ya sustituida por la propia (ver _shelf_entry_out), y al quitar la
    # propia en el editor hace falta saber cuál vuelve a verse.
    return {"covers": covers, "user_uploads": user_uploads, "cover_cache_map": cover_cache_map, "default_url": book.cover_url}


def _borrar_archivo_local_si_huerfano(db: Session, url: Optional[str]) -> None:
    """Borra del disco el archivo de `url` (una ruta local /uploads/...) solo
    si ya no lo usa nadie: ni el libro compartido (cover_url/spine_url) ni la
    copia personal de ningún jugador (PersonalShelf.cover_url/spine_url) ni
    el club (ClubShelf.cover_url/spine_url). Si
    alguien lo sigue teniendo puesto, se deja — borrarlo le rompería la
    portada o el lomo sin avisar. Se llama al borrar una fila de la galería
    (BookCover/BookSpine); la fila desaparece siempre, el archivo solo si
    queda huérfano."""
    if not url or not url.startswith('/uploads/'):
        return
    en_uso = (
        db.query(Book).filter(or_(Book.cover_url == url, Book.spine_url == url)).first()
        or db.query(PersonalShelf).filter(or_(PersonalShelf.cover_url == url, PersonalShelf.spine_url == url)).first()
        or db.query(ClubShelf).filter(or_(ClubShelf.cover_url == url, ClubShelf.spine_url == url)).first()
    )
    if en_uso:
        return
    ruta = os.path.join(os.path.dirname(__file__), url.lstrip('/'))
    if os.path.isfile(ruta):
        os.remove(ruta)


@app.delete("/books/{book_id}/covers/{cover_id}")
async def delete_book_cover(
    book_id: int,
    cover_id: int,
    db: Session = Depends(get_db),
    current: Player = Depends(get_current_player),
):
    """Borra una portada de la galería del libro — solo quien la subió puede
    quitarla, para que nadie borre por error la que ha puesto otro."""
    cover = db.query(BookCover).filter_by(id=cover_id, book_id=book_id).first()
    if not cover:
        raise HTTPException(404, "Portada no encontrada")
    if cover.uploaded_by != current.id:
        raise HTTPException(403, "Solo quien la subió puede borrarla")
    url = cover.url
    db.delete(cover)
    db.commit()
    _borrar_archivo_local_si_huerfano(db, url)
    await _notify_luni("books", book_id=book_id)
    return {"ok": True}


@app.post("/books/{book_id}/spine")
async def upload_spine(
    book_id: int,
    file: UploadFile = File(...),
    generado: bool = False,
    db: Session = Depends(get_db),
    current: Player = Depends(get_current_player),
):
    """Sube un lomo nuevo. Uno GENERADO (`generado=true`, el que manda
    generarLomo.js solo, sin que nadie lo pida) se pone directo como el lomo
    del libro — nunca entra en la galería de fotos con atribución, porque no
    lo ha subido nadie de verdad: cada edición del libro genera uno nuevo, y
    si se guardaran todos la galería se llenaría de copias casi idénticas que
    nadie querría elegir. El anterior se borra del disco al reemplazarlo, o
    se acumularían para siempre.
    Una foto subida a mano por un jugador SÍ va a la galería (con
    atribución) y nunca pisa el lomo compartido, aunque el libro no tuviera
    ninguno todavía — quien la quiera de verdad la pone en su propia copia
    (PATCH /shelf/personal/{id} con spine_url), igual que ya funciona con
    las portadas."""
    book = db.query(Book).filter(Book.id == book_id).first()
    if not book:
        raise HTTPException(404, "Libro no encontrado")
    ext = os.path.splitext(file.filename or '')[1].lower()
    if ext not in ('.jpg', '.jpeg', '.png', '.webp', '.gif'):
        ext = '.jpg'
    filename = f"{uuid.uuid4().hex}{ext}"
    with open(os.path.join(_SPINE_UPLOAD_DIR, filename), 'wb') as f:
        shutil.copyfileobj(file.file, f)
    url = f"/uploads/spines/{filename}"
    if generado and book.spine_custom:
        # El hueco ya lo ocupa una foto de verdad: este generado no pinta
        # nada (no debería llegar a pasar, generarLomo.js no se llama en
        # este caso — ver regenerarLomoSiToca en Luniteca.jsx), y desde luego
        # no es una foto de nadie que deba quedar en la galería.
        os.remove(os.path.join(_SPINE_UPLOAD_DIR, filename))
    elif generado:
        anterior = book.spine_url
        book.spine_url = url
        book.spine_custom = False
        if anterior and anterior.startswith('/uploads/spines/'):
            ruta_anterior = os.path.join(os.path.dirname(__file__), anterior.lstrip('/'))
            if os.path.isfile(ruta_anterior):
                os.remove(ruta_anterior)
    else:
        db.add(BookSpine(book_id=book.id, uploaded_by=current.id, url=url))
    db.commit()
    await _notify_luni("books", book_id=book.id)
    return {"url": url}


@app.get("/books/{book_id}/spines")
async def get_book_spines(
    book_id: int,
    db: Session = Depends(get_db),
    _: Player = Depends(get_current_player),
):
    """Los lomos subidos a mano para este libro, con atribución — sin fuente
    automática que consultar (a diferencia de las portadas, un lomo nunca
    viene de una API externa). Incluye el lomo del libro tal cual está hoy
    (generado o no), para poder ofrecer "volver a este" a quien haya puesto
    el suyo propio."""
    book = db.query(Book).filter(Book.id == book_id).first()
    if not book:
        raise HTTPException(404, "Libro no encontrado")
    uploads = (
        db.query(BookSpine)
        .filter(BookSpine.book_id == book_id)
        .order_by(BookSpine.created_at.desc())
        .all()
    )
    return {
        "default_url": book.spine_url,
        "default_generado": bool(book.spine_url) and not book.spine_custom,
        "user_uploads": [
            {"id": u.id, "url": u.url, "uploaded_by": u.uploader.name if u.uploader else None, "uploaded_by_id": u.uploaded_by}
            for u in uploads
        ],
    }


@app.delete("/books/{book_id}/spines/{spine_id}")
async def delete_book_spine(
    book_id: int,
    spine_id: int,
    db: Session = Depends(get_db),
    current: Player = Depends(get_current_player),
):
    """Mismo mecanismo que delete_book_cover (arriba), para el lomo."""
    spine = db.query(BookSpine).filter_by(id=spine_id, book_id=book_id).first()
    if not spine:
        raise HTTPException(404, "Lomo no encontrado")
    if spine.uploaded_by != current.id:
        raise HTTPException(403, "Solo quien lo subió puede borrarlo")
    url = spine.url
    db.delete(spine)
    db.commit()
    _borrar_archivo_local_si_huerfano(db, url)
    await _notify_luni("books", book_id=book_id)
    return {"ok": True}


def _accept_search_result(results: list[dict], candidate: dict) -> None:
    """Añade `candidate` a `results`, fusionándolo con uno ya aceptado si es
    el mismo libro (misma _core_title_key, o muy parecida) — antes se
    comparaba el título exacto en minúsculas, así que una edición ilustrada,
    una tapa dura o un título bilingüe salían como resultados aparte del
    mismo libro en vez de uno solo (issue reportada: "salen 3 versiones de
    cada libro"). Uno ya en tu estantería/la de alguien (`already_added`)
    siempre gana sobre uno solo-de-la-API (lleva info que el otro no tiene:
    book_id, quién lo tiene ya); entre dos igual de "locales" o dos igual de
    "de la API", gana el más completo (con portada/ISBN antes que sin
    ellos) — mismo criterio que _dedupe_candidates."""
    key = _core_title_key(candidate.get("title"))
    if not key:
        results.append(candidate)
        return
    for i, existing in enumerate(results):
        existing_key = _core_title_key(existing.get("title"))
        if existing_key == key or difflib.SequenceMatcher(None, existing_key, key).ratio() >= 0.87:
            if candidate["already_added"] and not existing["already_added"]:
                results[i] = candidate
            elif candidate["already_added"] == existing["already_added"] and (
                (not existing.get("cover_url") and candidate.get("cover_url"))
                or (not existing.get("isbn") and candidate.get("isbn"))
            ):
                results[i] = candidate
            return
    results.append(candidate)


def _merge_google_result(results: list[dict], candidate: dict) -> None:
    """Suma un resultado de Google Books. Si el libro ya está (del catálogo o
    de Open Library) no lo sustituye, solo le rellena lo que le falte: así no
    se pierde su open_lib_key. Más estricto que _accept_search_result: dos
    autores distintos son dos libros, y "Tomo 1" no es "Tomo 2"."""
    key = _core_title_key(candidate["title"])
    for existing in results:
        if not _same_related_book(_core_title_key(existing.get("title")), key):
            continue
        a, b = existing.get("author"), candidate.get("author")
        if a and b and not _authors_overlap(a, b):
            continue
        if not existing["already_added"]:
            for campo, valor in candidate.items():
                if valor and not existing.get(campo):
                    existing[campo] = valor
        return
    results.append({"book_id": None, "open_lib_key": None, **candidate, "already_added": False})


def _sort_search_results(results: list[dict], q: str) -> list[dict]:
    """Primero lo que ya hay en Puchi; después lo que se titula justo así, lo
    que contiene lo buscado y el resto. A igualdad, antes con portada y antes
    en español. Lo que empata conserva el orden de su fuente.

    Open Library rellena igual que Google ("dune" daba "Go Ask Alice"), así
    que si algo lleva todas las palabras buscadas, lo que no las lleva sobra.
    Si nada las lleva se deja: puede ser el libro con su título original."""
    clave = _core_title_key(q)
    de_lleno = [r for r in results if r["already_added"] or _has_all_words(q, r.get("title"), r.get("author"))]
    if de_lleno:
        results = de_lleno
    def orden(r):
        titulo = _core_title_key(r.get("title"))
        nivel = 0 if titulo == clave else 1 if clave in titulo or _has_all_words(q, r.get("author")) else 2
        return (not r["already_added"], nivel, not r.get("cover_url"), not _title_fits_lang(r.get("title"), "es"))
    return sorted(results, key=orden)


@app.get("/books/search")
async def search_books(q: str, db: Session = Depends(get_db), current: Player = Depends(get_current_player)):
    if len(q.strip()) < 3:
        raise HTTPException(status_code=400, detail="Escribe al menos 3 caracteres para buscar")

    results = []

    # Libros que ya añadió cualquier jugador (a su estantería o al club) van
    # primero — ya tienen portada/metadatos listos y quizás alguien ya subió
    # una portada a mano para ellos. Se deduplican entre sí y con los
    # resultados de Open Library por _core_title_key (ver _accept_search_result),
    # no por título exacto — así una edición ilustrada o bilingüe de un libro
    # que ya tienes no sale como si fuera otro libro distinto.
    # Cada palabra de la búsqueda debe aparecer en el título o el autor (no
    # la frase completa — igual que la búsqueda libre de Open Library, que
    # también encuentra coincidencias repartidas entre título y autor).
    words = [w for w in q.strip().split() if len(w) >= 2]
    local_books = []
    if words:
        conditions = [or_(Book.title.ilike(f"%{w}%"), Book.author.ilike(f"%{w}%")) for w in words]
        # 30, no 15 — issue reportada: con un autor muy prolífico y muy
        # presente en tu propia estantería (p.ej. Sanderson, con más de 15
        # libros tuyos), el límite anterior dejaba fuera los últimos
        # alfabéticamente, y esos no llegaban a cruzarse con su duplicado en
        # inglés de Open Library (ver el cruce por obra un poco más abajo) —
        # simplemente porque ya no estaban en esta lista para cruzar.
        local_books = (
            db.query(Book)
            .filter(and_(*conditions))
            .order_by(Book.title)
            .limit(30)
            .all()
        )

    # Quién tiene ya cada uno de estos libros en su estantería personal —
    # para poder avisar "ya lo tienes" o "añadido por <nombre>" en la búsqueda.
    added_by_book = {}
    if local_books:
        rows = (
            db.query(PersonalShelf.book_id, Player.id, Player.name)
            .join(Player, Player.id == PersonalShelf.player_id)
            .filter(PersonalShelf.book_id.in_([b.id for b in local_books]))
            .all()
        )
        for book_id, player_id, name in rows:
            added_by_book.setdefault(book_id, []).append({"id": player_id, "name": name})

    for b in local_books:
        if not (b.title or "").strip():
            continue
        adders = added_by_book.get(b.id, [])
        _accept_search_result(results, {
            "book_id":       b.id,
            "open_lib_key":  b.open_lib_key,
            "title":         _clean_display_title(b.title),
            "author":        b.author,
            "isbn":          b.isbn,
            "cover_url":     b.cover_url,
            "num_pages":     b.num_pages,
            "year":          b.year,
            "genre":         b.genre,
            "synopsis":      b.synopsis,
            "already_added": True,
            "added_by":      [a["name"] for a in adders],
            "added_by_me":   any(a["id"] == current.id for a in adders),
        })

    async with httpx.AsyncClient() as client:
        # La "obra" (work) de Open Library de cada libro que ya tienes en el
        # catálogo local — issue reportada: buscar "Brandon Sanderson" sacaba
        # "El camino de los reyes" (el tuyo, en español) Y TAMBIÉN "The Way
        # of Kings" (misma obra exacta, key /works/OL15358691W, catalogada
        # en Open Library bajo su título en inglés aunque incluya ediciones
        # en español) como si fueran dos libros distintos. _core_title_key
        # nunca los reconoce como el mismo (no comparten ni una palabra), así
        # que aquí se cruza por la obra de Open Library en vez de por texto:
        # se resuelve en paralelo con la propia búsqueda, así no añade
        # latencia extra salvo que la búsqueda ya fuera la parte lenta.
        search_task = client.get(
            "https://openlibrary.org/search.json",
            params={
                "q": q, "limit": 10,
                "fields": "key,title,author_name,isbn,cover_i,number_of_pages_median,first_publish_year,subject",
            },
            timeout=10,
        )
        # Como mucho 10 a la vez y 3s de margen TOTAL para todas juntas —
        # issue reportada: sin este límite, con un autor muy prolífico (25+
        # libros locales) esto tardó 14s de verdad (varias resoluciones
        # topando cada una con su propio timeout interno de 10s a la vez).
        # _open_library_work_key_for_isbn ya nunca lanza (atrapa sus propios
        # fallos y devuelve None), así que lo único que hacía falta era un
        # techo de tiempo total: si se agota, esos libros concretos
        # simplemente no se cruzan esta vez (su duplicado en inglés, si lo
        # hay, se cuela) — pero la búsqueda en sí nunca se resiente.
        to_resolve = [b for b in local_books if b.isbn and not b.open_lib_key][:10]
        async def resolve_work_keys():
            if not to_resolve:
                return []
            try:
                return await asyncio.wait_for(
                    asyncio.gather(*(_open_library_work_key_for_isbn(client, b.isbn) for b in to_resolve)),
                    timeout=3,
                )
            except (asyncio.TimeoutError, Exception):
                return []
        # Si Open Library no responde (caído, o nos ha bloqueado por exceso
        # de peticiones — nos ha pasado en esta misma sesión), antes se
        # perdía la búsqueda ENTERA con un 502, incluidos los resultados
        # locales que ya se tenían listos sin depender de esa llamada.
        # Ahora, sin la fuente externa, la búsqueda sigue devolviendo al
        # menos tu propio catálogo — mejor eso que nada.
        try:
            # Google Books va a la vez (#142): Open Library no tiene muchas
            # novedades en español. Cada fuente falla por su cuenta.
            r, resolved_work_keys, de_google = await asyncio.gather(
                search_task, resolve_work_keys(), _google_books_search(client, q), return_exceptions=True)
        except Exception:
            r, resolved_work_keys, de_google = None, [], []
    if isinstance(r, BaseException):
        r = None
    docs = r.json().get("docs", []) if (r is not None and r.status_code == 200) else []
    local_work_keys = {b.open_lib_key for b in local_books if b.open_lib_key} | {k for k in resolved_work_keys if k}
    for d in docs:
        title = d.get("title") or ""
        if not title.strip() or d.get("key") in local_work_keys:
            continue
        if _otro_romance(title) and _core_title_key(title) != _core_title_key(q):
            continue
        _accept_search_result(results, {
            "book_id":      None,
            "open_lib_key": d.get("key"),
            "title":        _clean_display_title(title),
            "author":       (d.get("author_name") or [""])[0],
            "isbn":         (d.get("isbn") or [None])[0],
            "cover_url":    f"https://covers.openlibrary.org/b/id/{d['cover_i']}-M.jpg"
                            if d.get("cover_i") else None,
            "num_pages":    d.get("number_of_pages_median"),
            "year":         d.get("first_publish_year"),
            "genre":        _pick_genre(d.get("subject") or []),
            "already_added": False,
        })
    for libro in de_google:
        _merge_google_result(results, libro)
    return _sort_search_results(results, q)

@app.get("/books/isbn/{isbn}")
async def book_by_isbn(isbn: str, _: Player = Depends(get_current_player)):
    """Usado tanto por el buscador manual (pegar/escribir un ISBN) como por el
    escáner de código de barras — un mismo lookup exacto para los dos. Hace
    falta una segunda llamada a Open Library (jscmd=data no trae la clave de
    "work") para conseguir el open_lib_key con el que el resto de la app
    detecta duplicados entre jugadores; si esa llamada falla no se rompe el
    escaneo entero, simplemente ese libro no se deduplica hasta que alguien
    lo vuelva a tocar (mismo patrón no-crítico que ya tenía el resto de
    metadatos opcionales de Open Library)."""
    async with httpx.AsyncClient() as client:
        async def de_open_library():
            try:
                r = await client.get(
                    f"https://openlibrary.org/api/books?bibkeys=ISBN:{isbn}&format=json&jscmd=data",
                    timeout=10,
                )
                return r.json().get(f"ISBN:{isbn}", {})
            except Exception:
                return {}
        # Los dos a la vez (#142): muchos libros españoles recientes solo están
        # en Google Books, y el escáner decía que no existían.
        data, google = await asyncio.gather(de_open_library(), _google_books_lookup(client, "", isbn=isbn))
        google = google or {}
        if not data and not google.get("title"):
            raise HTTPException(status_code=404, detail="ISBN no encontrado")

        open_lib_key = None
        try:
            edition = await client.get(f"https://openlibrary.org/isbn/{isbn}.json", timeout=10, follow_redirects=True)
            if edition.status_code == 200:
                works = edition.json().get("works") or []
                if works:
                    open_lib_key = works[0].get("key")
        except Exception:
            pass

    cover = data.get("cover", {})
    subjects = [s.get("name") for s in (data.get("subjects") or []) if s.get("name")]
    # publish_date viene en formatos sueltos ("August 31st 2010", "2010",
    # "Aug 2010"...) — nunca garantizado como año a secas, así que se busca
    # el primer grupo de 4 dígitos en vez de asumir que empieza por ahí
    # (asumirlo se comía las primeras 4 letras de meses como "August").
    year_match = re.search(r"\d{4}", data.get("publish_date") or "")
    return {
        "title":        data.get("title") or google.get("title"),
        "author":       (data.get("authors") or [{}])[0].get("name") or google.get("author"),
        "cover_url":    cover.get("medium") or cover.get("small") or google.get("cover_url"),
        "isbn":         isbn,
        "open_lib_key": open_lib_key,
        "num_pages":    data.get("number_of_pages") or google.get("num_pages"),
        "year":         (int(year_match.group()) if year_match else None) or google.get("year"),
        "genre":        _pick_genre(subjects) or google.get("genre"),
        "synopsis":     google.get("synopsis"),
    }

@app.get("/books/synopsis/{open_lib_key:path}")
async def book_synopsis(open_lib_key: str, _: Player = Depends(get_current_player)):
    """Obtiene la sinopsis de Open Library. Clave tiene formato /works/OL123W"""
    # Si ya está en BD, devolvemos la guardada
    # (el frontend usa esto solo cuando el campo synopsis está vacío)
    clean = open_lib_key.lstrip('/')
    url = f"https://openlibrary.org/{clean}.json"
    async with httpx.AsyncClient() as client:
        r = await client.get(url, timeout=10)
    if r.status_code != 200:
        raise HTTPException(502, "Open Library no disponible")
    data = r.json()
    desc = data.get("description")
    if isinstance(desc, dict):
        desc = desc.get("value")
    return {"synopsis": desc or None}


@app.get("/books/enrich")
async def enrich_book(
    title: Optional[str] = None,
    author: Optional[str] = None,
    isbn: Optional[str] = None,
    _: Player = Depends(get_current_player),
):
    """Autocompleta los metadatos de un libro (autor, sinopsis, portada,
    páginas, año, género, ISBN) combinando Google Books y Open Library, con
    preferencia por resultados en español. Usado por el enriquecido
    automático de la carga masiva por Excel y por el botón de refrescar
    datos de un libro ya guardado — quien llame decide qué hacer con cada
    campo (rellenar huecos o sustituir el valor actual)."""
    if not title and not isbn:
        raise HTTPException(status_code=400, detail="Falta título o ISBN")
    return await _fetch_book_metadata(title=title, author=author, isbn=isbn)


def _authors_overlap(a: Optional[str], b: Optional[str]) -> bool:
    """¿Comparten autor? Basta una palabra significativa en común (apellido)
    — "Brandon Sanderson" / "Sanderson, Brandon" / "Brandon Sanderson, Janci
    Patterson" son el mismo a estos efectos."""
    wa = {w for w in _normalize_title(a).split() if len(w) > 2}
    wb = {w for w in _normalize_title(b).split() if len(w) > 2}
    return bool(wa & wb)


def _related_display_title(title: Optional[str], author: Optional[str]) -> str:
    """_clean_display_title y, además, lo que solo pasa en las sugerencias:
    el autor pegado detrás de un guion ("Sin Blanca en París y Londres -
    ORWELL") y los títulos enteros en mayúsculas de algunas fichas de Google
    Books, que se pasan a mayúscula inicial."""
    t = _clean_display_title(title)
    parts = re.split(r"\s+[-–—]\s+", t)
    if len(parts) > 1 and author and _authors_overlap(parts[-1], author):
        t = " - ".join(parts[:-1]).strip()
    letters = [c for c in t if c.isalpha()]
    if len(letters) > 3 and all(c.isupper() for c in letters):
        t = t[:1].upper() + t[1:].lower()
    return t


def _related_candidate_out(candidate: dict, current_book_id: int, my_shelf: dict, current_work_key: Optional[str],
                           my_shelf_by_key: dict, local_by_key: dict, local_by_title: dict, position=None) -> dict:
    """Cruza un candidato (de Google Books o de un grupo de saga de Open
    Library/Wikidata) con el catálogo local y con la estantería del jugador
    actual — mismo formato para ambas fuentes, así el frontend no distingue
    de dónde vino cada sugerencia.

    `local_by_key`/`local_by_title` vienen ya consultados en bloque por
    _finish_related_books (issue #7, revisión: antes eran 1-2 consultas por
    candidato, 50-70 por ficha). Por título solo se acepta un libro local
    si el autor coincide (issue #7, revisión: dos libros con el mismo título
    y distinto autor se mezclaban, y añadir desde aquí podía guardar el
    libro equivocado); sin autor en alguno de los dos lados, solo si el
    título es inequívoco (un único libro local con ese título).

    `current_work_key` (la obra de OL a la que pertenece el libro cuya ficha
    se está viendo) permite reconocer ese libro dentro de su propia saga
    aunque el título guardado sea una traducción distinta del título original
    con el que Open Library etiqueta la obra.

    `my_shelf_by_key` hace lo mismo para "ya está en tu estantería": un
    candidato con anotación de saga en el título ("Juramentada (El Archivo
    de las Tormentas 3)") no coincide por título EXACTO con tu "Juramentada"
    ya guardada — se prueba una comparación difusa como último recurso, solo
    contra tu propia estantería."""
    local = None
    if candidate.get("open_lib_key"):
        local = local_by_key.get(candidate["open_lib_key"])
    if not local and candidate.get("title"):
        same_title = local_by_title.get(candidate["title"].strip().lower(), [])
        cand_author = candidate.get("author")
        with_author = [b for b in same_title if cand_author and b.author and _authors_overlap(b.author, cand_author)]
        if with_author:
            local = with_author[0]
        elif len(same_title) == 1 and not (cand_author and same_title[0].author):
            local = same_title[0]
    entry = my_shelf.get(local.id) if local else None
    if not entry and candidate.get("title"):
        cand_key = _core_title_key(candidate["title"])
        if cand_key:
            match = my_shelf_by_key.get(cand_key)
            if not match:
                for key, pair in my_shelf_by_key.items():
                    if difflib.SequenceMatcher(None, cand_key, key).ratio() >= 0.87:
                        match = pair
                        break
            if match:
                local, entry = match
    is_current = bool(local and local.id == current_book_id) or (
        current_work_key is not None and candidate.get("open_lib_key") == current_work_key
    ) or bool(candidate.get("is_current"))  # marcado directo (ver _wikidata_series_group)
    # Lo que ya tienes se enseña como lo tienes tú: tu título y tu portada,
    # no los de la edición que haya devuelto la fuente ("EL HEROE DE LAS
    # ERAS" en mayúsculas cuando en tu estantería es "El héroe de las eras").
    if entry:
        title = local.title
        cover = entry.cover_url or local.cover_url or candidate.get("cover_url")
        # Y con tus datos: los de la fuente pueden ser de otra edición.
        candidate = {**candidate, **{k: getattr(local, k) for k in ("author", "year", "genre", "num_pages", "synopsis", "isbn") if getattr(local, k)}}
    else:
        title = _related_display_title(candidate.get("title"), candidate.get("author"))
        cover = candidate.get("cover_url")
    return {
        # Título limpio para enseñar (sin "[Edición ilustrada]"/saga entre
        # paréntesis/bilingüe) — el book_id/open_lib_key de abajo siguen
        # intactos, así que añadir desde aquí sigue creando el libro correcto.
        "title":        title,
        "author":       candidate.get("author"),
        "cover_url":    cover,
        "isbn":         candidate.get("isbn"),
        "year":         candidate.get("year"),
        "genre":        candidate.get("genre"),
        "num_pages":    candidate.get("num_pages"),
        "synopsis":     candidate.get("synopsis"),
        "open_lib_key": candidate.get("open_lib_key"),
        "book_id":      local.id if local else None,
        "is_current":   is_current,
        "in_shelf":     entry is not None,
        "shelf_status": entry.status if entry else None,
        "shelf_paused": bool(entry and entry.paused_at),
        # Número de tomo dentro de la saga (None en "Más del autor" y en los
        # tomos que la fuente no numera).
        "position":     int(position) if isinstance(position, float) and position.is_integer() else position,
    }


# Cuánto vale lo guardado en RelatedCache antes de volver a preguntar fuera.
# Una saga o una bibliografía no cambian de un día para otro, y cada consulta
# gasta cuota compartida de APIs (Open Library ya nos bloqueó una vez de
# tanto repetirla). Pasado el plazo se sigue enseñando lo guardado y se
# refresca por detrás: nadie espera por ello. Un resultado sin saga caduca
# antes, por si fue un fallo pasajero de las fuentes y no que de verdad no la
# tenga (ver related_books).
RELATED_FRESH_SECONDS = 7 * 24 * 3600
RELATED_EMPTY_FRESH_SECONDS = 24 * 3600

# Cálculos en marcha por libro: dos fichas del mismo libro abiertas a la vez
# (o una que se cierra y se vuelve a abrir mientras carga) comparten el mismo
# cálculo en vez de lanzar la cadena externa dos veces.
_related_inflight: dict[int, asyncio.Task] = {}


def _related_signature(book: Book) -> tuple[str, str]:
    lang = _detect_language(book.title, book.synopsis)
    return f"{book.title}|{book.author or ''}|{lang}", lang


def _clean_google_cover(url: Optional[str]) -> Optional[str]:
    # Google Books dibuja una esquina doblada sobre la miniatura con edge=curl.
    return url.replace("&edge=curl", "") if url else url


async def _compute_related_raw(book_id: int) -> Optional[dict]:
    """La cadena externa completa (Open Library + Wikidata + Google Books)
    para un libro, guardada en RelatedCache al terminar. Corre como tarea
    propia y con su propia sesión de BBDD, desacoplada de la petición que la
    pidió: si el jugador cierra la ficha a mitad (la petición se cancela), el
    cálculo termina igual y queda guardado para la próxima vez, en vez de
    tirar el trabajo y dejar tareas colgando (issue #7, revisión)."""
    db = SessionLocal()
    try:
        book = db.query(Book).filter(Book.id == book_id).first()
        if not book:
            return None
        signature, lang = _related_signature(book)

        # Todas las llamadas externas que no dependen unas de otras van en
        # paralelo (asyncio.gather) en vez de encadenadas. Google Books ("más
        # del mismo autor") no depende de la resolución de ISBN/work/sagas de
        # Open Library, así que arranca desde el principio junto con esa
        # cadena, no después.
        async with httpx.AsyncClient() as client:
            google_same_author_task = (
                asyncio.create_task(_google_books_by_author(client, book.author, exclude_title=book.title, lang=lang))
                if book.author else None
            )
            try:
                lookup_isbn = await _open_library_isbn_for_book(client, book.isbn, book.open_lib_key)

                # Wikidata siempre se consulta también, no solo cuando Open
                # Library se queda sin nada: Open Library puede devolver una
                # saga incompleta (Stormlight Archive: solo 2 de 5 tomos) y,
                # al "haber encontrado algo", Wikidata nunca llegaba a
                # probarse. Se usa el grupo más completo para ESTE libro.
                # Va a la vez que Open Library, no detrás: no depende de él, y
                # la consulta de la obra de Open Library llegó a tardar 7 s.
                async def _nada(valor):
                    return valor
                current_work_key, series_groups_raw, wikidata_group = await asyncio.gather(
                    _open_library_work_key_for_isbn(client, lookup_isbn) if lookup_isbn else _nada(None),
                    _open_library_series_groups(client, lookup_isbn, lang) if lookup_isbn else _nada([]),
                    _wikidata_series_group(client, db, book.title, book.author, lang),
                )
                if not wikidata_group:
                    # El título traducido puede no tener alias en Wikidata
                    # (frecuente en libros menos mainstream) — se prueba con
                    # el título ORIGINAL, resuelto vía la obra de Open Library
                    # y guardado en el propio libro la primera vez.
                    if not book.original_title:
                        resolved = await _open_library_work_title(client, current_work_key)
                        if resolved and _core_title_key(resolved) != _core_title_key(book.title):
                            book.original_title = resolved
                            db.commit()
                    if book.original_title:
                        wikidata_group = await _wikidata_series_group(client, db, book.original_title, book.author, lang)
                if wikidata_group:
                    best_ol_size = max((len(g["books"]) for g in series_groups_raw), default=0)
                    if len(wikidata_group["books"]) > best_ol_size:
                        series_groups_raw = [wikidata_group]

                # Google Books primero: da títulos traducidos con portada y
                # año, y ya exige coincidencia exacta de nombre. Open Library
                # por id de autor (sin riesgo de homónimo) queda de respaldo:
                # su bibliografía mezcla ediciones de varios idiomas, así que
                # solo compensa cuando es la única fuente.
                same_author_raw = await google_same_author_task if google_same_author_task else []
                if not same_author_raw and current_work_key:
                    author_key = await _open_library_author_key_for_work(client, current_work_key)
                    if author_key:
                        same_author_raw = await _open_library_works_by_author(client, author_key, book.author, exclude_title=book.title, lang=lang)
            finally:
                if google_same_author_task and not google_same_author_task.done():
                    google_same_author_task.cancel()

        # Los grupos de Open Library vienen ordenados por año original, sin
        # número de tomo explícito: su posición en la lista hace de número.
        for g in series_groups_raw:
            if not any(b.get("position") is not None for b in g["books"]):
                for i, b in enumerate(g["books"]):
                    b["position"] = i + 1

        # Portadas servidas desde el propio backend ANTES de guardar: así lo
        # guardado ya apunta a local y ninguna visita depende de la latencia
        # de books.google.com/covers.openlibrary.org. _cache_cover_url
        # deduplica por hash en disco; en paralelo, cuesta lo que la más lenta.
        all_candidates = [b for g in series_groups_raw for b in g["books"]] + list(same_author_raw)
        for c in all_candidates:
            c["cover_url"] = _clean_google_cover(c.get("cover_url"))
        cover_urls = list({c["cover_url"] for c in all_candidates if c.get("cover_url")})
        if cover_urls:
            cached = await asyncio.gather(*(_cache_cover_url(u) for u in cover_urls))
            cache_map = dict(zip(cover_urls, cached))
            for c in all_candidates:
                if c.get("cover_url") in cache_map:
                    c["cover_url"] = cache_map[c["cover_url"]]

        row = db.query(RelatedCache).filter(RelatedCache.book_id == book_id).first()
        # Una saga no desaparece de un día para otro: si ahora no sale ninguna
        # pero lo guardado para este mismo libro (misma firma: título, autor e
        # idioma) sí tenía, es que ha fallado una fuente (Wikidata corta si
        # recibe muchas seguidas), no que el libro haya dejado de pertenecer a
        # su saga. Se conserva la guardada en vez de pisarla con nada (#54).
        if not series_groups_raw and row and row.signature == signature and (row.payload or {}).get("series"):
            series_groups_raw = row.payload["series"]

        raw = {"series": series_groups_raw, "same_author": same_author_raw, "current_work_key": current_work_key}
        now = datetime.now(timezone.utc).replace(tzinfo=None)
        if row:
            row.signature, row.payload, row.fetched_at = signature, raw, now
        else:
            db.add(RelatedCache(book_id=book_id, signature=signature, payload=raw, fetched_at=now))
        db.commit()
        return raw
    finally:
        db.close()


def _related_task(book_id: int) -> asyncio.Task:
    task = _related_inflight.get(book_id)
    if task is None or task.done():
        task = asyncio.create_task(_compute_related_raw(book_id))
        _related_inflight[book_id] = task
        task.add_done_callback(lambda t: _related_inflight.pop(book_id, None) if _related_inflight.get(book_id) is t else None)
    return task


def _finish_related_books(db: Session, book: Book, raw: dict, player_id: int) -> dict:
    """Segunda mitad de related_books: cruza los candidatos en bruto (iguales
    para cualquier jugador, ver RelatedCache) con lo que ESTE jugador ya
    tiene en su estantería, que se calcula siempre al momento. Todas las
    consultas van en bloque: tres a la BBDD por ficha, no una por candidato."""
    my_shelf = {e.book_id: e for e in db.query(PersonalShelf).filter_by(player_id=player_id).all()}
    # Para reconocer "Juramentada (El Archivo de las Tormentas 3)" como el
    # MISMO libro que tu "Juramentada" ya en la estantería — comparación
    # difusa, pero SOLO contra lo que el jugador ya tiene.
    my_shelf_by_key = {}
    if my_shelf:
        for b in db.query(Book).filter(Book.id.in_(my_shelf.keys())).all():
            key = _core_title_key(b.title)
            if key:
                my_shelf_by_key[key] = (b, my_shelf[b.id])

    series_raw = raw.get("series") or []
    same_author_raw = raw.get("same_author") or []
    all_raw = [c for g in series_raw for c in g["books"]] + same_author_raw
    ol_keys = {c["open_lib_key"] for c in all_raw if c.get("open_lib_key")}
    titles = {c["title"].strip().lower() for c in all_raw if c.get("title")}
    local_by_key = {b.open_lib_key: b for b in db.query(Book).filter(Book.open_lib_key.in_(ol_keys)).all()} if ol_keys else {}
    local_by_title: dict[str, list] = {}
    if titles:
        for b in db.query(Book).filter(func.lower(Book.title).in_(titles)).all():
            local_by_title.setdefault(b.title.strip().lower(), []).append(b)

    current_work_key = raw.get("current_work_key")
    def out(c, position=None):
        return _related_candidate_out(c, book.id, my_shelf, current_work_key, my_shelf_by_key, local_by_key, local_by_title, position)

    series = [
        {"label": g["label"], "books": [out(c, c.get("position")) for c in g["books"]]}
        for g in series_raw
    ]
    same_author = [out(c) for c in same_author_raw]

    # Un libro que ya sale en la saga no se repite en "Más del autor" bajo
    # otra edición o idioma ("El temor de un hombre sabio" repetido), ni
    # tampoco el propio libro que se está viendo.
    series_titles = [b["title"] for g in series for b in g["books"]]
    same_author = [
        c for c in same_author
        if not c["is_current"] and not _is_excluded_title(c["title"], book.title, book.author)
        and not any(_same_related_title(c["title"], t, book.author) for t in series_titles)
    ]
    # Lo que no tienes y está en otro idioma, fuera (también de lo ya guardado
    # en RelatedCache). Y sin portada tampoco, si hay otros que sí la tienen:
    # casi siempre son fichas sueltas que no dicen qué libro es (#142).
    if _related_signature(book)[1] == "es":
        same_author = [c for c in same_author if c["in_shelf"] or not _otro_romance(c["title"])]
    if any(c["cover_url"] for c in same_author):
        same_author = [c for c in same_author if c["in_shelf"] or c["cover_url"]]
    # Primero lo que no tienes: la sección es para descubrir. Lo que ya está
    # en tu estantería se enseña igual, al final y marcado (issue #7).
    same_author.sort(key=lambda c: c["in_shelf"])

    return {"series": series, "same_author": same_author}


@app.get("/books/{book_id}/related")
async def related_books(
    book_id: int,
    db: Session = Depends(get_db),
    current: Player = Depends(get_current_player),
):
    """Sugerencias para la ficha de un libro, para añadirlas a la estantería
    sin buscarlas — issue #7:
      - "series": saga(s) del libro (Open Library/Wikidata), cada una en su
        orden, con el libro actual señalado (`is_current`) y el número de
        tomo (`position`). Un libro sin saga no genera ningún grupo, en vez
        de forzar una relación que no existe.
      - "same_author": el resto de la bibliografía del autor (Google Books,
        con Open Library de respaldo), sin lo que ya sale en la saga.
    Todo en el idioma del libro que se está viendo (_detect_language).

    Lo externo se guarda en RelatedCache: la primera ficha de cada libro
    espera a la cadena externa (2-4 s medidos), las siguientes salen de la
    BBDD al momento, también tras un despliegue."""
    book = db.query(Book).filter(Book.id == book_id).first()
    if not book:
        raise HTTPException(status_code=404, detail="Libro no encontrado")

    signature, _ = _related_signature(book)
    row = db.query(RelatedCache).filter(RelatedCache.book_id == book_id).first()
    if row and row.signature == signature:
        raw = row.payload
        # Sin saga cuenta como "vacío" aunque haya "Más del autor": puede ser
        # que de verdad no la tenga, o que la fuente fallara aquel día — y así
        # se quedaron sin saga La mejor venganza y otros ocho una semana (#54).
        # Un libro sin saga de verdad se vuelve a preguntar como mucho una vez
        # al día, por detrás y solo si alguien lo abre.
        sin_saga = not raw.get("series")
        age = (datetime.now(timezone.utc).replace(tzinfo=None) - row.fetched_at).total_seconds()
        if age > (RELATED_EMPTY_FRESH_SECONDS if sin_saga else RELATED_FRESH_SECONDS):
            _related_task(book_id)   # se refresca por detrás; esta vez sirve lo guardado
    else:
        # shield: si el jugador se va de la ficha, se cancela la espera de
        # esta petición, no el cálculo, que acaba y se guarda.
        raw = await asyncio.shield(_related_task(book_id))
        if raw is None:
            raise HTTPException(status_code=404, detail="Libro no encontrado")

    return _finish_related_books(db, book, raw, current.id)


# ── Personal shelf ───────────────────────────────────────────────────────────

class ShelfAddRequest(BaseModel):
    book_id:        Optional[int]   = None   # reutilizar un libro ya existente (p.ej. de la búsqueda combinada)
    open_lib_key:   Optional[str]   = None
    title:          str
    author:         Optional[str]   = None
    cover_url:      Optional[str]   = None
    isbn:           Optional[str]   = None
    num_pages:      Optional[int]   = None
    synopsis:       Optional[str]   = None
    year:           Optional[int]   = None
    genre:          Optional[str]   = None
    # Alto del libro en mm (ver Book.height_mm): se puede decir ya al darlo de
    # alta a mano, igual que la importación masiva lo trae en su columna —
    # antes solo se podía poner despues, editando la ficha.
    height_mm:      Optional[int]   = None
    status:         str             = "want_to_read"   # reading | read | want_to_read
    origin:         Optional[str]   = None   # 'search' | 'copied' — ver PersonalShelf.origin
    # Club-specific (ignored by personal shelf)
    initial_status: str             = "proposed"       # proposed | finished (admin only for finished)
    read_date:      Optional[str]   = None
    club_notes:     Optional[str]   = None

class ShelfUpdateRequest(BaseModel):
    status:             Optional[str]   = None
    progress:           Optional[float] = None
    current_page:       Optional[int]   = None
    custom_total_pages: Optional[int]   = None
    folder:             Optional[str]   = None
    rating:             Optional[float] = None   # 0.5-5.0
    notes:              Optional[str]   = None
    started_at:         Optional[str]   = None
    finished_at:        Optional[str]   = None
    sort_order:         Optional[int]   = None
    cover_url:          Optional[str]   = None   # "" o null → volver a la portada del libro
    times_read:         Optional[int]   = None   # editable a mano (ver "Releyendo")
    reading_format:      Optional[str]   = None   # fisico | ereader | ambos | "" (borrar)
    ereader_total_pages: Optional[int]   = None
    price:               Optional[float] = None   # lo que costó esta copia
    spine_url:           Optional[str]   = None   # "" o null → volver al lomo del libro
    paused:              Optional[bool]  = None   # en pausa o retomado (pausa.py); la Puchi anterior no lo manda
    listening:           Optional[bool]  = None   # además en audiolibro (#67); la Puchi anterior no lo manda

@app.get("/shelf/personal")
def get_personal_shelf(
    player_id: Optional[int] = None,
    db: Session = Depends(get_db),
    current: Player = Depends(get_current_player),
):
    target_id = player_id or current.id
    # Sin ORDER BY, Postgres no promete ningún orden concreto — normalmente
    # sale por dónde caen las filas en el disco, y un UPDATE (poner el
    # formato de lectura, cambiar de carpeta, lo que sea) puede reescribir
    # esa fila en otro sitio y reordenar el resultado de la siguiente
    # consulta sin que nada del contenido haya cambiado. Por id: es el orden
    # en el que se añadió cada libro y no se mueve nunca, editar o no editar.
    entries = (
        db.query(PersonalShelf)
        .filter(PersonalShelf.player_id == target_id)
        .order_by(PersonalShelf.id)
        .all()
    )
    return [_shelf_entry_out(e, hide_notes=(target_id != current.id)) for e in entries]

CLUB_ACTIVITY_EVENT_TYPES = {'proposed', 'voted'}

def _log_activity(db, player_id: int, book_id: int, event_type: str, rating: float = None, times_read: int = None):
    db.add(Activity(player_id=player_id, book_id=book_id, event_type=event_type, rating=rating, times_read=times_read))

# Hasta cuánto después se entiende que un cambio de estado corrige al anterior.
_MARGEN_ESTADO_POR_ERROR = timedelta(hours=24)

def _actividad_de_estado(db: Session, entry: PersonalShelf, antes: str):
    """La actividad de cambiar un libro de estado (sin commit, #135). Marcarlo
    leyendo o leído por error y corregirlo no deja rastro, y repetir el mismo
    paso el mismo día no crea otro aviso. Lo de hace más de un día no se toca."""
    desde = datetime.now(timezone.utc).replace(tzinfo=None) - _MARGEN_ESTADO_POR_ERROR
    def recientes(*tipos):
        return db.query(Activity).filter(
            Activity.player_id == entry.player_id, Activity.book_id == entry.book_id,
            Activity.event_type.in_(tipos), Activity.created_at >= desde,
        )
    if entry.status == 'want_to_read':
        recientes('started', 'finished', 'resumed').delete(synchronize_session=False)
    elif entry.status == 'reading':
        if antes == 'read':
            recientes('finished').delete(synchronize_session=False)
        if not recientes('started').first():
            _log_activity(db, entry.player_id, entry.book_id, 'started')
    elif entry.status == 'read':
        ya = recientes('finished').order_by(Activity.created_at.desc(), Activity.id.desc()).first()
        if ya:
            ya.rating, ya.times_read = entry.rating, entry.times_read
        else:
            _log_activity(db, entry.player_id, entry.book_id, 'finished', rating=entry.rating, times_read=entry.times_read)

@app.post("/shelf/personal")
async def add_to_personal_shelf(
    body: ShelfAddRequest,
    db: Session = Depends(get_db),
    current: Player = Depends(get_current_player),
):
    # Antes de crear nada: otra edición del mismo libro (otro ISBN, sin clave
    # de Open Library, como las de Google Books) no se reconoce en
    # _get_or_create_book y se creaba como un libro nuevo, y con él una
    # segunda entrada y un segundo "añadió" en la actividad (issue #53).
    if _igual_en_estanteria(db, current.id, body.title, body.author):
        raise HTTPException(status_code=409, detail="El libro ya está en tu estantería")
    book = await _get_or_create_book(db, body)
    existing = db.query(PersonalShelf).filter_by(
        player_id=current.id, book_id=book.id
    ).first()
    if existing:
        raise HTTPException(status_code=409, detail="El libro ya está en tu estantería")
    # sort_order: al final de la estantería actual
    max_order = db.query(PersonalShelf).filter_by(player_id=current.id).count()
    entry = PersonalShelf(
        player_id=current.id, book_id=book.id,
        status=body.status, sort_order=max_order,
        times_read=1 if body.status == 'read' else 0,
        origin=body.origin,
    )
    db.add(entry)
    _log_activity(db, current.id, book.id, 'added')
    if body.status == 'reading':
        _log_activity(db, current.id, book.id, 'started')
    elif body.status == 'read':
        _log_activity(db, current.id, book.id, 'finished', times_read=entry.times_read)
    db.commit()
    db.refresh(entry)
    await _notify_luni("activity")
    await _notify_luni("shelf")
    return _shelf_entry_out(entry)

class BulkShelfRequest(BaseModel):
    # Cada libro es un dict suelto (no un modelo tipado) a propósito: así un
    # campo con el tipo equivocado en un libro no invalida el envío entero
    # (Pydantic rechazaría todo el body de golpe antes de llegar al endpoint)
    # — se valida y convierte a mano dentro del bucle, libro a libro.
    books:  list[dict]
    origin: Optional[str] = None   # 'search' (por defecto) | 'goodreads' | 'excel' | 'scan' — ver PersonalShelf.origin

def _parse_bulk_date(s, field: str):
    if not s:
        return None
    try:
        return datetime.fromisoformat(str(s))
    except ValueError:
        raise ValueError(f'"{field}" no es una fecha válida (usa AAAA-MM-DD)')

def _parse_bulk_int(v, field: str):
    if v in (None, ""):
        return None
    try:
        return int(v)
    except (TypeError, ValueError):
        raise ValueError(f'"{field}" debe ser un número')

def _parse_bulk_float(v, field: str):
    if v in (None, ""):
        return None
    try:
        return float(v)
    except (TypeError, ValueError):
        raise ValueError(f'"{field}" debe ser un número')

@app.post("/shelf/personal/bulk")
async def bulk_add_personal_shelf(
    body: BulkShelfRequest,
    db: Session = Depends(get_db),
    current: Player = Depends(get_current_player),
):
    """Importación masiva a la estantería personal (p.ej. migrando desde otra
    app) — cada libro se procesa y confirma por separado, así que un error en
    uno no deshace los que ya se guardaron antes en el mismo envío."""
    results = []
    next_order = db.query(PersonalShelf).filter_by(player_id=current.id).count()
    for i, raw in enumerate(body.books):
        title = ""
        try:
            if not isinstance(raw, dict):
                raise ValueError("Cada libro debe ser un objeto JSON ({\"title\": ...})")
            title = str(raw.get("title") or "").strip()
            if not title:
                raise ValueError("Falta el título")
            status = raw.get("status") or "want_to_read"
            if status not in ("want_to_read", "reading", "read", "dropped"):
                raise ValueError('"status" debe ser want_to_read, reading, read o dropped')

            rating       = _parse_bulk_float(raw.get("rating"), "rating")
            if rating is not None and not (0 <= rating <= 5):
                raise ValueError('"rating" debe estar entre 0 y 5')
            year         = _parse_bulk_int(raw.get("year"), "year")
            num_pages    = _parse_bulk_int(raw.get("num_pages"), "num_pages")
            current_page = _parse_bulk_int(raw.get("current_page"), "current_page")
            started_at   = _parse_bulk_date(raw.get("started_at"), "started_at")
            finished_at  = _parse_bulk_date(raw.get("finished_at"), "finished_at")
            times_read   = _parse_bulk_int(raw.get("times_read"), "times_read")
            # Campos añadidos después de los importadores originales (alto del
            # libro, precio, dónde se lee y las dos paginaciones propias) — ver
            # Book.height_mm y PersonalShelf.price/reading_format/…: existían ya
            # en la ficha pero no había forma de traerlos en una importación,
            # así que una hoja exportada de Puchi perdía justo lo que Puchi
            # sabe y las otras apps no.
            height_mm    = _parse_bulk_int(raw.get("height_mm"), "height_mm")
            price        = _parse_bulk_float(raw.get("price"), "price")
            custom_total_pages  = _parse_bulk_int(raw.get("custom_total_pages"), "custom_total_pages")
            ereader_total_pages = _parse_bulk_int(raw.get("ereader_total_pages"), "ereader_total_pages")
            reading_format = raw.get("reading_format") or None
            if reading_format is not None and reading_format not in ("fisico", "ereader", "ambos"):
                raise ValueError('"reading_format" debe ser fisico, ereader o ambos')
            folder = raw.get("folder")
            folder = folder.strip() if isinstance(folder, str) and folder.strip() else None

            # Un libro que ya está en el catálogo se REUTILIZA en vez de
            # duplicarse: sin esto, importar un libro que otro del club ya
            # tiene creaba una segunda ficha con el mismo open_lib_key —
            # imposible, porque la columna es única (la importación fallaba con
            # un error de base de datos), y con el ISBN simplemente partía en
            # dos el "lo tiene X" y las lecturas del mismo libro. Mismo
            # criterio que _get_or_create_book para el alta de uno en uno.
            open_lib_key = (raw.get("open_lib_key") or "").strip() or None
            isbn = (str(raw.get("isbn")).strip() if raw.get("isbn") else None) or None
            book = None
            if open_lib_key:
                book = db.query(Book).filter(Book.open_lib_key == open_lib_key).first()
            if not book and isbn:
                book = db.query(Book).filter(Book.isbn == isbn).first()
            if book:
                if db.query(PersonalShelf).filter_by(player_id=current.id, book_id=book.id).first():
                    raise ValueError("Ya está en tu estantería")
                # Se completa lo que al libro compartido le falte, sin pisar
                # nada de lo que ya tenga: otro jugador pudo haberlo corregido
                # a mano y una importación no es motivo para deshacerlo.
                if num_pages and not book.num_pages: book.num_pages = num_pages
                if year      and not book.year:      book.year      = year
                if raw.get("genre")    and not book.genre:    book.genre    = raw["genre"]
                if raw.get("synopsis") and not book.synopsis: book.synopsis = raw["synopsis"]
                if height_mm and not book.height_mm: book.height_mm = height_mm
            else:
                book = Book(
                    title=title,
                    author=raw.get("author") or None,
                    cover_url=await _cache_cover_url(raw.get("cover_url") or None),
                    isbn=isbn,
                    open_lib_key=open_lib_key,
                    num_pages=num_pages,
                    synopsis=raw.get("synopsis") or None,
                    year=year,
                    genre=raw.get("genre") or None,
                    height_mm=height_mm,
                )
                db.add(book)
            db.flush()

            progress = 1.0 if status == "read" else 0.0
            custom_total_pages = _total_propio(custom_total_pages, book)
            total_propio = custom_total_pages or num_pages or book.num_pages
            if current_page and total_propio:
                progress = min(current_page / total_propio, 1.0)

            entry = PersonalShelf(
                player_id=current.id, book_id=book.id, status=status,
                rating=rating, current_page=current_page, progress=progress,
                custom_total_pages=custom_total_pages,
                reading_format=reading_format,
                ereader_total_pages=ereader_total_pages,
                price=price,
                folder=folder, notes=raw.get("notes") or None,
                started_at=started_at, finished_at=finished_at,
                sort_order=next_order,
                times_read=times_read if times_read else (1 if status == "read" else 0),
                origin=raw.get("origin") or body.origin or "search",
            )
            db.add(entry)
            next_order += 1

            _log_activity(db, current.id, book.id, "added")
            if status == "reading":
                _log_activity(db, current.id, book.id, "started")
            elif status == "read":
                _log_activity(db, current.id, book.id, "finished", rating=rating, times_read=entry.times_read)

            db.commit()
            results.append({"index": i, "ok": True, "title": title, "entry_id": entry.id})
        except Exception as e:
            db.rollback()
            results.append({"index": i, "ok": False, "title": title or f"(libro {i + 1})", "error": str(e)})
    if any(r["ok"] for r in results):
        await _notify_luni("activity")
        await _notify_luni("shelf")
    return {"results": results}

@app.patch("/shelf/personal/{entry_id}")
async def update_personal_shelf(
    entry_id: int,
    body: ShelfUpdateRequest,
    db: Session = Depends(get_db),
    current: Player = Depends(get_current_player),
):
    entry = db.query(PersonalShelf).filter(PersonalShelf.id == entry_id).first()
    if not entry or entry.player_id != current.id:
        raise HTTPException(status_code=404, detail="Entrada no encontrada")
    old_status, pagina_antes = entry.status, entry.current_page or 0
    if body.status             is not None: entry.status             = body.status
    if body.progress           is not None: entry.progress           = body.progress
    if body.rating             is not None: entry.rating             = body.rating
    if body.notes              is not None: entry.notes              = body.notes
    if body.started_at         is not None: entry.started_at         = body.started_at  or None
    if body.finished_at        is not None: entry.finished_at        = body.finished_at or None
    if body.sort_order         is not None: entry.sort_order         = body.sort_order
    if body.times_read         is not None: entry.times_read         = body.times_read
    if body.current_page       is not None: entry.current_page       = body.current_page
    # Con model_fields_set y no "is not None": vaciar el campo en la ficha
    # manda null, y antes se ignoraba, así que un total propio no se podía
    # quitar nunca desde la app (Vástago se quedó con 800 páginas).
    if "custom_total_pages" in body.model_fields_set:
        entry.custom_total_pages = _total_propio(body.custom_total_pages, entry.book)
    if body.folder             is not None: entry.folder             = body.folder or None
    if body.reading_format      is not None: entry.reading_format      = body.reading_format or None
    if "ereader_total_pages" in body.model_fields_set: entry.ereader_total_pages = body.ereader_total_pages or None
    if body.price               is not None: entry.price               = body.price
    if body.listening           is not None: entry.listening           = body.listening
    if body.cover_url          is not None:
        entry.cover_url = await _cache_cover_url(body.cover_url.strip() or None)
        # Misma constancia de autoría que PATCH /books/{id} — elegir una
        # portada para tu propia copia (aunque sea solo tuya, no la del
        # libro compartido) también cuenta como "la subiste tú" de cara a
        # "Tus portadas" en el selector, si esa URL no estaba ya en la
        # galería del libro.
        if entry.cover_url and not db.query(BookCover).filter_by(book_id=entry.book_id, url=entry.cover_url).first():
            db.add(BookCover(book_id=entry.book_id, uploaded_by=current.id, url=entry.cover_url))
    if body.spine_url          is not None:
        # Sin _cache_cover_url: un lomo nunca es una URL externa, siempre
        # sale de /uploads/spines/ (POST /books/{id}/spine lo sube antes).
        entry.spine_url = body.spine_url.strip() or None
        if entry.spine_url and not db.query(BookSpine).filter_by(book_id=entry.book_id, url=entry.spine_url).first():
            db.add(BookSpine(book_id=entry.book_id, uploaded_by=current.id, url=entry.spine_url))
    # Recalcular progress cuando se actualizan páginas
    total = entry.custom_total_pages or (entry.book.num_pages if entry.book else None)
    if total and entry.current_page is not None:
        entry.progress = min(entry.current_page / total, 1.0)
    # Registrar actividad al cambiar estado
    status_changed = bool(body.status and body.status != old_status)
    if status_changed:
        _actividad_de_estado(db, entry, old_status)
        # Cambiarlo de estado lo saca de la pausa. Una lectura nueva no arrastra
        # los días parados de la anterior.
        pausa.quitar(entry)
        if entry.status in ('want_to_read', 'rereading'):
            entry.paused_days = 0
    pausa_contada = False
    if body.paused:
        pausa_contada = pausa.pausar(db, entry)
    elif entry.paused_at and (body.paused is False or (entry.current_page or 0) > pagina_antes):
        # Avanzar página (la Puchi anterior no sabe de pausas) también es retomarlo.
        pausa_contada = pausa.retomar(db, entry)
    # Puntuar (o corregir la puntuación) NUNCA crea actividad nueva — solo
    # actualiza en el sitio la de "terminó" más reciente de este libro, si
    # existe. Así un tropiezo puntuando en el móvil (fácil de tocar la
    # estrella que no tocaba) nunca deja rastro en el feed, y puntuar después
    # de terminar sí que se refleja, en vez de quedarse "sin puntuación" para
    # siempre en la tarjeta ya publicada.
    rating_activity_updated = False
    if body.rating is not None:
        latest_finished = (
            db.query(Activity)
            .filter(
                Activity.player_id == current.id,
                Activity.book_id == entry.book_id,
                Activity.event_type == 'finished',
            )
            .order_by(Activity.created_at.desc(), Activity.id.desc())
            .first()
        )
        if latest_finished:
            latest_finished.rating = entry.rating
            rating_activity_updated = True
    db.commit()
    db.refresh(entry)
    if status_changed or rating_activity_updated or pausa_contada:
        await _notify_luni("activity")
    # Sin esto, un cambio hecho desde una Luniteca (estado, fechas, progreso,
    # nota, carpeta, veces leído, portada personal...) no se veía en la otra
    # ventana/pestaña/dispositivo abierto con la misma cuenta hasta recargar
    # a mano, aunque ambas comparten la misma base de datos — ver issue #8.
    await _notify_luni("shelf")
    return _shelf_entry_out(entry)

@app.delete("/shelf/personal/{entry_id}")
async def delete_personal_shelf(
    entry_id: int,
    db: Session = Depends(get_db),
    current: Player = Depends(get_current_player),
):
    entry = db.query(PersonalShelf).filter(PersonalShelf.id == entry_id).first()
    if not entry or entry.player_id != current.id:
        raise HTTPException(status_code=404, detail="Entrada no encontrada")
    por_error = _borrar_entrada(db, entry)
    db.commit()
    await _notify_luni("shelf")
    if por_error:
        await _notify_luni("activity")
    return {"ok": True}


class BulkDeleteRequest(BaseModel):
    ids: list[int]

@app.post("/shelf/personal/bulk-delete")
async def bulk_delete_personal_shelf(
    body: BulkDeleteRequest,
    db: Session = Depends(get_db),
    current: Player = Depends(get_current_player),
):
    """Borra varias entradas tuyas de una vez: el "Deshacer" de una importación
    o de una tanda del escáner, que si no serían cientos de DELETE sueltos.
    Mismas reglas que borrar una (ver _borrar_entrada)."""
    entradas = db.query(PersonalShelf).filter(
        PersonalShelf.id.in_(body.ids), PersonalShelf.player_id == current.id,
    ).all()
    por_error = False
    for entry in entradas:
        por_error = _borrar_entrada(db, entry) or por_error
    db.commit()
    if entradas:
        await _notify_luni("shelf")
    if por_error:
        await _notify_luni("activity")
    return {"borradas": len(entradas)}


# Cuánto tiempo después de añadir un libro se entiende que borrarlo es
# deshacer un error (ver _borrar_entrada).
_MARGEN_ALTA_POR_ERROR = timedelta(minutes=15)

def _borrar_entrada(db: Session, entry: PersonalShelf) -> bool:
    """Borra una entrada de la estantería (sin commit). Si se borra al poco de
    añadirla (el "Deshacer" del aviso de alta, o darse cuenta enseguida), fue
    un error, y lo que generó en la actividad no debe quedarse contándoselo a
    todo el mundo: se borra también. Solo lo de ESTA alta (desde added_at) y
    solo de su jugador: si tuvo el libro antes, lo de entonces se queda.
    Pasado el margen, borrar un libro no toca la actividad, que es historial.
    Devuelve si se ha tocado la actividad."""
    anadido = entry.added_at
    if anadido and anadido.tzinfo is None:
        anadido = anadido.replace(tzinfo=timezone.utc)
    por_error = bool(anadido) and datetime.now(timezone.utc) - anadido < _MARGEN_ALTA_POR_ERROR
    if por_error:
        db.query(Activity).filter(
            Activity.player_id == entry.player_id,
            Activity.book_id == entry.book_id,
            Activity.event_type.in_(("added", "started", "finished", "resumed")),
            # Con unos segundos de holgura: la entrada y su actividad se
            # fechan por separado en la misma petición, y la actividad puede
            # quedar unos microsegundos por delante de added_at.
            Activity.created_at >= entry.added_at - timedelta(seconds=5),
        ).delete(synchronize_session=False)
    db.delete(entry)
    return por_error


# ── Activity feed ─────────────────────────────────────────────────────────────

@app.get("/activity/feed")
def get_activity_feed(
    limit: int = 50,
    offset: int = 0,
    player_id: Optional[int] = None,
    # Solo /kokito lo pide (audiolibros, #67): incluye "empezó a escuchar". La
    # Puchi de la raíz no sabe pintarlo, así que sin esto no le llega.
    con_escucha: bool = False,
    # Lo mismo con "ha retomado" (#163): solo a quien sabe pintarlo.
    con_pausas: bool = False,
    db: Session = Depends(get_db),
    current: Player = Depends(get_current_player),
):
    # Actividad de estantería personal (added/started/finished) se ve de
    # cualquier jugador, sea socio del club o no. Solo lo específico del club
    # (proposed/voted) se oculta a quien no es club_member. player_id filtra
    # el feed a uno solo (barra de miembros de Amigos), sin tocar la
    # paginación de los demás.
    #
    # Solo la de cuentas activas: al desactivar a alguien su actividad deja de
    # verse, y al reactivarlo vuelve tal cual. No se borra nada.
    base_query = (
        db.query(Activity)
        .join(Player, Activity.player_id == Player.id)
        .filter(Player.status == "approved")
    )
    if not current.club_member:
        base_query = base_query.filter(Activity.event_type.notin_(CLUB_ACTIVITY_EVENT_TYPES))
    if player_id is not None:
        base_query = base_query.filter(Activity.player_id == player_id)
    if not con_escucha:
        base_query = base_query.filter(Activity.event_type != 'listening')
    if not con_pausas:
        base_query = base_query.filter(Activity.event_type != 'resumed')
    activities = (
        base_query
        .order_by(Activity.created_at.desc(), Activity.id.desc())
        .offset(offset)
        .limit(limit)
        .all()
    )
    total = base_query.count()
    return {
        "items": [
            {
                "id":         a.id,
                "event_type": a.event_type,
                "rating":     a.rating,
                "times_read": a.times_read,
                "created_at": a.created_at.isoformat() + 'Z' if a.created_at else None,
                "player":     _player_out(a.player),
                "book":       _book_out(a.book),
            }
            for a in activities
        ],
        "total":    total,
        "has_more": offset + limit < total,
    }


@app.get("/books/{book_id}/lecturas")
def get_book_readers(
    book_id: int,
    db: Session = Depends(get_db),
    current: Player = Depends(get_current_player),
):
    """Quién tiene este libro en su estantería y cómo lo lleva.

    Lo pide la Puchi nueva para dos cosas: abrir desde la actividad el registro
    de otra persona (sus fechas, su nota, su progreso) sin traerse su
    estantería entera, y enseñar en la ficha de un libro quién más lo ha
    leído.

    Las notas privadas solo salen en la entrada de quien pregunta, igual que
    en /shelf/personal (hide_notes).
    """
    entries = (
        db.query(PersonalShelf)
        .filter(PersonalShelf.book_id == book_id)
        .all()
    )
    return [
        {
            **_shelf_entry_out(e, hide_notes=(e.player_id != current.id)),
            "player": _player_out(e.player),
        }
        for e in entries
    ]


# ── Rankings ─────────────────────────────────────────────────────────────────

@app.get("/shelf/rankings")
def get_rankings(
    db: Session = Depends(get_db),
    current: Player = Depends(get_current_player),
):
    players = db.query(Player).all()
    result = []
    for p in players:
        entries = db.query(PersonalShelf).filter_by(player_id=p.id).all()
        books_read = sum(1 for e in entries if e.status == 'read')
        pages_read = 0
        for e in entries:
            if e.current_page is not None:
                pages_read += e.current_page
            elif e.progress and e.book:
                total = e.custom_total_pages or e.book.num_pages
                if total:
                    pages_read += int(e.progress * total)
        result.append({
            "player":     _player_out(p),
            "books_read": books_read,
            "pages_read": pages_read,
        })
    return result


# ── Club shelf ───────────────────────────────────────────────────────────────

@app.get("/shelf/club")
def get_club_shelf(
    status: Optional[str] = None,
    db: Session = Depends(get_db),
    current: Player = Depends(require_club_member),
):
    """Devuelve todos los libros del club. Filtrable por status: proposed|active|finished."""
    q = db.query(ClubShelf)
    if status:
        q = q.filter(ClubShelf.status == status)
    entries = q.order_by(ClubShelf.added_at).all()
    return [_club_entry_out(e, current.id) for e in entries]

@app.post("/shelf/club")
async def propose_club_book(
    body: ShelfAddRequest,
    db: Session = Depends(get_db),
    current: Player = Depends(require_club_member),
):
    """Cualquier usuario puede proponer. El admin puede añadir directamente como 'finished'."""
    is_admin = current.name.lower() == "wander"
    initial  = body.initial_status if is_admin else "proposed"
    if initial not in ("proposed", "finished"):
        initial = "proposed"

    book = await _get_or_create_book(db, body)
    existing = db.query(ClubShelf).filter_by(book_id=book.id).first()
    if existing:
        raise HTTPException(status_code=409, detail="El libro ya está en la estantería del club")

    read_date = None
    if body.read_date:
        try:
            read_date = datetime.fromisoformat(body.read_date)
        except ValueError:
            pass

    entry = ClubShelf(
        book_id=book.id, proposed_by=current.id, status=initial,
        read_date=read_date or (datetime.now(timezone.utc) if initial == "finished" else None),
        club_notes=body.club_notes,
    )
    db.add(entry)
    _log_activity(db, current.id, book.id, 'proposed')
    db.commit()
    db.refresh(entry)
    await _notify_luni("club")
    await _notify_luni("activity")
    return _club_entry_out(entry, current.id)

class ClubStatusUpdate(BaseModel):
    status:     str               # proposed | active | finished
    club_notes: Optional[str] = None

@app.patch("/shelf/club/{entry_id}/status")
async def update_club_book_status(
    entry_id: int,
    body: ClubStatusUpdate,
    db: Session = Depends(get_db),
    current: Player = Depends(require_club_member),
):
    """Solo el admin (wander) puede activar o finalizar libros del club."""
    if current.name.lower() != "wander":
        raise HTTPException(403, "Solo el admin puede cambiar el estado de los libros del club")
    entry = db.query(ClubShelf).filter(ClubShelf.id == entry_id).first()
    if not entry:
        raise HTTPException(404, "No encontrado")
    if body.status not in ("proposed", "active", "finished"):
        raise HTTPException(422, "Estado inválido")
    if body.status == "active":
        db.query(ClubShelf).filter(
            ClubShelf.status == "active", ClubShelf.id != entry_id
        ).update({"status": "proposed"})
    entry.status = body.status
    if body.status == "active" and not entry.activated_at:
        entry.activated_at = datetime.now(timezone.utc)
    if body.status == "finished" and not entry.read_date:
        entry.read_date = datetime.now(timezone.utc)
    if body.club_notes is not None:
        entry.club_notes = body.club_notes
    db.commit()
    db.refresh(entry)
    await _notify_luni("club")
    return _club_entry_out(entry, current.id)

class ClubEntryUpdateRequest(BaseModel):
    activated_at: Optional[str] = None
    read_date:    Optional[str] = None
    club_notes:   Optional[str] = None
    proposed_by:  Optional[int] = None
    next_page:    Optional[int] = None   # el objetivo vigente
    cover_url:    Optional[str] = None   # "" → volver a la portada del libro
    spine_url:    Optional[str] = None   # "" → volver al lomo del libro
    height_mm:    Optional[int] = None   # 0 → volver al alto del libro

@app.patch("/shelf/club/{entry_id}")
async def update_club_entry(
    entry_id: int,
    body: ClubEntryUpdateRequest,
    db: Session = Depends(get_db),
    current: Player = Depends(require_club_member),
):
    """Admin puede editar fechas, notas, proposer, portada, lomo y alto de un libro del club."""
    if current.name.lower() != "wander":
        raise HTTPException(403, "Solo el admin puede editar entradas del club")
    entry = db.query(ClubShelf).filter(ClubShelf.id == entry_id).first()
    if not entry:
        raise HTTPException(404, "No encontrado")
    if body.activated_at is not None:
        entry.activated_at = datetime.fromisoformat(body.activated_at) if body.activated_at else None
    if body.read_date is not None:
        entry.read_date = datetime.fromisoformat(body.read_date) if body.read_date else None
    if body.club_notes is not None:
        entry.club_notes = body.club_notes or None
    if body.proposed_by is not None:
        player = db.query(Player).filter(Player.id == body.proposed_by).first()
        if player:
            entry.proposed_by = body.proposed_by
    # next_page se mira con model_fields_set y no con "is not None" como el
    # resto: en los demás campos "vaciar" es mandar cadena vacía, pero en un
    # número la única forma de decir "quita el objetivo" es mandar null, y eso
    # es indistinguible de "no lo toques" si solo se compara con None.
    if "next_page" in body.model_fields_set:
        # 0 o negativo es lo mismo que no tener objetivo: no existe la página 0.
        entry.next_page = body.next_page if (body.next_page or 0) > 0 else None
    # Mismo tratamiento que la portada/el lomo de una copia personal (ver
    # update_personal_entry): lo elegido queda en la galería del libro con
    # atribución, pero solo cambia cómo se ve el libro EN EL CLUB.
    if body.cover_url is not None:
        entry.cover_url = await _cache_cover_url(body.cover_url.strip() or None)
        if entry.cover_url and not db.query(BookCover).filter_by(book_id=entry.book_id, url=entry.cover_url).first():
            db.add(BookCover(book_id=entry.book_id, uploaded_by=current.id, url=entry.cover_url))
    if body.spine_url is not None:
        entry.spine_url = body.spine_url.strip() or None
        if entry.spine_url and not db.query(BookSpine).filter_by(book_id=entry.book_id, url=entry.spine_url).first():
            db.add(BookSpine(book_id=entry.book_id, uploaded_by=current.id, url=entry.spine_url))
    if body.height_mm is not None:
        entry.height_mm = _altura_valida(body.height_mm)
    db.commit()
    db.refresh(entry)
    await _notify_luni("club")
    return _club_entry_out(entry, current.id)

@app.delete("/shelf/club/{entry_id}")
async def delete_club_book(
    entry_id: int,
    db: Session = Depends(get_db),
    current: Player = Depends(require_club_member),
):
    """Solo el admin puede borrar libros del club."""
    if current.name.lower() != "wander":
        raise HTTPException(403, "Solo el admin puede borrar libros del club")
    entry = db.query(ClubShelf).filter(ClubShelf.id == entry_id).first()
    if not entry:
        raise HTTPException(404, "No encontrado")
    db.delete(entry)
    db.commit()
    await _notify_luni("club")
    return {"ok": True}


# ── Club reading logs ─────────────────────────────────────────────────────────

class ClubLogUpsert(BaseModel):
    started_at:  Optional[str]   = None
    finished_at: Optional[str]   = None
    rating:      Optional[float] = None   # 0.5-5.0
    notes:       Optional[str]   = None

@app.get("/shelf/club/{entry_id}/my-log")
def get_my_club_log(
    entry_id: int,
    db: Session = Depends(get_db),
    current: Player = Depends(require_club_member),
):
    log = db.query(ClubReadingLog).filter_by(
        club_shelf_id=entry_id, player_id=current.id
    ).first()
    return _club_log_out(log) if log else None

@app.put("/shelf/club/{entry_id}/my-log")
def upsert_my_club_log(
    entry_id: int,
    body: ClubLogUpsert,
    db: Session = Depends(get_db),
    current: Player = Depends(require_club_member),
):
    """Crea o actualiza el registro de lectura personal del usuario sobre un libro del club."""
    entry = db.query(ClubShelf).filter(ClubShelf.id == entry_id).first()
    if not entry:
        raise HTTPException(404, "Libro del club no encontrado")
    log = db.query(ClubReadingLog).filter_by(
        club_shelf_id=entry_id, player_id=current.id
    ).first()
    if not log:
        log = ClubReadingLog(club_shelf_id=entry_id, player_id=current.id)
        db.add(log)
    if body.started_at  is not None: log.started_at  = body.started_at
    if body.finished_at is not None: log.finished_at = body.finished_at
    if body.rating      is not None: log.rating      = body.rating
    if body.notes       is not None: log.notes       = body.notes
    log.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(log)
    return _club_log_out(log)

@app.get("/shelf/club/{entry_id}/logs")
def get_club_logs_summary(
    entry_id: int,
    db: Session = Depends(get_db),
    current: Player = Depends(require_club_member),
):
    """Devuelve los logs del club para mostrar rating medio y participación. Las notas son privadas."""
    logs = db.query(ClubReadingLog).filter_by(club_shelf_id=entry_id).all()
    ratings = [l.rating for l in logs if l.rating is not None]
    avg = round(sum(ratings) / len(ratings), 2) if ratings else None
    return {
        "count":      len(logs),
        "avg_rating": avg,
        "my_log":     _club_log_out(next((l for l in logs if l.player_id == current.id), None)),
    }


# ── Puntuaciones del club ─────────────────────────────────────────────────────
# Reutiliza el modelo Vote (pensado en origen como "estilo Kahoot", secreto
# hasta que el admin lo revela — de ahí el campo `revealed`) pero sin esa
# parte: cada puntuación es visible para todo el club en cuanto se registra,
# así que aquí siempre se deja `revealed=True`. El campo se conserva tal cual
# en el modelo (y el endpoint /reveal de abajo, sin usar desde ningún sitio)
# por si hiciera falta recuperar el modo secreto más adelante.

class VoteRequest(BaseModel):
    rating: float   # 0.5-5.0 con medios puntos, igual que el rating de Mi estantería

@app.post("/shelf/club/{entry_id}/vote")
async def cast_vote(
    entry_id: int,
    body: VoteRequest,
    db: Session = Depends(get_db),
    current: Player = Depends(require_club_member),
):
    if not 0.5 <= body.rating <= 5 or (body.rating * 2) % 1 != 0:
        raise HTTPException(status_code=422, detail="La puntuación debe ser de 0.5 en 0.5, entre 0.5 y 5")
    entry = db.query(ClubShelf).filter(ClubShelf.id == entry_id).first()
    if not entry:
        raise HTTPException(404, "Libro del club no encontrado")
    existing = db.query(Vote).filter_by(player_id=current.id, club_shelf_id=entry_id).first()
    if existing:
        existing.rating   = body.rating
        existing.revealed = True
        updated = True
    else:
        db.add(Vote(player_id=current.id, club_shelf_id=entry_id, rating=body.rating, revealed=True))
        updated = False
    # Igual que al puntuar en Mi estantería: una repuntuación NUNCA crea una
    # actividad nueva en el feed, solo actualiza en el sitio la que ya existía
    # para esta puntuación de club (mismo player + libro).
    existing_activity = (
        db.query(Activity)
        .filter(
            Activity.player_id == current.id,
            Activity.book_id == entry.book_id,
            Activity.event_type == 'voted',
        )
        .order_by(Activity.created_at.desc(), Activity.id.desc())
        .first()
    )
    if existing_activity:
        existing_activity.rating = body.rating
    else:
        _log_activity(db, current.id, entry.book_id, 'voted', rating=body.rating)
    db.commit()
    await _notify_luni("votes", club_shelf_id=entry_id)
    await _notify_luni("activity")
    return {"ok": True, "updated": updated}

@app.get("/shelf/club/{entry_id}/votes")
def list_votes(
    entry_id: int,
    db: Session = Depends(get_db),
    _: Player = Depends(require_club_member),
):
    votes = db.query(Vote).filter(Vote.club_shelf_id == entry_id).order_by(Vote.voted_at.asc()).all()
    return [
        {"player": _player_out(v.player), "rating": v.rating, "voted_at": v.voted_at.isoformat() + 'Z'}
        for v in votes
    ]

@app.post("/shelf/club/{entry_id}/reveal")
def reveal_votes(
    entry_id: int,
    db: Session = Depends(get_db),
    _: Player = Depends(require_club_member),
):
    db.query(Vote).filter(Vote.club_shelf_id == entry_id).update({"revealed": True})
    db.commit()
    votes = db.query(Vote).filter(Vote.club_shelf_id == entry_id).all()
    return [{"player_id": v.player_id, "rating": v.rating} for v in votes]


# ── Sesiones ──────────────────────────────────────────────────────────────────

def _session_out(s: ClubSession) -> dict:
    # held_at contiene fecha + hora inicio; extraemos la hora como "HH:MM"
    start_time = s.held_at.strftime('%H:%M') if s.held_at else None
    return {
        "id":              s.id,
        "club_shelf_id":   s.club_shelf_id,
        "held_at":         s.held_at.isoformat() + 'Z' if s.held_at else None,
        "date":            s.held_at.strftime('%Y-%m-%d') if s.held_at else None,
        "start_time":      start_time,
        "end_time":        s.end_time,
        "part_to_discuss": s.part_to_discuss,
        "notes":           s.notes,
        "next_page":       s.next_page,
        "book":            _club_book_out(s.club_entry) if s.club_shelf_id and s.club_entry else None,
    }

class SessionCreateRequest(BaseModel):
    date:            str
    start_time:      Optional[str] = None   # "HH:MM"
    end_time:        Optional[str] = None   # "HH:MM"
    club_shelf_id:   Optional[int] = None
    part_to_discuss: Optional[str] = None
    notes:           Optional[str] = None
    next_page:       Optional[int] = None   # hasta dónde se lee para la SIGUIENTE

class SessionUpdateRequest(BaseModel):
    date:            Optional[str] = None
    start_time:      Optional[str] = None
    end_time:        Optional[str] = None
    club_shelf_id:   Optional[int] = None
    part_to_discuss: Optional[str] = None
    notes:           Optional[str] = None
    next_page:       Optional[int] = None

def _apuntar_objetivo(db, s: ClubSession):
    """Guardar una sesión con "hasta qué página" pone también ese objetivo en el
    libro, que es el que se enseña por toda la app.

    No son dos verdades distintas: el del libro es el objetivo VIGENTE y el de
    la sesión es el registro de lo que se acordó aquel día. Se escriben juntos
    porque cerrar una quedada es justo el momento en que se decide — y así el
    admin no tiene que acordarse de tocar dos sitios.

    Solo cuando se pone un número, nunca al quitarlo: corregir el histórico de
    una sesión vieja (o dejarlo en blanco) no debe borrar hasta dónde hay que
    leer ahora."""
    if not s.next_page or not s.club_shelf_id:
        return
    entrada = db.query(ClubShelf).filter(ClubShelf.id == s.club_shelf_id).first()
    if entrada:
        entrada.next_page = s.next_page


def _parse_held_at(date: str, start_time: str = None) -> datetime:
    time_part = start_time or "00:00"
    return datetime.fromisoformat(f"{date}T{time_part}")

@app.get("/sessions")
def get_sessions(
    club_shelf_id: Optional[int] = None,
    db: Session = Depends(get_db),
    current: Player = Depends(require_club_member),
):
    q = db.query(ClubSession)
    if club_shelf_id is not None:
        q = q.filter(ClubSession.club_shelf_id == club_shelf_id)
    sessions = q.order_by(ClubSession.held_at.desc()).all()
    return [_session_out(s) for s in sessions]

@app.post("/sessions")
async def create_session(
    body: SessionCreateRequest,
    db: Session = Depends(get_db),
    current: Player = Depends(require_club_member),
):
    if current.name.lower() != "wander":
        raise HTTPException(403, "Solo el admin puede gestionar sesiones")
    try:
        held_at = _parse_held_at(body.date, body.start_time)
    except ValueError:
        raise HTTPException(422, "Fecha u hora inválida")
    s = ClubSession(
        held_at=held_at,
        end_time=body.end_time or None,
        club_shelf_id=body.club_shelf_id,
        part_to_discuss=body.part_to_discuss or None,
        notes=body.notes or None,
        next_page=body.next_page if (body.next_page or 0) > 0 else None,
    )
    db.add(s)
    _apuntar_objetivo(db, s)
    db.commit()
    db.refresh(s)
    await _notify_luni("sessions", club_shelf_id=s.club_shelf_id)
    return _session_out(s)

@app.patch("/sessions/{session_id}")
async def update_session(
    session_id: int,
    body: SessionUpdateRequest,
    db: Session = Depends(get_db),
    current: Player = Depends(require_club_member),
):
    if current.name.lower() != "wander":
        raise HTTPException(403, "Solo el admin puede gestionar sesiones")
    s = db.query(ClubSession).filter(ClubSession.id == session_id).first()
    if not s:
        raise HTTPException(404, "Sesión no encontrada")
    if body.date is not None:
        try:
            s.held_at = _parse_held_at(body.date, body.start_time or s.held_at.strftime('%H:%M'))
        except ValueError:
            raise HTTPException(422, "Fecha u hora inválida")
    elif body.start_time is not None:
        try:
            date_str = s.held_at.strftime('%Y-%m-%d')
            s.held_at = _parse_held_at(date_str, body.start_time)
        except ValueError:
            raise HTTPException(422, "Hora inválida")
    if body.end_time        is not None: s.end_time        = body.end_time        or None
    if body.club_shelf_id   is not None: s.club_shelf_id   = body.club_shelf_id   or None
    if body.part_to_discuss is not None: s.part_to_discuss = body.part_to_discuss or None
    if body.notes           is not None: s.notes           = body.notes           or None
    # next_page se mira con model_fields_set y no con "is not None" como el
    # resto: en los demás campos "vaciar" es mandar cadena vacía, pero en un
    # número la única forma de decir "quita el objetivo" es mandar null, y eso
    # es indistinguible de "no lo toques" si solo se compara con None.
    if "next_page" in body.model_fields_set:
        s.next_page = body.next_page if (body.next_page or 0) > 0 else None
        _apuntar_objetivo(db, s)
    db.commit()
    db.refresh(s)
    await _notify_luni("sessions", club_shelf_id=s.club_shelf_id)
    return _session_out(s)

@app.delete("/sessions/{session_id}")
async def delete_session(
    session_id: int,
    db: Session = Depends(get_db),
    current: Player = Depends(require_club_member),
):
    if current.name.lower() != "wander":
        raise HTTPException(403, "Solo el admin puede gestionar sesiones")
    s = db.query(ClubSession).filter(ClubSession.id == session_id).first()
    if not s:
        raise HTTPException(404, "Sesión no encontrada")
    club_shelf_id = s.club_shelf_id
    db.delete(s)
    db.commit()
    await _notify_luni("sessions", club_shelf_id=club_shelf_id)
    return {"ok": True}


# ── Helpers ──────────────────────────────────────────────────────────────────

def _igual_en_estanteria(db, player_id: int, title: Optional[str], author: Optional[str]) -> Optional[PersonalShelf]:
    """La entrada de la estantería de este jugador con el MISMO libro que
    title/author, aunque sea otra edición: mismo título pelado (sin saga ni
    edición entre paréntesis, ver _core_title_key) y algún autor en común. Si
    solo uno de los dos tiene autor no se da por el mismo — con títulos
    genéricos ("Poesía completa") sería bloquear libros distintos."""
    clave = _core_title_key(title)
    if not clave:
        return None
    filas = (
        db.query(PersonalShelf, Book)
        .join(Book, Book.id == PersonalShelf.book_id)
        .filter(PersonalShelf.player_id == player_id)
        .all()
    )
    for entrada, libro in filas:
        if _core_title_key(libro.title) != clave:
            continue
        if (author and libro.author and _authors_overlap(author, libro.author)) or (not author and not libro.author):
            return entrada
    return None

async def _get_or_create_book(db, body: ShelfAddRequest) -> Book:
    if body.book_id:
        book = db.query(Book).filter(Book.id == body.book_id).first()
        if book:
            return book
    if body.open_lib_key:
        book = db.query(Book).filter(Book.open_lib_key == body.open_lib_key).first()
        if book:
            # Actualiza metadatos si ahora tenemos más info
            if body.num_pages and not book.num_pages: book.num_pages = body.num_pages
            if body.synopsis  and not book.synopsis:  book.synopsis  = body.synopsis
            if body.year      and not book.year:      book.year      = body.year
            if body.genre     and not book.genre:     book.genre     = body.genre
            if body.height_mm and not book.height_mm: book.height_mm = _altura_valida(body.height_mm)
            db.commit()
            return book
    elif body.isbn:
        # Lo de Google Books no trae obra de Open Library: el mismo ISBN con el
        # mismo título es el mismo libro. El ISBN solo no basta, hay fichas con
        # el de otra edición.
        for book in db.query(Book).filter(Book.isbn == body.isbn).all():
            if _core_title_key(book.title) == _core_title_key(body.title):
                return book
    book = Book(
        title=_clean_display_title(body.title), author=body.author,
        cover_url=await _cache_cover_url(body.cover_url), isbn=body.isbn,
        open_lib_key=body.open_lib_key,
        num_pages=body.num_pages, synopsis=body.synopsis,
        year=body.year, genre=body.genre,
        height_mm=_altura_valida(body.height_mm),
    )
    db.add(book)
    db.commit()
    db.refresh(book)
    return book

def _total_propio(valor: Optional[int], book: Optional[Book]) -> Optional[int]:
    """Las páginas de TU edición solo se guardan si de verdad son otras que
    las del catálogo. Igual que las del catálogo son "no tener total propio":
    la Puchi anterior rellenaba su campo con las del catálogo y las guardaba
    al salir de él aunque no se tocara nada, así que un simple toque las
    copiaba a tu copia; y si luego alguien corregía el catálogo, tu copia se
    quedaba con el número viejo (Vástago: 800 guardadas a mano "sin querer",
    274 de verdad). Sin total propio, manda siempre el del catálogo."""
    if not valor or valor <= 0:
        return None
    if book is not None and book.num_pages and valor == book.num_pages:
        return None
    return valor


def _book_out(b: Book) -> dict:
    return {
        "id":          b.id,
        "title":       b.title,
        "author":      b.author,
        "cover_url":   b.cover_url,
        "isbn":        b.isbn,
        "open_lib_key": b.open_lib_key,
        "num_pages":   b.num_pages,
        "synopsis":    b.synopsis,
        "year":        b.year,
        "genre":       b.genre,
        "spine_url":    b.spine_url,
        "spine_custom": b.spine_custom,
        "height_mm":    b.height_mm,
    }

def _player_out(p: Player) -> dict:
    return {
        "id":            p.id,
        "name":          p.name,
        "color":         p.color,
        "avatar_emoji":  p.avatar_emoji,
        "avatar_url":    p.avatar_url,
        "customization": p.customization,
        "club_member":   p.club_member,
        "extra_apps":    p.extra_apps or [],
    }

def _shelf_entry_out(e: PersonalShelf, hide_notes=False) -> dict:
    # La portada efectiva de ESTA copia: la que el jugador eligió para su
    # propia estantería si la hay, si no la del libro (catálogo compartido).
    book_out = _book_out(e.book)
    if e.cover_url:
        book_out["cover_url"] = e.cover_url
    # Mismo mecanismo que la portada: si este jugador subió su propio lomo,
    # es el que se enseña en SU estantería; el resto sigue viendo el del
    # libro (generado o subido por otro). spine_custom se fuerza a True aquí
    # porque una foto puesta a mano por ESTE jugador nunca es la generada
    # del libro, aunque el libro en sí tenga spine_custom=False — si no,
    # Lomos.jsx le pondría el título encima pensando que es un fondo
    # generado, sobre una foto de verdad.
    if e.spine_url:
        book_out["spine_url"] = e.spine_url
        book_out["spine_custom"] = True
    return {
        "id":          e.id,
        "player_id":   e.player_id,
        "book":        book_out,
        "own_cover_url": e.cover_url,
        "own_spine_url": e.spine_url,
        "status":      e.status,
        "times_read":         e.times_read,
        "progress":           e.progress,
        "current_page":       e.current_page,
        "custom_total_pages": e.custom_total_pages,
        "reading_format":      e.reading_format,
        "ereader_total_pages": e.ereader_total_pages,
        "listening":           bool(e.listening),
        "folder":             e.folder,
        "rating":             e.rating,
        # Mismo trato que las notas: lo que costó tu copia no es asunto de
        # quien mire tu estantería desde fuera.
        "price":       None if hide_notes else e.price,
        "notes":       None if hide_notes else e.notes,
        "started_at":  e.started_at.isoformat()  if e.started_at  else None,
        "finished_at": e.finished_at.isoformat()  if e.finished_at else None,
        "paused_at":   e.paused_at.isoformat() + "Z" if e.paused_at else None,
        "paused_days": e.paused_days or 0,
        "sort_order":  e.sort_order,
        "added_at":    e.added_at.isoformat() if e.added_at else None,
        "origin":      e.origin,
    }

def _club_book_out(e: ClubShelf) -> dict:
    """El libro tal como se ve en el club: con la portada, el lomo y el alto
    que haya puesto el admin para el club si los hay, si no los del libro. Mismo
    mecanismo (y mismo spine_custom forzado) que _shelf_entry_out con una
    copia personal."""
    book_out = _book_out(e.book)
    if e.cover_url:
        book_out["cover_url"] = e.cover_url
    if e.spine_url:
        book_out["spine_url"] = e.spine_url
        book_out["spine_custom"] = True
    elif (e.cover_url or e.height_mm) and not e.book.spine_custom:
        # Sin foto de lomo elegida para el club, pero con portada o tamaño
        # propios: el lomo GENERADO del libro sale de la portada y el tamaño
        # del libro, no de los del club. Se quita, y la balda lo dibuja en
        # vivo con los del club (lo que Lomos.jsx hace con cualquier libro
        # sin lomo generado). Una foto de verdad del libro (spine_custom) sí
        # se queda: esa no sale de ninguna portada.
        book_out["spine_url"] = None
    if e.height_mm:
        book_out["height_mm"] = e.height_mm
    return book_out

def _club_entry_out(e: ClubShelf, current_player_id: int = None) -> dict:
    revealed_votes = [v for v in e.votes if v.revealed]
    avg_votes = round(sum(v.rating for v in revealed_votes) / len(revealed_votes), 2) if revealed_votes else None
    my_log = next((l for l in e.reading_logs if l.player_id == current_player_id), None) if current_player_id else None
    return {
        "id":           e.id,
        "book":         _club_book_out(e),
        "own_cover_url": e.cover_url,
        "own_spine_url": e.spine_url,
        "own_height_mm": e.height_mm,
        "status":       e.status,
        "proposed_by":  _player_out(e.proposer) if e.proposer else None,
        "activated_at": e.activated_at.isoformat() if e.activated_at else None,
        "read_date":    e.read_date.isoformat()    if e.read_date    else None,
        "club_notes":   e.club_notes,
        # Hasta dónde hay que leer para la próxima quedada. Es del libro y no
        # de ninguna sesión: hace falta desde que se estrena el libro, cuando
        # todavía no hay ninguna quedada a la que engancharlo.
        "next_page":     e.next_page,
        # Y cuándo es esa próxima quedada, si ya está puesta, para completar la
        # frase ("para la próxima, dom 21 sep: hasta la pág. 250").
        "next_session":  _proxima_sesion(e),
        "avg_rating":    avg_votes,
        "vote_count":    len(revealed_votes),
        "session_count": len(e.sessions),
        "my_log":        _club_log_out(my_log),
        "added_at":      e.added_at.isoformat()     if e.added_at     else None,
    }

def _proxima_sesion(e: ClubShelf) -> dict | None:
    """La sesión de hoy o la siguiente que haya. Las de días pasados no cuentan:
    lo que se quiere saber es para cuándo hay que llevar leída la página."""
    hoy = datetime.now(timezone.utc).date()
    futuras = sorted(
        (s for s in e.sessions if s.held_at and s.held_at.date() >= hoy),
        key=lambda s: s.held_at,
    )
    if not futuras:
        return None
    s = futuras[0]
    return {
        "id":         s.id,
        "date":       s.held_at.strftime('%Y-%m-%d'),
        "start_time": s.held_at.strftime('%H:%M'),
    }


def _club_log_out(log: ClubReadingLog) -> dict | None:
    if not log:
        return None
    return {
        "id":           log.id,
        "started_at":   log.started_at.isoformat()  if log.started_at  else None,
        "finished_at":  log.finished_at.isoformat() if log.finished_at else None,
        "rating":       log.rating,
        "notes":        log.notes,
        "updated_at":   log.updated_at.isoformat(),
    }

def _message_out(m: Message) -> dict:
    return {
        "id":              m.id,
        "channel_id":      m.channel_id,
        "player_id":       m.player_id,
        "player_name":     m.player.name  if m.player else "[eliminado]",
        "player_color":    m.player.color if m.player else "#6b7280",
        "player_emoji":    m.player.avatar_emoji if m.player else "👻",
        "player_avatar_url": m.player.avatar_url if m.player else None,
        "content":         m.content,
        "created_at":      m.created_at.isoformat(),
    }


# ── Canales ──────────────────────────────────────────────────────────────────

@app.get("/channels")
def get_channels(db: Session = Depends(get_db), current: Player = Depends(get_current_player)):
    memberships = db.query(ChannelMember).filter(ChannelMember.player_id == current.id).all()
    result = []
    for m in memberships:
        ch = m.channel
        extra = {}
        if ch.type == "dm":
            other = db.query(ChannelMember).filter(
                ChannelMember.channel_id == ch.id,
                ChannelMember.player_id  != current.id,
            ).first()
            if other:
                extra["other_player"] = _player_out(other.player)
        last_msg = (
            db.query(Message)
            .filter(Message.channel_id == ch.id)
            .order_by(Message.created_at.desc())
            .first()
        )
        result.append({
            "id": ch.id, "name": ch.name, "type": ch.type,
            "last_message_at": last_msg.created_at.isoformat() + "Z" if last_msg else None,
            "last_read_at":    m.last_read_at.isoformat() + "Z" if m.last_read_at else None,
            **extra,
        })
    return result

@app.get("/channels/{channel_id}/messages")
def get_channel_messages(
    channel_id: int, limit: int = 60,
    db: Session = Depends(get_db), current: Player = Depends(get_current_player)
):
    member = db.query(ChannelMember).filter_by(channel_id=channel_id, player_id=current.id).first()
    if not member:
        raise HTTPException(403, "No eres miembro de este canal")
    msgs = (
        db.query(Message)
        .filter(Message.channel_id == channel_id)
        .order_by(Message.created_at.desc())
        .limit(limit)
        .all()
    )
    return [_message_out(m) for m in reversed(msgs)]

@app.post("/channels/dm/{other_id}")
def get_or_create_dm(
    other_id: int, db: Session = Depends(get_db), current: Player = Depends(require_club_member)
):
    other = db.query(Player).filter(Player.id == other_id).first()
    if not other or not other.club_member:
        raise HTTPException(404, "Jugador no encontrado")
    # Buscar canal DM existente
    my_dms = (
        db.query(ChannelMember)
        .join(Channel)
        .filter(ChannelMember.player_id == current.id, Channel.type == "dm")
        .all()
    )
    for m in my_dms:
        partner = db.query(ChannelMember).filter_by(
            channel_id=m.channel_id, player_id=other_id
        ).first()
        if partner:
            return {"id": m.channel_id}
    # Crear nuevo DM
    ch = Channel(name=f"dm_{min(current.id, other_id)}_{max(current.id, other_id)}", type="dm")
    db.add(ch)
    db.flush()
    db.add(ChannelMember(channel_id=ch.id, player_id=current.id))
    db.add(ChannelMember(channel_id=ch.id, player_id=other_id))
    db.commit()
    return {"id": ch.id}


# ── WebSocket ────────────────────────────────────────────────────────────────

@app.websocket("/ws")
async def websocket_endpoint(ws: WebSocket, token: str = Query(...), device_id: Optional[str] = Query(None)):
    # Autenticar
    try:
        payload   = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        player_id = int(payload["sub"])
    except (JWTError, KeyError, ValueError):
        await ws.close(code=1008)
        return
    # Si el frontend no manda device_id (build en caché durante un despliegue,
    # p.ej.) se genera uno de usar y tirar en vez de rechazar la conexión —
    # ese dispositivo simplemente no participa bien en el ring-en-todos-lados/
    # enrutado por dispositivo de las llamadas 1-a-1, pero todo lo demás
    # (presencia, chat) funciona igual.
    device_id = device_id or str(uuid.uuid4())

    db = SessionLocal()
    try:
        player = db.query(Player).filter(Player.id == player_id).first()
        if not player:
            await ws.close(code=1008)
            return
        # Pendientes/rechazados nunca se conectan (no tienen ni sesión válida,
        # ver /auth/login). Los aprobados SIN club_member sí se dejan conectar
        # ahora (antes se bloqueaban aquí igual que pendientes/rechazados) —
        # es la única forma de que reciban en caliente el luni_update
        # scope="players" cuando el admin les da acceso al club, sin tener
        # que recargar la página. No hace falta filtrar presencia/chat/llamada
        # aparte: chat usa channel_members (limpiado abajo al quitar
        # club_member) y las llamadas grupales usan _general_member_ids —
        # ambos ya exigen membership real, no basta con tener el socket abierto.
        if player.status != "approved":
            await ws.close(code=1008)
            return

        await manager.connect(player_id, device_id, ws)
        # Anunciar presencia
        await manager.broadcast({"type": "presence", "online": manager.online_ids})
        # Si hay una llamada grupal en curso, que quien se acaba de conectar la vea de inmediato
        if general_call["participants"]:
            await manager.send_to_players([player_id], _general_call_state())
        # Si este jugador ya tiene una llamada 1-a-1 activa en OTRO de sus
        # dispositivos, que este se entere (para poder ofrecerle "moverla
        # aquí") — salvo que el que se acaba de conectar sea justo ese mismo
        # dispositivo (reconexión del que ya la tenía).
        elsewhere = _call_elsewhere_msg(player_id)
        if elsewhere and active_1to1_calls.get(player_id, {}).get("device") != device_id:
            await manager.send_to_device(player_id, device_id, elsewhere)

        while True:
            # Soltar la conexión a la BBDD mientras se espera el siguiente
            # mensaje (#110). La sesión de arriba se queda abierta toda la vida
            # del socket, y una sesión que ya ha consultado algo retiene su
            # conexión hasta que acaba la transacción: con 15 sockets abiertos
            # (5 + 10 del pool) el backend entero se quedaba sin conexiones y
            # dejaba de responder. Con esto, un socket quieto no retiene
            # ninguna; cada mensaje que necesita la BBDD coge una y la suelta
            # aquí, en la siguiente vuelta (también tras un `continue`). No
            # deshace nada: lo que escribe (mensajes, leídos) ya hace su commit.
            db.rollback()
            data = await ws.receive_json()
            msg_type = data.get("type")

            if msg_type in ("call_offer", "call_answer", "call_ice", "call_reject", "call_end", "call_media"):
                # Llamada 1-a-1: mientras no se sepa a qué dispositivo
                # concreto del otro jugador va dirigido esto (aún no ha
                # contestado nadie), se manda a TODOS sus dispositivos para
                # que suene en cualquiera — igual que un teléfono normal.
                # `target_device`, una vez se conoce (lo trae el primer
                # `call_answer`/`call_offer` recibido, ver `from_device`
                # abajo), hace que vaya solo a ese dispositivo concreto, ya
                # sin sonar en el resto.
                target_id     = int(data.get("target_id", 0))
                target_device = data.get("target_device")
                if target_id:
                    payload_out = {**data, "from_player": _player_out(player), "from_device": device_id}
                    if target_device:
                        await manager.send_to_device(target_id, target_device, payload_out)
                    else:
                        await manager.send_to_players([target_id], payload_out)

                    # Al aceptar o rechazar una llamada entrante desde ESTE
                    # dispositivo, que los demás dispositivos propios (donde
                    # también estaba sonando) dejen de mostrarla — sin esto,
                    # seguirían sonando indefinidamente aunque ya se hubiera
                    # contestado en otro sitio.
                    if msg_type in ("call_answer", "call_reject"):
                        for other_device in manager.devices_of(player_id):
                            if other_device != device_id:
                                await manager.send_to_device(player_id, other_device, {"type": "call_handled_elsewhere"})

                    # La llamada pasa a activa — recordar qué dispositivo de
                    # cada uno la tiene (para poder avisar de "llamada activa
                    # en otro dispositivo" y permitir "moverla aquí" luego).
                    if msg_type == "call_answer":
                        target_player = db.query(Player).filter(Player.id == target_id).first()
                        if target_player:
                            call_type = data.get("callType") or "video"
                            active_1to1_calls[player_id] = {
                                "device": device_id, "peer_id": target_id,
                                "peer_device": target_device or "", "peer_out": _player_out(target_player),
                                "call_type": call_type,
                            }
                            active_1to1_calls[target_id] = {
                                "device": target_device or "", "peer_id": player_id,
                                "peer_device": device_id, "peer_out": _player_out(player),
                                "call_type": call_type,
                            }
                            # Avisar YA a cualquier otro dispositivo de los
                            # dos jugadores (no solo al conectarse más tarde)
                            # de que hay una llamada activa, para que puedan
                            # ofrecer "moverla aquí" desde el primer momento.
                            for other_device in manager.devices_of(player_id):
                                if other_device != device_id:
                                    await manager.send_to_device(player_id, other_device, _call_elsewhere_msg(player_id))
                            if target_device:
                                for other_device in manager.devices_of(target_id):
                                    if other_device != target_device:
                                        await manager.send_to_device(target_id, other_device, _call_elsewhere_msg(target_id))

                    # Cuelgue de verdad (no un simple rechazo de un aviso que
                    # ni había llegado a activo) — limpiar el estado y avisar
                    # a TODOS los dispositivos de los dos jugadores para que
                    # se quite cualquier "llamada activa en otro dispositivo"
                    # que pudiera quedar puesta.
                    if msg_type in ("call_end", "call_reject"):
                        my_state = active_1to1_calls.pop(player_id, None)
                        other_id = (my_state["peer_id"] if my_state else target_id) or None
                        if other_id:
                            active_1to1_calls.pop(other_id, None)
                        clear_msg = {"type": "call_active_elsewhere", "active": False}
                        await manager.send_to_players([player_id], clear_msg)
                        if other_id:
                            await manager.send_to_players([other_id], clear_msg)

            elif msg_type == "call_move_here":
                # Traer aquí la llamada 1-a-1 activa que este jugador tiene
                # en otro de sus dispositivos — no es un traspaso real de
                # WebRTC (no existe tal cosa): se cuelga sin avisar al
                # interlocutor en el dispositivo viejo, y este dispositivo
                # inicia una oferta nueva marcada "resume" para que, del lado
                # del interlocutor, no suene como una llamada entrante nueva.
                state = active_1to1_calls.get(player_id)
                if state:
                    old_device = state["device"]
                    if old_device and old_device != device_id:
                        await manager.send_to_device(player_id, old_device, {"type": "call_taken_over"})
                    active_1to1_calls[player_id]["device"] = device_id
                    peer_id = state["peer_id"]
                    if peer_id in active_1to1_calls:
                        active_1to1_calls[peer_id]["peer_device"] = device_id
                    if old_device and old_device != device_id:
                        # Al que la tenía antes, que sepa que sigue existiendo
                        # (solo movida) y pueda volver a traérsela si quiere.
                        await manager.send_to_device(player_id, old_device, _call_elsewhere_msg(player_id))
                    await manager.send_to_device(player_id, device_id, {
                        "type": "call_move_here_ack",
                        "peer": state["peer_out"],
                        "peerDevice": state["peer_device"],
                        "callType": state["call_type"],
                    })

            elif msg_type in ("group_call_offer", "group_call_answer", "group_call_ice"):
                target_id = int(data.get("target_id", 0))
                if target_id:
                    await manager.send_to_players([target_id], {
                        **data,
                        "from_player": _player_out(player),
                    })

            elif msg_type == "group_call_join":
                call_type = data.get("callType", "video")
                member_ids = _general_member_ids(db)
                if player_id not in member_ids:
                    continue
                existing_ids = [pid for pid in general_call["participants"] if pid != player_id]
                is_first = len(general_call["participants"]) == 0

                if is_first:
                    general_call["call_type"] = call_type
                general_call["participants"].add(player_id)
                if len(general_call["participants"]) >= 2:
                    general_call["active"] = True

                # Al que se une, decirle quién está ya dentro para que inicie el mesh con ellos
                await manager.send_to_players([player_id], {
                    "type": "group_call_peers",
                    "peerIds": existing_ids,
                    "callType": general_call["call_type"],
                })

                # Llamar a todo el club conectado, solo cuando la llamada arranca de cero
                if is_first:
                    ring_targets = [pid for pid in member_ids if pid != player_id]
                    await manager.send_to_players(ring_targets, {
                        "type": "group_call_ring",
                        "from_player": _player_out(player),
                        "callType": call_type,
                    })

                await manager.send_to_players(member_ids, _general_call_state())

            elif msg_type == "group_call_leave":
                general_call["participants"].discard(player_id)
                if not general_call["participants"]:
                    general_call["active"] = False
                member_ids = _general_member_ids(db)
                await manager.send_to_players(member_ids, _general_call_state())

            elif msg_type == "group_call_media":
                peers = [pid for pid in general_call["participants"] if pid != player_id]
                await manager.send_to_players(peers, {
                    **data,
                    "from_player": _player_out(player),
                })

            elif msg_type == "message":
                channel_id = int(data.get("channel_id", 0))
                content    = str(data.get("content", "")).strip()
                if not content or not channel_id:
                    continue
                member = db.query(ChannelMember).filter_by(
                    channel_id=channel_id, player_id=player_id
                ).first()
                if not member:
                    continue
                msg = Message(channel_id=channel_id, player_id=player_id, content=content)
                db.add(msg)
                db.commit()
                db.refresh(msg)

                member_ids = [
                    m.player_id for m in
                    db.query(ChannelMember).filter_by(channel_id=channel_id).all()
                ]
                await manager.send_to_players(member_ids, {
                    "type":    "message",
                    **_message_out(msg),
                })

            elif msg_type == "mark_read":
                channel_id = int(data.get("channel_id", 0))
                member = db.query(ChannelMember).filter_by(
                    channel_id=channel_id, player_id=player_id
                ).first()
                if not member:
                    continue
                member.last_read_at = datetime.now(timezone.utc)
                db.commit()

    except (WebSocketDisconnect, Exception):
        pass
    finally:
        await manager.disconnect(player_id, device_id, ws)
        await manager.broadcast({"type": "presence", "online": manager.online_ids})
        # Solo se saca de la llamada grupal si este era su ÚLTIMO dispositivo
        # conectado — con varios dispositivos ya soportados, cerrar uno
        # cualquiera (p.ej. mirar el móvil un momento estando en la llamada
        # grupal desde el PC) no debe echarle de una llamada que sigue
        # teniendo abierta en otro sitio.
        if player_id not in manager.online_ids and player_id in general_call["participants"]:
            general_call["participants"].discard(player_id)
            if not general_call["participants"]:
                general_call["active"] = False
            await manager.send_to_players(_general_member_ids(db), _general_call_state())
        # Si el dispositivo que se acaba de desconectar era justo el que
        # tenía la llamada 1-a-1 activa (se cerró la pestaña, se cayó la red
        # y no reconectó a tiempo...) sin haber mandado call_end, el estado
        # se quedaría huérfano para siempre si no se limpia aquí también.
        my_state = active_1to1_calls.get(player_id)
        if my_state and my_state["device"] == device_id:
            active_1to1_calls.pop(player_id, None)
            peer_id = my_state["peer_id"]
            active_1to1_calls.pop(peer_id, None)
            clear_msg = {"type": "call_active_elsewhere", "active": False}
            await manager.send_to_players([player_id, peer_id], clear_msg)
        db.close()

"""Prepara un EPUB para leerlo en la app (ver epubs.py).

Se queda con lo que hace falta y nada más: el texto con sus etiquetas de
siempre, las clases, los estilos sin nada que salga del libro, el índice y, si
la trae, la numeración de páginas de la edición en papel. Los EPUB vienen de
cualquier sitio: aquí no pasa ni un script, ni un enlace de fuera, ni un estilo
que pida nada a la red.

Las posiciones son (documento, carácter): el carácter cuenta sobre el texto del
documento ya limpio, en unidades UTF-16, que es como lo cuenta el navegador.
"""
import html
import posixpath
import re
import unicodedata
import zipfile
from html.entities import name2codepoint
from io import BytesIO
from typing import Optional
from urllib.parse import unquote

from lxml import etree
from lxml import html as lhtml

# Si cambia lo que sale de aquí, se sube: los ya preparados se rehacen solos.
VERSION = 1

MAX_DESCOMPRIMIDO = 400 * 1024 * 1024
MAX_ARCHIVOS = 8000
MAX_DOCUMENTO = 20 * 1024 * 1024
IMAGENES = {"image/jpeg": "jpg", "image/png": "png", "image/gif": "gif", "image/webp": "webp", "image/svg+xml": "svg"}


class EpubMalo(ValueError):
    """Con un mensaje que se le puede enseñar a quien lo sube."""


_ETIQUETAS = set(
    "p div section article aside header footer main nav figure figcaption blockquote pre hr br h1 h2 h3 h4 h5 h6 "
    "ul ol li dl dt dd table caption colgroup col thead tbody tfoot tr td th span a em strong i b u s small big sub "
    "sup cite q dfn abbr code kbd samp var mark del ins time bdi bdo ruby rb rt rp wbr img center tt strike font address".split()
)
_VACIAS = {"br", "hr", "img", "col", "wbr"}
# Lo que se va entero, con lo que lleve dentro.
_FUERA = set("script style head title iframe object embed audio video form input button select textarea template noscript link meta base canvas math".split())
_ATRIBUTOS = {"class", "id", "lang", "dir", "alt", "colspan", "rowspan", "start", "value"}
_OPF = "{http://www.idpf.org/2007/ops}type"
_XLINK = "{http://www.w3.org/1999/xlink}href"


def largo(s: str) -> int:
    """Cuánto mide para el navegador."""
    return len(s) + sum(1 for c in s if ord(c) > 0xFFFF)


def _nombre(el) -> str:
    return etree.QName(el).localname.lower() if isinstance(el.tag, str) else ""


def _xml(datos: bytes):
    """Un XML del EPUB. Sin DTD ni entidades externas; las de HTML (&nbsp;…),
    que sin la DTD no existen, se cambian antes por su carácter."""
    if datos[:2] in (b"\xff\xfe", b"\xfe\xff"):
        texto = datos.decode("utf-16", "replace")
    else:
        m = re.search(rb"encoding=[\"']([\w.-]+)[\"']", datos[:200])
        try:
            texto = datos.decode(m.group(1).decode() if m else "utf-8", "replace")
        except LookupError:
            texto = datos.decode("utf-8", "replace")
    texto = texto.lstrip("\ufeff \r\n\t")
    texto = re.sub(r"^<\?xml[^>]*\?>", "", texto)
    # Con su DTD, un archivo puede traer entidades propias que se multiplican.
    texto = re.sub(r"<!DOCTYPE[^>\[]*(\[.*?\]\s*)?>", "", texto, count=1, flags=re.S | re.I)
    texto = re.sub(
        r"&([A-Za-z][A-Za-z0-9]*);",
        lambda m: m.group(0) if m.group(1) in ("amp", "lt", "gt", "quot", "apos")
        else chr(name2codepoint[m.group(1)]) if m.group(1) in name2codepoint else "",
        texto)
    limpio = re.sub(r"[\x00-\x08\x0b\x0c\x0e-\x1f]", "", texto)
    lector = etree.XMLParser(recover=True, resolve_entities=False, no_network=True, huge_tree=True)
    return etree.fromstring(limpio.encode("utf-8"), lector), limpio


def _resolver(base: str, href: str) -> tuple[str, str]:
    """(archivo, ancla) de un enlace de dentro del EPUB."""
    ruta, _, ancla = href.partition("#")
    ruta = unquote(ruta)
    return (posixpath.normpath(posixpath.join(posixpath.dirname(base), ruta)) if ruta else base), unquote(ancla)


# ─── Estilos ─────────────────────────────────────────────────────────────────

# Lo que se respeta del libro. Los colores los pone el lector (claro, sepia,
# oscuro) y el interlineado, quien lee.
_PROPIEDADES = re.compile(
    r"^(text-(align|align-last|indent|transform|decoration|decoration-line)|font-(size|style|weight|variant|variant-caps|family)|"
    r"margin(-\w+)?|padding(-\w+)?|border(-\w+)*|float|clear|display|vertical-align|letter-spacing|word-spacing|white-space|"
    r"width|height|max-width|max-height|min-width|list-style(-type)?|page-break-\w+|break-\w+|hyphens|-webkit-hyphens|-epub-hyphens)$")


def _declaraciones(cuerpo: str) -> str:
    salen = []
    for d in cuerpo.split(";"):
        prop, sep, valor = d.partition(":")
        prop, valor = prop.strip().lower(), valor.strip()
        if not sep or not valor or not _PROPIEDADES.match(prop):
            continue
        if re.search(r"url\s*\(|expression|javascript|[<>{}\\@]|var\s*\(", valor, re.I):
            continue
        if prop == "font-size":
            # A tamaño fijo no crecería con la letra que se elige.
            m = re.fullmatch(r"([\d.]+)(px|pt)(\s*!important)?", valor, re.I)
            if m:
                valor = f"{round(float(m.group(1)) / (16 if m.group(2).lower() == 'px' else 12), 3)}em"
        if prop == "display" and not re.match(r"(none|block|inline|inline-block|table[\w-]*|list-item)\b", valor, re.I):
            continue
        if prop == "-epub-hyphens":
            prop = "hyphens"
        salen.append(f"{prop}:{valor}")
    return ";".join(salen)


def _sin_bloques(css: str, arroba: str) -> str:
    """Quita los bloques @… enteros, con sus llaves de dentro."""
    sale, i = [], 0
    for m in re.finditer(arroba, css, re.I):
        if m.start() < i:
            continue
        sale.append(css[i:m.start()])
        j, hondo = m.end(), 0
        while j < len(css):
            c = css[j]
            if c == ";" and not hondo:
                j += 1
                break
            if c == "{":
                hondo += 1
            elif c == "}":
                hondo -= 1
                if hondo <= 0:
                    j += 1
                    break
            j += 1
        i = j
    sale.append(css[i:])
    return "".join(sale)


def limpiar_css(css: str) -> str:
    css = re.sub(r"/\*.*?\*/|<!--|-->", "", css, flags=re.S)
    css = _sin_bloques(css, r"@[\w-]+")
    reglas = []
    for m in re.finditer(r"([^{}]+)\{([^{}]*)\}", css):
        selector = re.sub(r"\s+", " ", m.group(1)).strip()
        if not selector or re.search(r"[<\\@;]|:host|::slotted", selector):
            continue
        # No hay <html> ni <body>: su sitio lo ocupa la caja del documento.
        selector = re.sub(r"(?<![\w.#-])(html|body)(?![\w-])", ".doc", selector, flags=re.I)
        cuerpo = _declaraciones(m.group(2))
        if cuerpo:
            reglas.append(f"{selector}{{{cuerpo}}}")
    return "\n".join(reglas)


# ─── Documentos ──────────────────────────────────────────────────────────────

class _Documento:
    def __init__(self, ruta: str, orden: dict, imagenes: dict):
        self.ruta, self.orden, self.imagenes = ruta, orden, imagenes
        self.sale, self.texto, self.n = [], [], 0
        self.ids, self.paginas = {}, []

    def escribir(self, s):
        if not s:
            return
        # El navegador junta los \r\n al leer el HTML.
        s = s.replace("\r\n", "\n").replace("\r", "\n")
        self.sale.append(html.escape(s, quote=False))
        self.texto.append(s)
        self.n += largo(s)

    def imagen(self, el, href):
        ruta, _ = _resolver(self.ruta, href or "")
        if ruta not in self.imagenes:
            return
        alt = html.escape(el.get("alt") or "", quote=True)
        clase = html.escape(el.get("class") or "", quote=True)
        estilo = html.escape(_declaraciones(el.get("style") or ""), quote=True)
        self.sale.append(f'<img data-res="{html.escape(ruta, quote=True)}" alt="{alt}" class="{clase}" style="{estilo}">')

    def dentro(self, el, pre=False):
        self.escribir(el.text)
        for hijo in el:
            self.nodo(hijo)
            self.escribir(hijo.tail)

    def nodo(self, el):
        nombre = _nombre(el)
        if not nombre or nombre in _FUERA:
            return
        if nombre == "svg":
            # Las portadas suelen ir como una imagen dentro de un SVG.
            for x in el.iter():
                if _nombre(x) == "image":
                    self.imagen(x, x.get(_XLINK) or x.get("href"))
            return
        ide = el.get("id") or (el.get("name") if nombre == "a" else None)
        if ide:
            self.ids.setdefault(ide, self.n)
        tipo = f"{el.get(_OPF) or el.get('epub:type') or ''} {el.get('role') or ''}"
        if "pagebreak" in tipo:
            self.paginas.append((el.get("title") or el.get("aria-label") or "".join(el.itertext()), self.n))
            return
        if nombre == "img":
            return self.imagen(el, el.get("src"))
        if nombre not in _ETIQUETAS:
            return self.dentro(el)
        atributos = []
        for k, v in el.attrib.items():
            k = k.rsplit("}", 1)[-1].lower()
            if k in _ATRIBUTOS and not (k == "id" and not v):
                atributos.append(f' {k}="{html.escape(v, quote=True)}"')
            elif k == "style":
                d = _declaraciones(v)
                if d:
                    atributos.append(f' style="{html.escape(d, quote=True)}"')
        if nombre == "a" and el.get("href") and not re.match(r"[a-z][a-z0-9+.-]*:|//", el.get("href").strip(), re.I):
            ruta, ancla = _resolver(self.ruta, el.get("href").strip())
            if ruta in self.orden:
                atributos.append(f' data-doc="{self.orden[ruta]}" data-ancla="{html.escape(ancla, quote=True)}"')
        self.sale.append(f"<{nombre}{''.join(atributos)}>")
        if nombre in _VACIAS:
            return
        # Tras <pre>, el navegador se come el primer salto de línea.
        if nombre == "pre" and (el.text or "").startswith("\n"):
            self.sale.append("\n")
        self.dentro(el)
        self.sale.append(f"</{nombre}>")


def _numero(etiqueta: str):
    e = (etiqueta or "").strip()
    return int(e) if re.fullmatch(r"\d{1,5}", e) else None


def preparar(datos: bytes) -> dict:
    """Todo lo que necesita el lector, listo para guardarse como JSON."""
    try:
        z = zipfile.ZipFile(BytesIO(datos))
    except zipfile.BadZipFile:
        raise EpubMalo("Eso no parece un EPUB")
    infos = z.infolist()
    if len(infos) > MAX_ARCHIVOS or sum(i.file_size for i in infos) > MAX_DESCOMPRIMIDO:
        raise EpubMalo("El EPUB es demasiado grande")
    hay = {i.filename: i for i in infos}

    def leer(ruta):
        if ruta not in hay:
            return None
        if hay[ruta].file_size > MAX_DOCUMENTO:
            raise EpubMalo("El EPUB trae un capítulo demasiado grande")
        return z.read(ruta)

    contenedor = leer("META-INF/container.xml")
    if not contenedor:
        raise EpubMalo("Eso no parece un EPUB")
    raiz, _ = _xml(contenedor)
    opf = next((unquote(x.get("full-path") or "") for x in (raiz.iter() if raiz is not None else []) if _nombre(x) == "rootfile"), None)
    if not opf or opf not in hay:
        raise EpubMalo("Al EPUB le falta el índice de archivos")
    paquete, _ = _xml(leer(opf))

    manifiesto, titulo, autor, espina, ncx, nav = {}, None, None, [], None, None
    for x in paquete.iter():
        n = _nombre(x)
        if n == "item" and x.get("href"):
            ruta, _ = _resolver(opf, x.get("href"))
            manifiesto[x.get("id")] = (ruta, (x.get("media-type") or "").lower())
            if "nav" in (x.get("properties") or "").split():
                nav = ruta
        elif n == "title" and titulo is None:
            titulo = (x.text or "").strip() or None
        elif n == "creator" and autor is None:
            autor = (x.text or "").strip() or None
        elif n == "spine":
            ncx = x.get("toc")
        elif n == "itemref":
            espina.append(x.get("idref"))
    rutas = []
    for i in espina:
        ruta = manifiesto.get(i, (None,))[0]
        if ruta in hay and ruta not in rutas:
            rutas.append(ruta)
    if not rutas:
        raise EpubMalo("No se ha encontrado texto en el EPUB")

    # Con candado (DRM) el texto viene cifrado. Solo las letras, no: es normal.
    cifrado = leer("META-INF/encryption.xml")
    if cifrado:
        r, _ = _xml(cifrado)
        cifrados = {unquote(x.get("URI") or "") for x in (r.iter() if r is not None else []) if _nombre(x) == "cipherreference"}
        if cifrados & set(rutas):
            raise EpubMalo("Este EPUB lleva protección anticopia (DRM) y no se puede abrir")

    imagenes = {r: t for r, t in manifiesto.values() if t in IMAGENES and r in hay}
    orden = {r: i for i, r in enumerate(rutas)}
    css, docs, ids, pagebreaks, desde = {}, [], [], [], 0
    for ruta in rutas:
        arbol, texto = _xml(leer(ruta))
        cuerpo = next((x for x in arbol.iter() if _nombre(x) == "body"), None) if arbol is not None else None
        if cuerpo is None:
            try:
                arbol = lhtml.document_fromstring(texto)
                cuerpo = arbol.find("body")
            except Exception:
                cuerpo = None
        d = _Documento(ruta, orden, imagenes)
        estilos, clase, lengua = [], "", None
        if cuerpo is not None:
            for x in arbol.iter():
                n = _nombre(x)
                if n == "link" and "stylesheet" in (x.get("rel") or "").lower() and x.get("href"):
                    hoja, _ = _resolver(ruta, x.get("href"))
                    if hoja in hay:
                        if hoja not in css:
                            css[hoja] = limpiar_css(leer(hoja).decode("utf-8", "replace"))
                        estilos.append(css[hoja])
                elif n == "style":
                    estilos.append(limpiar_css("".join(x.itertext())))
            clase = cuerpo.get("class") or ""
            lengua = arbol.get("lang") or arbol.get("{http://www.w3.org/XML/1998/namespace}lang")
            if cuerpo.get("id"):
                d.ids[cuerpo.get("id")] = 0
            d.dentro(cuerpo)
        docs.append({"html": "".join(d.sale), "texto": "".join(d.texto), "css": "\n".join(s for s in estilos if s),
                     "clase": clase, "lengua": lengua, "largo": d.n, "desde": desde})
        ids.append(d.ids)
        pagebreaks += [(_numero(e), desde + n) for e, n in d.paginas]
        desde += d.n
    if sum(1 for d in docs for c in d["texto"] if not c.isspace()) < 200:
        raise EpubMalo("El EPUB no trae texto que se pueda leer (¿son solo imágenes?)")

    def sitio(base, href):
        ruta, ancla = _resolver(base, href or "")
        if ruta not in orden:
            return None
        i = orden[ruta]
        return i, ids[i].get(ancla, 0) if ancla else 0

    indice, lista = [], []
    if nav and nav in hay:
        arbol, _ = _xml(leer(nav))

        def recorrer(ol, nivel, en):
            for li in ol:
                if _nombre(li) != "li":
                    continue
                for h in li:
                    if _nombre(h) in ("a", "span"):
                        s = sitio(nav, h.get("href")) if h.get("href") else None
                        t = re.sub(r"\s+", " ", "".join(h.itertext())).strip()
                        if s and t:
                            en.append((t, *s, nivel))
                    elif _nombre(h) == "ol":
                        recorrer(h, nivel + 1, en)

        for x in (arbol.iter() if arbol is not None else []):
            if _nombre(x) == "nav":
                tipo = x.get(_OPF) or x.get("role") or ""
                destino = indice if "toc" in tipo and not indice else lista if "page" in tipo else None
                if destino is not None:
                    for ol in x:
                        if _nombre(ol) == "ol":
                            recorrer(ol, 0, destino)
    ruta_ncx = manifiesto.get(ncx, (None,))[0] or next((r for r, t in manifiesto.values() if t == "application/x-dtbncx+xml"), None)
    if ruta_ncx in hay and (not indice or not lista):
        arbol, _ = _xml(leer(ruta_ncx))
        suyo = []

        def punto(x, nivel, en):
            t = next(("".join(y.itertext()) for y in x if _nombre(y) == "navlabel"), "")
            s = sitio(ruta_ncx, next((y.get("src") for y in x if _nombre(y) == "content"), None))
            t = re.sub(r"\s+", " ", t).strip()
            if s and t:
                en.append((t, *s, nivel))
            for y in x:
                if _nombre(y) == "navpoint":
                    punto(y, nivel + 1, en)

        for x in (arbol.iter() if arbol is not None else []):
            if _nombre(x) == "navmap":
                for y in x:
                    if _nombre(y) == "navpoint":
                        punto(y, 0, suyo)
            elif _nombre(x) == "pagetarget" and not lista:
                punto(x, 0, pag := [])
                if pag:
                    pagebreaks.append((_numero(x.get("value") or pag[0][0]), docs[pag[0][1]]["desde"] + pag[0][2]))
        indice = indice or suyo

    if lista:
        pagebreaks = [(_numero(t), docs[d]["desde"] + c) for t, d, c, _ in lista]
    return {
        "version": VERSION, "title": titulo, "author": autor, "opf": opf, "total": desde,
        "docs": docs, "imagenes": imagenes, "anclas": ids,
        "indice": [{"t": t[:200], "doc": d, "car": c, "nivel": min(n, 3)} for t, d, c, n in indice],
        "paginas": _paginas_de_papel(pagebreaks),
    }


def _paginas_de_papel(marcas) -> list:
    """[[página, carácter del libro], …] siempre hacia delante. Con pocas marcas
    o todas en el mismo sitio no vale de nada: mejor repartir."""
    marcas = sorted({(n, c) for n, c in marcas if n is not None and n > 0})
    sale = []
    for n, c in marcas:
        if not sale or (n > sale[-1][0] and c >= sale[-1][1]):
            sale.append([n, c])
    return sale if len(sale) >= 20 and len({c for _, c in sale}) > len(sale) * .7 else []


# ─── Buscar ──────────────────────────────────────────────────────────────────

def plano(s: str) -> str:
    """Sin tildes y en minúsculas, letra por letra: las posiciones no cambian."""
    def una(c):
        b = unicodedata.normalize("NFD", c)[0].lower()
        return b if len(b) == 1 else c
    return "".join(" " if c.isspace() else una(c) for c in s)


def situar(libro: dict, texto: str, cerca: float = 0) -> Optional[tuple[int, int, int]]:
    """Dónde está un texto: (documento, desde, hasta). Si sale más de una vez, el más
    cercano a esa parte del libro. None si no está."""
    q, sitios = r"\s*".join(re.escape(x) for x in plano(texto).split()), []
    if not q:
        return None
    for i, d in enumerate(libro["docs"]):
        t = d["texto"]
        for m in re.finditer(q, plano(t)):
            a = largo(t[:m.start()])
            sitios.append((abs((d["desde"] + a) / max(1, libro["total"]) - cerca), i, a, largo(t[:m.end()])))
    return min(sitios)[1:] if sitios else None


def buscar(libro: dict, que: str, tope: int = 80) -> list[dict]:
    q = re.escape(plano(" ".join(que.split()))).replace(r"\ ", r"\s+")
    sale = []
    for i, d in enumerate(libro["docs"]):
        for m in re.finditer(q, plano(d["texto"])):
            a, b, t = m.start(), m.end(), d["texto"]
            antes = re.sub(r"\s+", " ", t[max(0, a - 50):a]).lstrip()
            sale.append({"doc": i, "car": largo(t[:a]), "fin": largo(t[:b]), "antes": antes if a <= 50 else antes.split(" ", 1)[-1],
                         "eso": re.sub(r"\s+", " ", t[a:b]), "luego": re.sub(r"\s+", " ", t[b:b + 70]).rstrip()})
            if len(sale) >= tope:
                return sale
    return sale

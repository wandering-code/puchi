# Separa el dibujo del logo en capas, para animarlo en la pantalla de arranque.
#   python scripts/perrito.py        (necesita Pillow y numpy)
#
# Deja en public/icons/ arranque-*.webp, todas del tamaño de la baldosa entera:
# apiladas sin mover nada dan el logo de siempre.
#   fondo      la baldosa y la pila de libros, sin perro, planta ni estrellas
#   planta, perro (la cabeza), libro (el que lee, con las patas), estrellas
import os
import numpy as np
from PIL import Image, ImageFilter
from iconos import AQUI, ICONOS, caja, fondo, silueta

LADO = 480
W, H = fondo.size
rgb = np.array(fondo).astype(int)
r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
X, Y = np.meshgrid(np.arange(W), np.arange(H))


def img(m): return Image.fromarray((m * 255).astype(np.uint8))
def arr(i): return np.array(i) > 127
def crecer(m, n): return arr(img(m).filter(ImageFilter.MaxFilter(2 * n + 1)))


def por_filas(paso, m):
    """Extiende lo marcado a todo su tramo seguido de `paso`, fila a fila."""
    p = np.pad(paso, ((0, 0), (1, 0))).ravel()
    tramo = np.cumsum(np.diff(p, prepend=False) != 0)
    tocado = np.bincount(tramo, weights=np.pad(m, ((0, 0), (1, 0))).ravel()) > 0
    return (tocado[tramo] & p).reshape(paso.shape[0], -1)[:, 1:]


def relleno(paso, semillas):
    """Lo unido a las semillas por dentro de `paso`."""
    m = np.zeros_like(paso)
    for x, y in semillas:
        m[y, x] = paso[y, x]
    while True:
        antes = m.sum()
        m = por_filas(paso, m)
        m = por_filas(paso.T, m.T).T
        if m.sum() == antes:
            return m


def tapar_huecos(m):
    return ~relleno(~m, [(0, 0)])


# El contorno marrón que rodea al perro y al libro.
contorno = (r < 128) & (g < 80) & (r - b > 12)
# Entre las patas, la línea de las páginas es más fina y más clara.
contorno |= (X > 465) & (X < 790) & (Y > 635) & (Y < 745) & (r < 185) & (r - b > 12)


def pieza(semillas):
    dentro = relleno(~contorno, semillas)
    return tapar_huecos(dentro | (crecer(dentro, 13) & contorno))


libro = pieza([(430, 800), (800, 720), (610, 850), (440, 620), (825, 645), (530, 680), (700, 680), (350, 638), (893, 680)])
libro &= Y < 962
perro = pieza([(620, 430), (330, 440), (900, 520), (560, 310), (685, 360), (613, 690)]) & ~libro
planta = crecer((X < 440) & (Y < 600) & (g >= r - 6) & (g - b > 18) & (r < 165), 1) & ~perro
estrellas = np.zeros((H, W), bool)
for x, y in ((217, 631), (993, 434), (1028, 540)):
    cerca = (abs(X - x) < 34) & (abs(Y - y) < 40)
    estrellas |= crecer(relleno(cerca & (r > 225) & (r - b > 95), [(x, y)]), 1)

# ─── El fondo, con lo que tapaban ───
limpio = rgb.astype(float)
hueco = crecer(perro | libro, 3) & (Y < 700)
# Detrás del perro hay libros de pie: cada columna sigue hacia abajo hasta la
# balda. De la balda para abajo, cada fila sigue desde el lado más cercano.
for x in range(W):
    ys = np.nonzero(hueco[:463, x])[0]
    if len(ys):
        limpio[ys, x] = limpio[ys[0] - 7:ys[0] - 1, x].mean(0)
for y in range(463, 700):
    xs = np.nonzero(hueco[y])[0]
    if len(xs):
        izq, der = xs[xs < 620], xs[xs >= 620]
        limpio[y, izq] = np.median(limpio[y, xs[0] - 8:xs[0] - 2], 0)
        limpio[y, der] = np.median(limpio[y, xs[-1] + 3:xs[-1] + 9], 0)


def difundir(donde, pasadas=400):
    """Rellena desde los bordes hacia dentro."""
    falta = donde.copy()
    while falta.any():
        suma = np.zeros((H, W, 3)); n = np.zeros((H, W))
        for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            ok = np.roll(~falta, (dy, dx), (0, 1))
            suma += np.roll(limpio, (dy, dx), (0, 1)) * ok[..., None]; n += ok
        borde = falta & (n > 0)
        limpio[borde] = suma[borde] / n[borde][:, None]
        falta &= ~borde


difundir(crecer(planta, 3) | crecer(estrellas, 4))


# La cabeza sigue un poco por detrás del libro, para que no asome la junta.
cabeza = rgb.copy()
entera = perro.copy()
for x in range(W):
    ys = np.nonzero(perro[:, x])[0]
    if len(ys) and libro[min(ys[-1] + 4, H - 1), x]:
        y = ys[-1]
        cabeza[y - 2:y + 30, x] = cabeza[y - 5:y - 2, x].mean(0)
        entera[y:y + 30, x] |= libro[y:y + 30, x]


def guardar(color, mascara, nombre, suave=0.8):
    capa = Image.fromarray(np.clip(color, 0, 255).astype(np.uint8)).convert('RGB')
    if mascara is not None:
        m = img(mascara).filter(ImageFilter.GaussianBlur(suave))
        capa.putalpha(m)
    else:
        capa.putalpha(silueta)
    capa.crop(caja).resize((LADO, LADO), Image.LANCZOS).save(
        os.path.join(ICONOS, f'arranque-{nombre}.webp'), quality=88, method=6)


if __name__ == '__main__':
    guardar(limpio, None, 'fondo')
    guardar(rgb, planta, 'planta')
    guardar(cabeza, entera, 'perro')
    guardar(rgb, libro, 'libro')
    guardar(rgb, estrellas, 'estrellas')

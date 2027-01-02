# Genera los iconos de public/icons/ a partir de scripts/logo/perrito.png.
#   python scripts/iconos.py        (necesita Pillow; después, scripts/splash.py)
#
# El original trae motas blancas sueltas alrededor de la baldosa: se recorta con
# una silueta limpia, un poco más adentro.
import os
from PIL import Image, ImageChops, ImageDraw, ImageFilter

AQUI = os.path.dirname(os.path.abspath(__file__))
ICONOS = os.path.join(AQUI, '..', 'public', 'icons')
CREMA = (250, 236, 221)

original = Image.open(os.path.join(AQUI, 'logo', 'perrito.png')).convert('RGBA')
W, H = original.size
# Silueta: lo unido al centro, sin los salientes finos, alisada y 4 px adentro.
lleno = original.getchannel('A').point(lambda a: 255 if a > 200 else 0)
lleno = lleno.filter(ImageFilter.MinFilter(25))
ImageDraw.floodfill(lleno, (W // 2, H // 2), 128)
silueta = lleno.point(lambda v: 255 if v == 128 else 0).filter(ImageFilter.MaxFilter(17))
silueta = silueta.filter(ImageFilter.GaussianBlur(6)).point(lambda v: max(0, min(255, (v - 128) * 3 + 128)))

fondo = Image.new('RGB', (W, H), CREMA)
fondo.paste(original.convert('RGB'), (0, 0), ImageChops.multiply(silueta, original.getchannel('A')))
x0, y0, x1, y1 = silueta.getbbox()
lado = max(x1 - x0, y1 - y0)
cx, cy = (x0 + x1) // 2, (y0 + y1) // 2
caja = (cx - lado // 2, cy - lado // 2, cx - lado // 2 + lado, cy - lado // 2 + lado)
# A sangre (cada sistema le redondea las esquinas) y con las suyas.
entero = fondo.crop(caja)
baldosa = entero.copy()
baldosa.putalpha(silueta.crop(caja))


def guardar(imagen, nombre, n):
    imagen.resize((n, n), Image.LANCZOS).save(os.path.join(ICONOS, nombre), optimize=True)


# scripts/perrito.py también usa el recorte de arriba.
if __name__ == '__main__':
    guardar(baldosa, 'logo.png', 256)
    guardar(baldosa, 'icon-192.png', 192)
    guardar(baldosa, 'icon-512.png', 512)
    guardar(baldosa, 'favicon-64.png', 64)
    guardar(entero, 'apple-touch-icon.png', 180)
    # El de la pantalla de entrar, que es donde más grande se ve.
    baldosa.resize((420, 420), Image.LANCZOS).save(os.path.join(ICONOS, 'logo-grande.webp'), quality=88, method=6)
    # Android lo recorta a su forma: con margen, para que no se coma el dibujo.
    con_margen = Image.new('RGB', (512, 512), CREMA)
    n = 430
    con_margen.paste(entero.resize((n, n), Image.LANCZOS), ((512 - n) // 2,) * 2)
    con_margen.save(os.path.join(ICONOS, 'maskable-512.png'), optimize=True)
    print('Iconos en public/icons/')

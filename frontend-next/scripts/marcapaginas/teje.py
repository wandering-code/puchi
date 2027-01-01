"""El marcapáginas de ganchillo: taza con plato, cordón y librito. En milímetros."""
import bpy, math, sys, random
import numpy as np
from mathutils import Vector
rnd = np.random.default_rng(4)
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
V = lambda *a: np.array(a, float)
unit = lambda a: a / (np.linalg.norm(a, axis=-1, keepdims=True) + 1e-9)

# ── materiales ──
def hilo(nombre, color, claro, brillo=.45):
    m = bpy.data.materials.new(nombre); m.use_nodes = True
    n, l = m.node_tree.nodes, m.node_tree.links; b = n['Principled BSDF']
    b.inputs['Roughness'].default_value = .66; b.inputs['Specular IOR Level'].default_value = .6; b.inputs['Anisotropic'].default_value = .5
    b.inputs['Sheen Weight'].default_value = brillo; b.inputs['Sheen Roughness'].default_value = .4
    b.inputs['Sheen Tint'].default_value = (*claro, 1)
    b.inputs['Subsurface Weight'].default_value = .12; b.inputs['Subsurface Radius'].default_value = (.5, .35, .25); b.inputs['Subsurface Scale'].default_value = .6
    # Fibras finas a lo largo de cada hebra, y tonos que varían.
    uv = n.new('ShaderNodeTexCoord'); mp = n.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (7, 40, 1); mp.inputs['Rotation'].default_value = (0, 0, .25)
    no = n.new('ShaderNodeTexNoise'); no.inputs['Scale'].default_value = 1; no.inputs['Detail'].default_value = 3
    l.new(uv.outputs['UV'], mp.inputs[0]); l.new(mp.outputs[0], no.inputs['Vector'])
    bu = n.new('ShaderNodeBump'); bu.inputs['Strength'].default_value = 1; bu.inputs['Distance'].default_value = .08
    l.new(no.outputs['Fac'], bu.inputs['Height']); l.new(bu.outputs[0], b.inputs['Normal'])
    g = n.new('ShaderNodeTexNoise'); g.inputs['Scale'].default_value = .5; g.inputs['Detail'].default_value = 2
    l.new(uv.outputs['Object'], g.inputs['Vector'])
    suma = n.new('ShaderNodeMath'); suma.operation = 'MULTIPLY_ADD'; suma.inputs[1].default_value = .55
    l.new(no.outputs['Fac'], suma.inputs[0]); me = n.new('ShaderNodeMath'); me.operation = 'MULTIPLY'; me.inputs[1].default_value = .5
    l.new(g.outputs['Fac'], me.inputs[0]); l.new(me.outputs[0], suma.inputs[2])
    r = n.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].position = .3; r.color_ramp.elements[1].position = .72
    r.color_ramp.elements[0].color = (*color, 1); r.color_ramp.elements[1].color = (*claro, 1)
    l.new(suma.outputs[0], r.inputs[0]); l.new(r.outputs[0], b.inputs['Base Color'])
    return m
CREMA = hilo('crema', (.46, .385, .27), (.79, .72, .58), .10)
MARRON = hilo('marron', (.030, .0095, .0055), (.135, .046, .027), .02)
CAFE = hilo('cafe', (.011, .0040, .0025), (.050, .018, .010), .01)
BLANCO = hilo('blanco', (.66, .65, .63), (.93, .92, .90), .15)

# ── hilo: cuatro hebras retorcidas sobre una línea, y pelusilla ──
def suaviza(p, k=5):
    p = np.asarray(p); q = np.vstack([2 * p[0] - p[1], p, 2 * p[-1] - p[-2]]); t = np.linspace(0, 1, k, endpoint=False)[:, None]; out = []
    for i in range(1, len(q) - 2):
        a, b, c, d = q[i - 1:i + 3]
        out.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t ** 2 + (3 * b - a - 3 * c + d) * t ** 3))
    return np.vstack(out + [p[-1:]])
def marcos(p):
    T = unit(np.gradient(p, axis=0)); N = np.zeros_like(p); a = V(0, 0, 1) if abs(T[0][2]) < .9 else V(1, 0, 0)
    N[0] = unit(np.cross(T[0], a))
    for i in range(1, len(p)):
        n = N[i - 1] - T[i] * np.dot(N[i - 1], T[i]); N[i] = n / (np.linalg.norm(n) + 1e-9)
    return T, N, np.cross(T, N)
class Madeja:
    def __init__(s, nombre, mat, R, hebras=17, vuelta=15, pelo=1.0):
        s.nombre, s.mat, s.R, s.h, s.vuelta, s.pelo, s.lineas, s.pelos = nombre, mat, R, hebras, vuelta, pelo, [], []
    def pasa(s, puntos, k=5, R=None):
        R = R or s.R; p = suaviza(puntos, k); T, N, B = marcos(p); L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))])
        f = L / (s.vuelta * R) * 2 * math.pi + rnd.uniform(0, 6.28)
        for h in range(s.h):
            a = f + h * 2 * math.pi / s.h; ap = 1 - .16 * np.abs(np.sin(L * 1.05 + h)); e = (R * (.74 if h else 0) * (1 + .10 * np.sin(L * (1.3 + .2 * h) + h * 2)) * ap)[:, None]
            s.lineas.append((p + e * (np.cos(a)[:, None] * N + np.sin(a)[:, None] * B), R * (.235 if h else .76)))
        for _ in range(int(L[-1] * 11 * s.pelo)):
            i = rnd.integers(1, len(p) - 1); a = rnd.uniform(0, 6.28); d = math.cos(a) * N[i] + math.sin(a) * B[i]; l = rnd.gamma(2., .22) * R
            q, v, pts = p[i] + d * R * .9, unit(d * .5 + T[i] * rnd.choice([-1, 1]) * rnd.uniform(.4, 1.4)), []
            for _ in range(6): pts.append(q); q = q + v * l / 4; v = unit(v + rnd.normal(0, .45, 3))
            s.pelos.append(np.array(pts))
    def hazlo(s, padre):
        for nom, lin, grosor in [(s.nombre, s.lineas, None), (s.nombre + '_pelo', s.pelos, .011)]:
            if not lin: continue
            c = bpy.data.curves.new(nom, 'CURVE'); c.dimensions = '3D'; c.bevel_depth = 1; c.bevel_resolution = 3 if grosor is None else 0
            for x in lin:
                p, r = x if grosor is None else (x, grosor)
                sp = c.splines.new('POLY'); sp.points.add(len(p) - 1)
                sp.points.foreach_set('co', np.hstack([p, np.ones((len(p), 1))]).ravel()); sp.points.foreach_set('radius', np.full(len(p), r))
                sp.use_smooth = True
            c.materials.append(s.mat); o = bpy.data.objects.new(nom, c); sc.collection.objects.link(o); o.parent = padre

# ── el punto ──
# En su casilla: x a lo largo de la vuelta, y hacia arriba, z hacia fuera.
PUNTO = [(-.50, .84, -.10), (-.37, .56, .22), (-.25, .16, .26), (-.10, .02, .36), (.03, .24, .84), (.16, .52, 1.0), (.29, .78, .66), (.40, .92, .12)]
REVES = [(-.50, .30, .05), (-.36, .66, .46), (-.14, .84, .74), (.08, .62, .80), (.14, .22, .62), (.32, .06, .30)]
def vuelta(mad, mapa, n, j, forma=PUNTO, sesgo=.0, cerrada=True, tiembla=.085, barra=True, k=5):
    pts = []; fase = (j % 2) * .5 + rnd.uniform(-.12, .12) if cerrada else 0
    for i in range(n):
        dx, dy, dz = rnd.normal(0, tiembla, 3)
        for x, y, z in forma: pts.append(mapa((i + .5 + fase + x + dx * .6 + sesgo * y) / n, j + y + dy, z + dz * .8))
    if cerrada: pts.append(pts[0])
    mad.pasa(pts, k)
    if barra:   # lo que cruza por detrás y cierra los huecos
        mad.pasa([mapa((i + .25 * (i % 1)) / n, j + .5 + .22 * math.sin(i * 2.4), .02) for i in np.arange(0, n + (.01 if cerrada else -.4), .5)], 3)

def torno(perfil, alto):
    """Un perfil (radio, z) girado: devuelve cómo ir de (vuelta, fila, fuera) a un punto."""
    P = suaviza(perfil, 12); L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]); filas = max(1, round(L[-1] / alto)); paso = L[-1] / filas
    def radio(j): return np.interp(j * paso, L, P[:, 0])
    def mapa(grosor, giro=0):
        def m(u, j, z, j0=0):
            s = np.clip(j * paso, 0, L[-1]); r, h = np.interp(s, L, P[:, 0]), np.interp(s, L, P[:, 1]); e = .05
            dr = np.interp(min(s + e, L[-1]), L, P[:, 0]) - np.interp(max(s - e, 0), L, P[:, 0]); dh = np.interp(min(s + e, L[-1]), L, P[:, 1]) - np.interp(max(s - e, 0), L, P[:, 1])
            q = math.hypot(dr, dh) + 1e-9; nr, nh = dh / q, -dr / q; a = u * 2 * math.pi + giro + j * .11
            rr = r + nr * z * grosor; return V(rr * math.cos(a), rr * math.sin(a), h + nh * z * grosor)
        return m
    return mapa, radio, filas
def relleno(nombre, perfil, mat, padre, mete=.25):
    P = suaviza(perfil, 8); vs, fs, n = [], [], 48
    for r, h in P:
        for i in range(n): a = i / n * 2 * math.pi; vs.append((max(r - mete, .01) * math.cos(a), max(r - mete, .01) * math.sin(a), h))
    for j in range(len(P) - 1):
        for i in range(n): fs.append((j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i))
    me = bpy.data.meshes.new(nombre); me.from_pydata(vs, [], fs); me.materials.append(mat); o = bpy.data.objects.new(nombre, me); sc.collection.objects.link(o); o.parent = padre
def vacio(nombre, lugar=(0, 0, 0), giro=(0, 0, 0)):
    o = bpy.data.objects.new(nombre, None); sc.collection.objects.link(o); o.location = lugar; o.rotation_euler = giro; return o

# ── la taza ── (boca hacia +z)
taza = vacio('taza')
PERFIL = [(1.2, .2), (3.6, .1), (5.9, .9), (7.6, 3.4), (8.6, 6.6), (8.8, 9.8), (8.5, 12.6), (7.9, 14.6)]
m, radio, filas = torno(PERFIL, 3.15)
c = Madeja('taza_hilo', CREMA, .98); mp = m(1.15)
for j in range(filas): vuelta(c, mp, max(5, round(2 * math.pi * radio(j + .5) / 3.75)), j, sesgo=.2)
# El borde, tumbado como una cadeneta.
n = 13
for lado in (0, 1):
    c.pasa([V((7.5 + .95 * lado + .32 * math.sin(a * n + lado * 2)) * math.cos(a), (7.5 + .95 * lado + .32 * math.sin(a * n + lado * 2)) * math.sin(a), 15.0 + .3 * math.cos(a * n)) for a in np.linspace(0, 2 * math.pi + .22, n * 4 + 3)], 3)
# El asa: un cordoncillo gordo en arco, del lado de -x.
asa = [V(-8.0, 0, 11.6), V(-10.6, 0, 12.6), V(-12.8, .1, 11.2), V(-13.1, .1, 8.6), V(-11.6, 0, 6.3), V(-8.0, 0, 5.0)]
def trenza(mad, camino, ancho, fondo, largo, R=None, fase=0, cabos=3, eje=None):
    P = suaviza(camino, 24); L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]); s = np.arange(0, L[-1], largo / 9); q = np.stack([np.interp(s, L, P[:, i]) for i in range(3)], 1)
    T = unit(np.gradient(q, axis=0)); e = V(0, 1, 0) if eje is None else eje; A = unit(np.cross(T, e)); B = np.cross(T, A)
    for k in range(cabos):
        f = s / largo * 2 * math.pi + k * 2 * math.pi / cabos + fase; w = 1 + .06 * np.sin(s * .9 + k)
        mad.pasa(q + (ancho * w * np.sin(f))[:, None] * A + (fondo * np.sin(2 * f))[:, None] * B, 3, R)
trenza(c, asa, 1.15, .7, 5.4, .95)
c.hazlo(taza); relleno('taza_dentro', PERFIL, CREMA, taza, .35)
# El café, en redondo y un poco hundido.
CAFEP = [(7.3, 13.3), (5, 12.9), (2.6, 12.7), (.6, 12.7)]
m, radio, filas = torno(CAFEP[::-1], 1.9); k = Madeja('cafe_hilo', CAFE, .74, pelo=.6); mp = m(-1.0)
for j in range(filas): vuelta(k, mp, max(5, round(2 * math.pi * radio(j + .5) / 3.1)), j, forma=REVES, sesgo=.1)
k.hazlo(taza); relleno('cafe_dentro', CAFEP, CAFE, taza, 0)

# ── el plato ── cóncavo, cosido por el centro y algo torcido
plato = vacio('plato', (.6, 0, -.9), (0, math.radians(9), 0)); plato.parent = taza
SUELO = [(.8, -1.5), (3.6, -1.5), (6.4, -1.1), (8.6, -.1), (9.5, 1.2), (9.0, 2.2), (7.6, 1.7), (5.2, .8), (2.6, .3), (.8, .2)]
m, radio, filas = torno(SUELO, 2.8); p = Madeja('plato_hilo', CREMA, .92); mp = m(.85)
for j in range(filas): vuelta(p, mp, max(5, round(2 * math.pi * radio(j + .5) / 3.5)), j, sesgo=.16)
p.hazlo(plato); relleno('plato_dentro', SUELO, CREMA, plato, .15)

# ── el librito ── la tapa es una tira doblada por el lomo; x ancho, y grosor, z alto
libro = vacio('libro'); AN, GR, AL = 20.5, 8.2, 24.0
def doblez(an, gr, r):
    P = [V(an, -gr / 2), V(an * .5, -gr / 2 - .35), V(r, -gr / 2)] + [V(r - r * math.sin(a), -gr / 2 + r - r * math.cos(a)) for a in np.linspace(.2, math.pi / 2, 5)]
    P += [V(0, 0)] + [V(q[0], -q[1]) for q in P[::-1]]; P = suaviza(P, 8); L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]); return P, L
P, L = doblez(AN, GR, 2.0); FILAS = 9; alto = AL / FILAS
def tapa(u, j, z):
    s = np.clip(u, 0, 1) * L[-1]; q = V(np.interp(s, L, P[:, 0]), np.interp(s, L, P[:, 1])); e = .2
    t = V(np.interp(s + e, L, P[:, 0]) - np.interp(s - e, L, P[:, 0]), np.interp(s + e, L, P[:, 1]) - np.interp(s - e, L, P[:, 1])); t /= np.linalg.norm(t) + 1e-9; nn = V(-t[1], t[0])
    h = j * alto; borde = .5 * math.sin(h * .55 + s * .09) + .25 * math.sin(h * 1.9)
    q = q + nn * (z * 1.15 + .35 * math.sin(s * .21 + h * .17)); x = q[0] + (borde * (q[0] / AN) ** 3)
    return V(x, q[1], h + .55 * math.sin(s * .13 + .6) * (h / AL) - .3 * math.sin(s * .11))
t = Madeja('tapa_hilo', MARRON, .86, pelo=.9); NP = 15
for j in range(FILAS): vuelta(t, tapa, NP, j, forma=PUNTO if j % 2 else REVES, sesgo=.15 if j % 2 else -.15, cerrada=False, tiembla=.13)
t.pasa([tapa(u, FILAS + .02, .25 + .2 * math.sin(u * 120)) for u in np.linspace(0, 1, 70)], 3)
t.pasa([tapa(u, -.02, .25 + .2 * math.sin(u * 120)) for u in np.linspace(0, 1, 70)], 3)
for u in (0, 1): t.pasa([tapa(u, j, .15 + .3 * math.sin(j * 6)) + V(.25 * math.cos(j * 6.3), 0, 0) for j in np.linspace(0, FILAS, 40)], 3)
t.hazlo(libro)
vs, fs = [], []
for i in range(61):
    for h in (0.3, FILAS - .3): vs.append(tuple(tapa(i / 60, h, -.35)))
for i in range(60): fs.append((2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2))
me = bpy.data.meshes.new('tapa_dentro'); me.from_pydata(vs, [], fs); me.materials.append(CAFE); o = bpy.data.objects.new('tapa_dentro', me); sc.collection.objects.link(o); o.parent = libro
# Las páginas: lana blanca, de canto.
x0, x1, z0, z1 = 1.6, AN - 1.5, 1.5, AL - 1.5; per = [V(x0, z0), V(x1, z0), V(x1, z1), V(x0, z1)]
cont = np.vstack([np.linspace(per[i], per[(i + 1) % 4], 20, endpoint=False) for i in range(4)] + [per[0][None]]); CL = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(cont, axis=0), axis=1))]); cen = V((x0 + x1) / 2, (z0 + z1) / 2)
def hojas(u, j, z):
    s = (u % 1) * CL[-1]; q = V(np.interp(s, CL, cont[:, 0]), np.interp(s, CL, cont[:, 1])); d = q - cen; d = V(np.sign(d[0]) * (abs(d[0]) / (x1 - x0) > .47), np.sign(d[1]) * (abs(d[1]) / (z1 - z0) > .47)); q = q + d * (z * .9 - .5)
    return V(q[0], (j - 1) * 2.15, q[1])
w = Madeja('hojas_hilo', BLANCO, .95, pelo=3.0)
for j in range(2): vuelta(w, hojas, 21, j, sesgo=.25, tiembla=.14)
w.hazlo(libro)
bpy.ops.mesh.primitive_cube_add(size=1, location=(cen[0], 0, cen[1])); o = bpy.context.object; o.scale = (x1 - x0 - .8, GR - 4.2, z1 - z0 - .8); o.data.materials.append(BLANCO); o.parent = libro; o.name = 'hojas_dentro'

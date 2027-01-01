"""La versión ligera para la app: pocas caras, y el punto en dos texturas (color y relieve).
Sale a ../../src/screens/marcapaginas/taza/. En milímetros, y hacia arriba, z hacia quien mira."""
import sys, os, json; exec(open('teje.py', encoding='utf8').read())
SALIDA = sys.argv[1]; TAM = 1024; os.makedirs(SALIDA, exist_ok=True)
E = 1.45                                   # lo que mide de verdad, por la foto
d = Madeja('cordon_hilo', MARRON, .62); cordon = vacio('cordon'); trenza(d, [V(0, 0, z) for z in np.linspace(0, 80, 24)], .95, .55, 4.1, .66); d.hazlo(cordon)
CARAS = {'taza': 5200, 'cordon': 1500, 'libro': 3600}; ESC = {'taza': E, 'cordon': 1.12, 'libro': E}; raices = {'taza': taza, 'cordon': cordon, 'libro': libro}
cx = bpy.context; altas, bajas = [], []
for n, (nom, raiz) in enumerate(raices.items()):
    raiz.location = (n * 100, 0, 0); raiz.scale = (ESC[nom],) * 3; cx.view_layer.update()
    def desciende(o, r): return o == r or (o.parent and desciende(o.parent, r))
    partes = [o for o in sc.objects if o.type in ('CURVE', 'MESH') and not o.name.endswith('_pelo') and desciende(o, raiz)]
    bpy.ops.object.select_all(action='DESELECT')
    for o in partes:
        if o.name == 'tapa_dentro':   # con grosor: por los huecos del punto se veían las páginas
            g = o.modifiers.new('g', 'SOLIDIFY'); g.thickness = 1.1; g.offset = 0
        if o.type == 'CURVE': o.data.use_fill_caps = True; o.data.bevel_resolution = 2
        o.select_set(True)
    cx.view_layer.objects.active = partes[0]; bpy.ops.object.convert(target='MESH'); bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM')
    bpy.ops.object.join(); alta = cx.object; alta.name = nom + '_alta'; bpy.ops.object.transform_apply(location=True, rotation=True, scale=True); altas.append(alta)
    b = alta.copy(); b.data = alta.data.copy(); sc.collection.objects.link(b); bpy.ops.object.select_all(action='DESELECT'); b.select_set(True); cx.view_layer.objects.active = b
    m = b.modifiers.new('r', 'REMESH'); m.mode = 'VOXEL'; m.voxel_size = .42; bpy.ops.object.modifier_apply(modifier='r')
    m = b.modifiers.new('s', 'SMOOTH'); m.iterations = 3; bpy.ops.object.modifier_apply(modifier='s')
    # lo de dentro, que no se ve, fuera
    bpy.ops.mesh.separate(type='LOOSE'); trozos = sorted(cx.selected_objects, key=lambda o: -len(o.data.polygons)); print(nom, [len(o.data.polygons) for o in trozos[:5]], len(trozos))
    fuera = trozos[1:] if nom != 'libro' else [o for o in trozos[1:] if len(o.data.polygons) < 3000]
    quedan = [o for o in trozos if o not in fuera]
    for o in fuera: bpy.data.objects.remove(o)
    bpy.ops.object.select_all(action='DESELECT')
    for o in quedan: o.select_set(True)
    cx.view_layer.objects.active = quedan[0]
    if len(quedan) > 1: bpy.ops.object.join()
    b = cx.object; tri = sum(len(p.vertices) - 2 for p in b.data.polygons)
    m = b.modifiers.new('d', 'DECIMATE'); m.ratio = CARAS[nom] / tri; m.use_collapse_triangulate = True; bpy.ops.object.modifier_apply(modifier='d'); b.data.materials.clear(); bajas.append(b)
# Las caras desde las que no se sale a ningún lado, fuera.
from mathutils.bvhtree import BVHTree
import bmesh
rayos = [Vector(v) for v in unit(rnd.normal(size=(90, 3)))]
for b in bajas:
    bm = bmesh.new(); bm.from_mesh(b.data); arbol = BVHTree.FromBMesh(bm); bm.faces.ensure_lookup_table()
    def libres(f): c = f.calc_center_median() + f.normal * .05; return sum(1 for r in rayos if r.dot(f.normal) > .05 and arbol.ray_cast(c, r, 200)[0] is None)
    ve = {f.index: libres(f) for f in bm.faces}; quitar = [f for f in bm.faces if ve[f.index] < 1 and all(ve[g.index] < 2 for e in f.edges for g in e.link_faces)]
    print('ocultas', len(quitar), 'de', len(bm.faces)); bmesh.ops.delete(bm, geom=quitar, context='FACES'); bm.to_mesh(b.data); bm.free()
bpy.ops.object.select_all(action='DESELECT')
for o in bajas: o.select_set(True)
cx.view_layer.objects.active = bajas[0]; bpy.ops.object.join(); baja = cx.object; me = baja.data
# Se despliega sobre la forma alisada, que así salen trozos grandes.
co = np.empty(len(me.vertices) * 3); me.vertices.foreach_get('co', co)
m = baja.modifiers.new('s', 'SMOOTH'); m.iterations = 12; bpy.ops.object.modifier_apply(modifier='s')
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=math.radians(72), island_margin=.004); bpy.ops.object.mode_set(mode='OBJECT')
me = baja.data; me.vertices.foreach_set('co', co); me.update(); bpy.ops.object.shade_smooth()
mat = bpy.data.materials.new('h'); mat.use_nodes = True; me.materials.append(mat); no = mat.node_tree.nodes.new('ShaderNodeTexImage'); mat.node_tree.nodes.active = no
sc.render.engine = 'CYCLES'; pr = cx.preferences.addons['cycles'].preferences; pr.compute_device_type = 'OPTIX'; pr.get_devices()
for x in pr.devices: x.use = x.type == 'OPTIX'
sc.cycles.device = 'GPU'; sc.world = bpy.data.worlds.new('w'); sc.world.light_settings.distance = 9
sc.render.bake.use_selected_to_active = True; sc.render.bake.cage_extrusion = 1.1; sc.render.bake.max_ray_distance = 2.6; sc.render.bake.margin = 20; sc.render.bake.margin_type = 'EXTEND'
bpy.ops.object.select_all(action='DESELECT')
for o in altas: o.select_set(True)
baja.select_set(True); cx.view_layer.objects.active = baja
def hornea(tipo, mues, **k):
    im = bpy.data.images.new(tipo, TAM, TAM, float_buffer=True); im.colorspace_settings.name = 'Non-Color'; no.image = im; sc.cycles.samples = mues
    bpy.ops.object.bake(type=tipo, **k); a = np.empty(TAM * TAM * 4, np.float32); im.pixels.foreach_get(a); return a.reshape(TAM, TAM, 4)[::-1, :, :3]
color = hornea('DIFFUSE', 8, pass_filter={'COLOR'}); normal = hornea('NORMAL', 8, normal_space='OBJECT'); ao = hornea('AO', 64)
c = np.clip(color * (.16 + .84 * ao ** 1.15), 0, 1); c = np.where(c < .0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - .055)
# Por los huecos de la tapa asoman puntitos de las páginas: los claros rodeados de
# marrón se quedan en sombra.
from PIL import Image, ImageFilter
luz = c.max(-1); tono = Image.fromarray((c * 255).astype('uint8')).filter(ImageFilter.MedianFilter(21)); tono = np.asarray(tono) / 255.
raro = (c[..., 0] - c[..., 2] < .06) & (c[..., 2] > tono[..., 2] + .07) & (tono.max(-1) < .5) & (tono[..., 0] > .12); raro = np.asarray(Image.fromarray(raro).convert('L').filter(ImageFilter.MaxFilter(3))) > 0
print('puntitos', raro.mean()); c = np.where(raro[..., None] & (tono.max(-1) < .5)[..., None], tono * .5, c)
# normales: de Blender (x, y, z) a (x, arriba, hacia quien mira) = (x, z, -y)
q = normal * 2 - 1; q = np.stack([q[..., 0], q[..., 2], -q[..., 1]], -1); q /= np.linalg.norm(q, axis=-1, keepdims=True) + 1e-6
from PIL import Image
Image.fromarray((c * 255 + .5).astype('uint8')).save(f'{SALIDA}/color.webp', quality=82, method=6); Image.fromarray(((q * .5 + .5) * 255 + .5).astype('uint8')).save(f'{SALIDA}/relieve.webp', quality=76, method=6)
me.calc_loop_triangles(); uv = me.uv_layers.active.data; partes = {k: [] for k in raices}; vistos, V4, UV = {}, [], []
for t in me.loop_triangles:
    p = list(raices)[int(round(me.vertices[t.vertices[0]].co.x / 100))]
    for vi, li in zip(t.vertices, t.loops):
        u = uv[li].uv; k = (vi, round(u.x * 65535), round((1 - u.y) * 65535))
        if k not in vistos:
            x, y, z = me.vertices[vi].co; x -= 100 * list(raices).index(p); vistos[k] = len(V4); V4.append([round(v * 300) for v in (x, z, -y)] + [0]); UV.append([min(65535, max(0, k[1])), min(65535, max(0, k[2]))])
        partes[p].append(vistos[k])
idx = sum(partes.values(), []); assert len(V4) < 65536; V4 = np.array(V4); print('max', abs(V4).max()); assert abs(V4).max() < 32767
open(f'{SALIDA}/malla.bin', 'wb').write(V4.astype('<i2').tobytes() + np.array(UV).astype('<u2').tobytes() + np.array(idx).astype('<u2').tobytes())
i, info = 0, {'vertices': len(V4), 'escala': 1 / 300, 'partes': {}}
for k, v in partes.items(): P = V4[np.unique(v), :3] / 300; info['partes'][k] = {'desde': i, 'cuantos': len(v), 'caja': [P.min(0).round(1).tolist(), P.max(0).round(1).tolist()]}; i += len(v)
json.dump(info, open(f'{SALIDA}/malla.json', 'w'), indent=1); print(json.dumps(info))

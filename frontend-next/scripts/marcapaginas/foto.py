import sys; exec(open('teje.py',encoding='utf8').read())
cual, salida, px, mues = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4])
def cordon(camino):
    d = Madeja('cordon_hilo', MARRON, .62, pelo=1.0); trenza(d, camino, .95, .55, 4.1, .66, eje=V(0, 0, 1)); d.hazlo(None)
sobra = {'taza': libro, 'taza2': libro, 'libro': taza}.get(cual)
if sobra:
    for o in [x for x in sc.objects if x == sobra or x.parent == sobra or (x.parent and x.parent.parent == sobra)]: o.hide_render = True
def mira(o, a): o.rotation_euler = (Vector(a) - o.location).to_track_quat('-Z', 'Y').to_euler()
# Tumbado en la mesa (z arriba), como en las fotos. y hacia la taza.
R = math.radians
taza.rotation_euler = (R(-82), 0, 0) if cual != 'taza2' else (R(62), 0, 0); taza.location = (0, 0, 10.5)
libro.rotation_euler = (R(90), 0, R(180)); 
if cual.startswith('taza'):
    s = -1 if cual != 'taza2' else 1
    cordon([V(.3, -2.6 if s < 0 else 2.2, 8.2), V(.4, s * 6, 6), V(.6, s * 14, 2.2), V(.2, s * 26, 1.6), V(1, s * 40, 1.6)])
    obj, cam, lente = (0, 4.5 if cual == 'taza' else -4, 8), ((4, -18, 96) if cual == 'taza' else (2, -62, 74)), 62
elif cual == 'libro':
    libro.rotation_euler = (R(-90), 0, 0); libro.location = (-4, 0, 5)
    cordon([V(-3.0, 24.0, 5.5), V(-4, 28, 4), V(-6, 36, 2), V(-7, 48, 1.6), V(-9, 62, 1.6)]); obj, cam, lente = (6, 16, 4), (34, -44, 84), 58
elif cual == 'puesto':
    # De pie, a un tercio de las páginas: la taza posada arriba y el librito colgando.
    def caja(x0, x1, y0, y1, z0, z1, col, n):
        bpy.ops.mesh.primitive_cube_add(size=1, location=((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2)); o = bpy.context.object; o.scale = (x1 - x0, y1 - y0, z1 - z0); m = bpy.data.materials.new(n); m.use_nodes = True; m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (*col, 1); m.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = .6; o.data.materials.append(m)
        bpy.context.view_layer.update(); bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
        b = o.modifiers.new('b', 'BEVEL'); b.width = .5; return o
    T = (.030, .085, .095)
    caja(0, 152, -17, -14.4, 0, 234, T, 'a'); caja(0, 152, 14.4, 17, 0, 234, T, 'b'); caja(-1.5, 1.5, -17, 17, 0, 234, T, 'c')
    y = -6
    caja(1, 148, -14.4, y - .7, 3, 231, (.80, .74, .62), 'd'); caja(1, 148, y + .7, 14.4, 3, 231, (.80, .74, .62), 'e')
    taza.location = (62, 1, 234.5); taza.rotation_euler = (R(5), R(-7), R(150))
    libro.location = (52, y, -52); libro.rotation_euler = (0, R(5), R(-28))
    cordon([V(61, 0, 232), V(60, y, 229), V(58, y, 200), V(57, y, 100), V(55, y, 20), V(53.5, y, -4), V(53, y, -16), V(53.6, y, -28)])
    obj, cam, lente = (78, 0, 102), (-250, -560, 330), 66
else:
    libro.rotation_euler = (R(-90), 0, 0); libro.location = (6, -190, 5)
    cordon([V(.3, -2.6, 8.2), V(.4, -8, 5), V(0, -22, 1.8), V(3, -45, 1.6), V(-1, -75, 1.6), V(0, -100, 1.6), V(1, -130, 1.6), V(4, -152, 2), V(7.3, -165.8, 5)]); obj, cam, lente = (3, -87, 2), (3, -95, 420), 60
bpy.ops.mesh.primitive_plane_add(size=900 if cual != 'puesto' else 6000); pl = bpy.context.object
if cual == 'puesto': pl.rotation_euler = (R(90), 0, 0); pl.location = (0, 500, 0) 
pm = bpy.data.materials.new('mesa'); pm.use_nodes = True; pm.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (.62, .60, .57, 1); pl.data.materials.append(pm)
c = bpy.data.cameras.new('c'); co = bpy.data.objects.new('c', c); sc.collection.objects.link(co); co.location = cam; c.lens = lente; mira(co, obj); sc.camera = co; c.clip_end = 2000
LUCES = [((-380, -420, 620), 160, 7500000), ((-500, -300, 200), 500, 1800000)] if cual == 'puesto' else [((80, -40, 90), 26, 210000), ((-90, 30, 140), 120, 42000)]
for lug, tam, fu in LUCES:
    li = bpy.data.lights.new('l', 'AREA'); li.size = tam; li.energy = fu; lo = bpy.data.objects.new('l', li); sc.collection.objects.link(lo); lo.location = lug; mira(lo, (0, 5, 5))
sc.world = bpy.data.worlds.new('w'); sc.world.use_nodes = True; sc.world.node_tree.nodes['Background'].inputs[0].default_value = (.8, .85, .9, 1); sc.world.node_tree.nodes['Background'].inputs[1].default_value = .35
sc.render.engine = 'CYCLES'; sc.cycles.samples = mues; sc.cycles.use_denoising = True
pr = bpy.context.preferences.addons['cycles'].preferences
try:
    pr.compute_device_type = 'OPTIX'; pr.get_devices()
    for d in pr.devices: d.use = d.type == 'OPTIX'
    sc.cycles.device = 'GPU'
except Exception as e: print('sin gpu', e)
sc.view_settings.view_transform = 'Standard'; sc.view_settings.look = 'None'
sc.render.resolution_x = px; sc.render.resolution_y = int(px * {'todo': 1.9, 'puesto': 1.35}.get(cual, .76)); sc.render.filepath = bpy.path.abspath('//') + salida if False else __import__('os').path.abspath(salida)
sys.stdout.flush()
bpy.ops.render.render(write_still=True)

# MEDIR UM CORPO NOVO (10/12/2026): a malha como o mascote.py a deixa (altura 8,4, pés em 0, olhando −Y), fotografada de
# frente e de lado com a grade de 0,5 em 0,5, e as larguras por fatia em z. Com isso se escrevem as MEDIDAS dele.
#   MODELO=<corpo> blender -b -P medir.py  → <corpo>/saida/medir-frente.png, medir-lado.png, medir.txt
import bpy, bmesh, os, sys
from mathutils import Vector
from math import radians
AQUI = os.path.dirname(os.path.abspath(__file__))
V = os.environ['MODELO']
P = os.path.normpath(os.path.join(AQUI, '..', '..', '..', '..', '3D', 'Personagens'))
ARQ = next(os.path.join(P, f) for f in (f'{V}.glb', f'{V}-t.glb', f'mascote-{V}.glb') if os.path.exists(os.path.join(P, f)))
S = os.path.join(AQUI, V, 'saida'); os.makedirs(S, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
cena = bpy.context.scene
bpy.ops.import_scene.gltf(filepath=ARQ)
M = [o for o in cena.objects if o.type == 'MESH'][0]
mw = M.matrix_world.copy()
for m in list(M.modifiers): M.modifiers.remove(m)
M.parent = None; M.matrix_world = mw
for o in list(cena.objects):
    if o is not M: bpy.data.objects.remove(o)
bpy.context.view_layer.objects.active = M; M.select_set(True)
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
bm = bmesh.new(); bm.from_mesh(M.data)
zs = [v.co.z for v in bm.verts]; z0, z1 = min(zs), max(zs); k = 8.4 / (z1 - z0)
for v in bm.verts: v.co = Vector((v.co.x * k, v.co.y * k, (v.co.z - z0) * k))
bm.to_mesh(M.data); bm.free()
xs = [v.co.x for v in M.data.vertices]; cx = (min(xs) + max(xs)) / 2
out = open(os.path.join(S, 'medir.txt'), 'w')
out.write(f'{ARQ}\nx de {min(xs):.2f} a {max(xs):.2f} (centro {cx:.2f})\n')
for i in range(0, 34):
    za, zb = i * 0.25, i * 0.25 + 0.25
    vs = [v.co for v in M.data.vertices if za <= v.co.z < zb]
    if not vs: continue
    xa = sorted(v.x for v in vs)
    # pedaços separados em x (braço solto do tronco, as duas orelhas)
    gr, ini = [], xa[0]
    for a, b in zip(xa, xa[1:]):
        if b - a > 0.12: gr.append((ini, a)); ini = b
    gr.append((ini, xa[-1]))
    ys = [v.y for v in vs]
    out.write(f'z {za:4.2f}: ' + '  '.join(f'[{a:+.2f},{b:+.2f}]' for a, b in gr) + f'   y {min(ys):+.2f}..{max(ys):+.2f}\n')
out.close()
# a grade
mat = bpy.data.materials.new('g'); mat.diffuse_color = (1, 0, 0, 1)
def linha(a, b):
    c = bpy.data.curves.new('l', 'CURVE'); c.dimensions = '3D'; c.bevel_depth = 0.008
    sp = c.splines.new('POLY'); sp.points.add(1); sp.points[0].co = (*a, 1); sp.points[1].co = (*b, 1)
    o = bpy.data.objects.new('l', c); cena.collection.objects.link(o); o.data.materials.append(mat)
for i in range(-12, 13):
    x = i * 0.5
    linha((x, -6, 0), (x, -6, 8.6)); linha((6, x, 0), (6, x, 8.6))
for i in range(0, 18):
    z = i * 0.5
    linha((-6, -6, z), (6, -6, z)); linha((6, -6, z), (6, 6, z))
cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); cena.collection.objects.link(cam)
cam.data.type = 'ORTHO'; cam.data.ortho_scale = 9.4; cena.camera = cam
w = bpy.data.worlds.new('w'); w.color = (1, 1, 1); cena.world = w
cena.render.engine = 'BLENDER_WORKBENCH'; cena.display.shading.light = 'FLAT'; cena.display.shading.color_type = 'TEXTURE'
cena.render.resolution_x = cena.render.resolution_y = 940
cam.location = (0, -20, 4.3); cam.rotation_euler = (radians(90), 0, 0)
cena.render.filepath = os.path.join(S, 'medir-frente.png'); bpy.ops.render.render(write_still=True)
cam.location = (20, 0, 4.3); cam.rotation_euler = (radians(90), 0, radians(90))
cena.render.filepath = os.path.join(S, 'medir-lado.png'); bpy.ops.render.render(write_still=True)
open(os.path.join(S, 'medir-pronto.txt'), 'w').write('ok')

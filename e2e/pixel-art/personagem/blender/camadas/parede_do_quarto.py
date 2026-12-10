# A PAREDE DO QUARTO 3D NO TEMA "meshy" (09/12/2026): a do quarto 2D (o reboco creme, o rodapé de madeira e a cornija escura
# no alto), no lugar da parede verde do pacote do restaurante. Mesmas medidas da peça que ela substitui (restaurante/wall:
# 4 de largura, 4 de altura, 0,5 de espessura, centrada em x e z, a base em y = 0), para a cena montá-la igual.
# As cores saem do 2D (medidas na foto de dia do quarto); o reboco ganha uma textura leve, de manchas largas, como a pintura.
#   blender -b --factory-startup -P e2e/pixel-art/personagem/blender/camadas/parede_do_quarto.py
import bpy, os, random
from mathutils import Vector

AQUI = os.path.dirname(os.path.abspath(__file__))
SAI = os.path.abspath(os.path.join(AQUI, '..', '..', '..', '..', '..', 'web', 'public', 'quarto3d', 'meshy', 'parede.glb'))
REBOCO, RODAPE, CORNIJA = (236, 222, 196), (120, 76, 50), (92, 60, 44)


def lin(c):
    f = lambda v: (v / 255) / 12.92 if v / 255 <= 0.04045 else ((v / 255 + 0.055) / 1.055) ** 2.4
    return (f(c[0]), f(c[1]), f(c[2]), 1)


bpy.ops.wm.read_factory_settings(use_empty=True)

# a textura do reboco: manchas largas e suaves, poucos tons perto do creme (o 2D é pintado, não liso)
T = 256
img = bpy.data.images.new('reboco', T, T)
random.seed(7)
manchas = [(random.random() * T, random.random() * T, random.uniform(20, 70), random.uniform(-0.015, 0.015)) for _ in range(40)]
px = []
for y in range(T):
    for x in range(T):
        d = 0.0
        for mx, my, r, a in manchas:
            for ox in (-T, 0, T):
                for oy in (-T, 0, T):
                    q = ((x - mx - ox) ** 2 + (y - my - oy) ** 2) / (r * r)
                    if q < 1: d += a * (1 - q)
        # a imagem é de 8 bits (sRGB): a cor vai como está, sem passar para o linear (no linear ela saía escura)
        px.extend([min(1.0, max(0.0, v * (1 + d) / 255)) for v in REBOCO] + [1.0])
img.pixels = px
img.pack()


def material(nome, cor=None, textura=None):
    m = bpy.data.materials.new(nome); m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Roughness'].default_value = 0.95
    if textura:
        t = m.node_tree.nodes.new('ShaderNodeTexImage'); t.image = textura
        m.node_tree.links.new(t.outputs['Color'], b.inputs['Base Color'])
    else:
        b.inputs['Base Color'].default_value = lin(cor)
    return m


def caixa(nome, x0, x1, y0, y1, z0, z1, mat):
    bpy.ops.mesh.primitive_cube_add(size=1)
    o = bpy.context.object; o.name = nome
    # Blender: z é o alto; o glTF troca para y
    o.scale = (x1 - x0, z1 - z0, y1 - y0)
    o.location = ((x0 + x1) / 2, -(z0 + z1) / 2, (y0 + y1) / 2)
    bpy.ops.object.transform_apply(location=True, rotation=False, scale=True)
    o.data.materials.append(mat)
    return o


reboco = material('reboco', textura=img)
pecas = [
    caixa('reboco', -2, 2, 0, 4, -0.25, 0.25, reboco),
    # o rodapé sai um pouco da parede, como no 2D
    caixa('rodape', -2, 2, 0, 0.42, 0.25, 0.33, material('rodape', RODAPE)),
    caixa('rodape-topo', -2, 2, 0.42, 0.47, 0.25, 0.30, material('rodape-topo', tuple(int(c * 0.8) for c in RODAPE))),
    # a cornija: a faixa escura no alto (a moldura do quarto 2D)
    caixa('cornija', -2, 2, 3.7, 4.0, 0.25, 0.36, material('cornija', CORNIJA)),
]
# o reboco com a textura em coordenadas do mundo (a mancha continua de uma peça para a outra)
o = pecas[0]
uv = o.data.uv_layers.active.data
for p in o.data.polygons:
    for li in p.loop_indices:
        v = o.data.vertices[o.data.loops[li].vertex_index].co
        uv[li].uv = ((v.x + 2) / 2, v.z / 2)
bpy.ops.object.select_all(action='DESELECT')
for o in pecas: o.select_set(True)
bpy.context.view_layer.objects.active = pecas[0]
bpy.ops.object.join()
bpy.context.object.name = 'parede'
os.makedirs(os.path.dirname(SAI), exist_ok=True)
bpy.ops.export_scene.gltf(filepath=SAI, export_format='GLB', export_image_format='JPEG', export_jpeg_quality=90)
open(os.path.join(AQUI, 'saida', 'meshy-quarto', 'parede-pronto.txt'), 'w').write('ok')

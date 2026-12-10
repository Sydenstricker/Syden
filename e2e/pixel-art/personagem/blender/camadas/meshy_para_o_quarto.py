# As peças da Meshy (geradas a partir dos sprites do quarto 2D, 09/12/2026) prontas para o tema "meshy" do quarto 3D: cada
# uma na ALTURA que tem no quarto (a parede tem 3 e o coelho 1,1), centrada, com a base em y = 0, a textura de cor em 1024
# (a da Meshy vem em 4096, com normal e metal à parte, que o quarto não usa) e sem os outros mapas. A cama e o guarda-roupa
# são os do bake (a malha low poly com a cor da alta definição); estes já vêm com ~15 mil triângulos.
# Saída: web/public/quarto3d/meshy/<peça>.glb, e uma foto de frente de cada em blender/camadas/saida/meshy-quarto/.
#   blender -b --factory-startup -P e2e/pixel-art/personagem/blender/camadas/meshy_para_o_quarto.py
import bpy, os, math
from mathutils import Vector

AQUI = os.path.dirname(os.path.abspath(__file__))
ENT = os.path.join(AQUI, 'para-meshy', 'moveis')
SAI = os.path.abspath(os.path.join(AQUI, '..', '..', '..', '..', '..', 'web', 'public', 'quarto3d', 'meshy'))
FOTOS = os.path.join(AQUI, 'saida', 'meshy-quarto')
os.makedirs(SAI, exist_ok=True); os.makedirs(FOTOS, exist_ok=True)
log = open(os.path.join(FOTOS, 'log.txt'), 'w', encoding='utf-8')

# peça: (arquivo da Meshy, altura no quarto)
PECAS = {
    'cadeira': ('Meshy_AI_Pixel_Office_Chair_20261210_texture', 1.15),
    'abajur': ('Meshy_AI_Lamplit_Nightstand_20261210_texture', 1.3),
    'mesa': ('Meshy_AI_Pixel_Office_Desk_20261210_texture', 1.35),
    'planta-alta': ('Meshy_AI_Potted_Monstera_Plant_20261210_texture', 1.9),
    'planta-baixa': ('Meshy_AI_Pixel_Fern_Basket_20261210_texture', 0.8),
    'poltrona': ('Meshy_AI_Sage_Armchair_20261210_texture', 1.25),
    'ventilador': ('Meshy_AI_Vintage_Desk_Fan_20261210_texture', 1.4),
    'pufe': ('Meshy_AI_Stone_Sentinel_Core_20261210_texture', 0.5),
    'fone': ('Meshy_AI_Rustbound_Headphones_20261210_texture', 0.55),
    'quadro': ('Meshy_AI_Pixel_Art_Gallery_Wall_20261210_texture', 0.8),
    'cortica': ('Meshy_AI_Pinned_Memories_20261210_texture', 0.9),
    'prateleira': ('Meshy_AI_Enchanted_Shelf_Still_Life_20261210_texture', 0.7),
    'trofeus': ('Meshy_AI_Trophy_Display_Shelf_20261210_texture', 0.7),
    'janela': ('Meshy_AI_Curtained_Wooden_Window_20261210_texture', 1.7),
    'relogio': ('Meshy_AI_Melting_Clock_20261210_texture', 0.55),
    'violao': ('Meshy_AI_Pixel_Guitar_20261210_texture', 1.2),
    'neon': ('Meshy_AI_Pink_Bunny_Note_20261210_texture', 0.7),
    'porta': ('Meshy_AI_Rustic_Rabbit_Door_20261210_texture', 2.3),
    'prateleira-snacks': ('Meshy_AI_Pantry_Shelf_Jars_20261210_texture', 0.7),
    'prateleira-bar': ('Meshy_AI_Pantry_Shelves_20261210_texture', 0.7),
    # os objetos de cima dos móveis (para-meshy/objetos/): a altura aqui só normaliza; a cena os leva ao 'alto' do tema
    'pipoca': ('../objetos/Meshy_AI_Pixel_Popcorn_Bucket_20261210_texture', 0.35),
    'salgadinho': ('../objetos/Meshy_AI_Spilled_Treasure_Pouch_20261210_texture', 0.35),
    'videogame': ('../objetos/Meshy_AI_Shadow_Prowler_20261210_texture', 0.35),
}
# SO=relogio,violao processa só essas
if os.environ.get('SO'): PECAS = {k: v for k, v in PECAS.items() if k in os.environ['SO'].split(',')}

for peca, (arq, alto) in PECAS.items():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=os.path.join(ENT, arq + '.glb'))
    malhas = [o for o in bpy.data.objects if o.type == 'MESH']
    ob = malhas[0]
    if len(malhas) > 1:
        bpy.ops.object.select_all(action='DESELECT')
        for o in malhas: o.select_set(True)
        bpy.context.view_layer.objects.active = ob
        bpy.ops.object.join()
    # tira o pai (o nó raiz do glTF) mantendo a transformação, e aplica
    bpy.context.view_layer.objects.active = ob
    ob.select_set(True)
    bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM')
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    for o in list(bpy.data.objects):
        if o != ob: bpy.data.objects.remove(o, do_unlink=True)
    pts = [v.co for v in ob.data.vertices]
    mn = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
    mx = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
    s = alto / (mx.z - mn.z)
    c = (mn + mx) / 2
    for v in ob.data.vertices:
        v.co = Vector(((v.co.x - c.x) * s, (v.co.y - c.y) * s, (v.co.z - mn.z) * s))
    # o material: só a cor, em 1024
    cor = None
    for m in ob.data.materials:
        for n in m.node_tree.nodes:
            if n.type == 'BSDF_PRINCIPLED':
                lig = n.inputs['Base Color'].links
                if lig and lig[0].from_node.type == 'TEX_IMAGE': cor = lig[0].from_node.image
    mat = bpy.data.materials.new(peca); mat.use_nodes = True
    bsdf = mat.node_tree.nodes['Principled BSDF']
    bsdf.inputs['Roughness'].default_value = 0.85; bsdf.inputs['Metallic'].default_value = 0.0
    if cor:
        cor.scale(1024, 1024)
        tex = mat.node_tree.nodes.new('ShaderNodeTexImage'); tex.image = cor
        mat.node_tree.links.new(tex.outputs['Color'], bsdf.inputs['Base Color'])
    ob.data.materials.clear(); ob.data.materials.append(mat)
    tris = sum(len(p.vertices) - 2 for p in ob.data.polygons)
    bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True)
    bpy.ops.export_scene.gltf(filepath=os.path.join(SAI, peca + '.glb'), use_selection=True, export_format='GLB',
                              export_image_format='JPEG', export_jpeg_quality=85)
    tam = [round((mx[i] - mn[i]) * s, 2) for i in range(3)]
    log.write(f'{peca}: {tris} triângulos, {tam} (x, profundidade, altura), cor {cor.name if cor else "-"}\n'); log.flush()
    # a foto de frente (a frente do glTF é +z, aqui -y), para conferir qual é qual e o lado
    cena = bpy.context.scene
    motores = [e.identifier for e in bpy.types.RenderSettings.bl_rna.properties['engine'].enum_items]
    cena.render.engine = 'BLENDER_EEVEE_NEXT' if 'BLENDER_EEVEE_NEXT' in motores else 'BLENDER_EEVEE'
    cena.render.resolution_x = cena.render.resolution_y = 300
    w = bpy.data.worlds.new('w'); cena.world = w; w.use_nodes = True
    w.node_tree.nodes['Background'].inputs[0].default_value = (0.85, 0.85, 0.87, 1)
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); cena.collection.objects.link(cam); cena.camera = cam
    cam.data.type = 'ORTHO'; cam.data.ortho_scale = max(tam) * 1.2
    alvo = Vector((0, 0, alto / 2)); a = math.radians(30)
    cam.location = alvo + Vector((math.sin(a) * 10, -math.cos(a) * 10, 4))
    cam.rotation_euler = (alvo - cam.location).to_track_quat('-Z', 'Y').to_euler()
    cena.render.filepath = os.path.join(FOTOS, peca + '.png')
    bpy.ops.render.render(write_still=True)

open(os.path.join(FOTOS, 'pronto.txt'), 'w').write('ok')

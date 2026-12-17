# Builds the salon wall in Blender from layout.json and renders it.
#
#   Blender -b --factory-startup -P video/wall/wall.py -- --out video/wall/render --res 3840 --samples 128 --pass on,off,mask
#
# Passes:
#   on    the room with every light on (this week's frames under their picture lights)
#   off   the same room with the picture lights and spots off (for the opening)
#   mask  white where the painted wall shows, black elsewhere: the composer paints the
#         week's wall colour through it, so one render gives every colour
# It also writes slots.json: where each frame's canvas and outer edge fall in the image,
# as fractions of its width and height.
import bpy, bmesh, json, math, os, sys
from mathutils import Vector
from bpy_extras.object_utils import world_to_camera_view

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
opt = {'out': 'video/wall/render', 'res': '1920', 'samples': '64', 'pass': 'on', 'layout': None, 'region': None, 'name': None, 'device': 'gpu'}
for i in range(0, len(argv), 2):
    opt[argv[i].lstrip('-')] = argv[i + 1]
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))
LAYOUT = json.load(open(opt['layout'] or os.path.join(HERE, 'layout.json')))
OUT = os.path.abspath(opt['out'])
os.makedirs(OUT, exist_ok=True)
CM = 0.01

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
col = scene.collection

# ── Materials ────────────────────────────────────────────────────────────────
def principled(name, color, rough=0.5, metal=0.0, coat=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*color, 1)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    if coat: b.inputs['Coat Weight'].default_value = coat
    return m

def add_noise(m, scale, detail, lo, hi, target='Base Color', bump=0.0, bump_dist=0.002):
    """Vary a material's colour (or roughness) with noise, and optionally bump it."""
    nt = m.node_tree
    b = nt.nodes['Principled BSDF']
    tc = nt.nodes.new('ShaderNodeTexCoord')
    n = nt.nodes.new('ShaderNodeTexNoise')
    n.inputs['Scale'].default_value = scale
    n.inputs['Detail'].default_value = detail
    nt.links.new(tc.outputs['Object'], n.inputs['Vector'])
    if target == 'Base Color':
        ramp = nt.nodes.new('ShaderNodeValToRGB')
        ramp.color_ramp.elements[0].color = (*lo, 1)
        ramp.color_ramp.elements[1].color = (*hi, 1)
        nt.links.new(n.outputs['Fac'], ramp.inputs['Fac'])
        nt.links.new(ramp.outputs['Color'], b.inputs['Base Color'])
    else:
        mr = nt.nodes.new('ShaderNodeMapRange')
        mr.inputs['To Min'].default_value = lo
        mr.inputs['To Max'].default_value = hi
        nt.links.new(n.outputs['Fac'], mr.inputs['Value'])
        nt.links.new(mr.outputs['Result'], b.inputs[target])
    if bump:
        bn = nt.nodes.new('ShaderNodeBump')
        bn.inputs['Strength'].default_value = bump
        bn.inputs['Distance'].default_value = bump_dist
        n2 = nt.nodes.new('ShaderNodeTexNoise')
        n2.inputs['Scale'].default_value = scale * 8
        n2.inputs['Detail'].default_value = 12
        nt.links.new(tc.outputs['Object'], n2.inputs['Vector'])
        nt.links.new(n2.outputs['Fac'], bn.inputs['Height'])
        nt.links.new(bn.outputs['Normal'], b.inputs['Normal'])
    return m

MAT = {}
# The wall is painted a light neutral grey; the composer gives it the week's colour.
MAT['wall'] = add_noise(principled('wall', (0.62, 0.62, 0.62), rough=0.93), 0.6, 4, (0.6, 0.6, 0.6), (0.64, 0.64, 0.64), bump=0.06, bump_dist=0.003)
MAT['skirting'] = principled('skirting', (0.78, 0.76, 0.72), rough=0.45)
MAT['gilt'] = add_noise(principled('gilt', (0.83, 0.6, 0.27), rough=0.28, metal=1.0), 40, 6, (0.62, 0.42, 0.16), (0.9, 0.68, 0.32), bump=0.25, bump_dist=0.004)
MAT['gilt_dark'] = principled('gilt_dark', (0.35, 0.22, 0.08), rough=0.45, metal=1.0)
MAT['black'] = principled('black', (0.018, 0.017, 0.016), rough=0.38, coat=0.2)
MAT['white'] = principled('white', (0.82, 0.8, 0.76), rough=0.55)
MAT['oak'] = add_noise(principled('oak', (0.5, 0.33, 0.17), rough=0.5), 3, 8, (0.42, 0.27, 0.13), (0.6, 0.41, 0.22), bump=0.1)
MAT['walnut'] = add_noise(principled('walnut', (0.12, 0.065, 0.035), rough=0.4, coat=0.3), 3, 8, (0.09, 0.05, 0.025), (0.17, 0.095, 0.05), bump=0.08)
MAT['silver'] = add_noise(principled('silver', (0.78, 0.78, 0.8), rough=0.3, metal=1.0), 40, 6, (0.6, 0.6, 0.62), (0.85, 0.85, 0.87), bump=0.2, bump_dist=0.004)
MAT['mount'] = add_noise(principled('mount', (0.86, 0.85, 0.81), rough=0.92), 80, 6, (0.84, 0.83, 0.79), (0.88, 0.87, 0.83))
MAT['canvas'] = principled('canvas', (0.88, 0.88, 0.88), rough=0.95)
MAT['brass'] = add_noise(principled('brass', (0.78, 0.6, 0.3), rough=0.25, metal=1.0), 20, 4, (0.7, 0.52, 0.25), (0.85, 0.66, 0.35))

# A pale oak floor of long boards running towards the wall.
def floor_material():
    m = principled('floor', (0.45, 0.32, 0.2), rough=0.32, coat=0.15)
    nt = m.node_tree
    b = nt.nodes['Principled BSDF']
    tc = nt.nodes.new('ShaderNodeTexCoord')
    mp = nt.nodes.new('ShaderNodeMapping')
    mp.inputs['Rotation'].default_value = (0, 0, math.pi / 2)
    nt.links.new(tc.outputs['Object'], mp.inputs['Vector'])
    br = nt.nodes.new('ShaderNodeTexBrick')
    br.inputs['Scale'].default_value = 0.6
    br.inputs['Mortar Size'].default_value = 0.004
    br.inputs['Brick Width'].default_value = 3.2
    br.inputs['Row Height'].default_value = 0.22
    br.inputs['Color1'].default_value = (0.5, 0.36, 0.22, 1)
    br.inputs['Color2'].default_value = (0.4, 0.28, 0.16, 1)
    br.inputs['Mortar'].default_value = (0.12, 0.08, 0.05, 1)
    nt.links.new(mp.outputs['Vector'], br.inputs['Vector'])
    wv = nt.nodes.new('ShaderNodeTexWave')
    wv.inputs['Scale'].default_value = 3
    wv.inputs['Distortion'].default_value = 8
    wv.inputs['Detail'].default_value = 6
    nt.links.new(mp.outputs['Vector'], wv.inputs['Vector'])
    mix = nt.nodes.new('ShaderNodeMix')
    mix.data_type = 'RGBA'
    mix.blend_type = 'MULTIPLY'
    mix.inputs['Factor'].default_value = 0.35
    nt.links.new(br.outputs['Color'], mix.inputs['A'])
    nt.links.new(wv.outputs['Color'], mix.inputs['B'])
    nt.links.new(mix.outputs['Result'], b.inputs['Base Color'])
    return m
MAT['floor'] = floor_material()

# A painting, varnished, with a little impasto: a whole museum painting from art/, or a
# crop of a plate.
def painting_material(f):
    if f.get('art'):
        src, crop = os.path.join(HERE, 'art', f['art']), f.get('crop') or {'x': 0, 'y': 0, 'w': 1, 'h': 1}
    else:
        src, crop = os.path.join(ROOT, 'assets', 'plates', f"{f['plate']}.jpg"), f['crop']
    m = principled(f'paint-{f["id"]}', (1, 1, 1), rough=0.42, coat=0.25)
    nt = m.node_tree
    b = nt.nodes['Principled BSDF']
    tc = nt.nodes.new('ShaderNodeTexCoord')
    mp = nt.nodes.new('ShaderNodeMapping')
    mp.inputs['Location'].default_value = (crop['x'], 1 - crop['y'] - crop['h'], 0)
    mp.inputs['Scale'].default_value = (crop['w'], crop['h'], 1)
    nt.links.new(tc.outputs['UV'], mp.inputs['Vector'])
    img = nt.nodes.new('ShaderNodeTexImage')
    img.image = bpy.data.images.load(src, check_existing=True)
    img.extension = 'EXTEND'
    nt.links.new(mp.outputs['Vector'], img.inputs['Vector'])
    # The plates are soft photographs; paint reads richer, so add contrast and colour.
    bc = nt.nodes.new('ShaderNodeBrightContrast')
    museum = bool(f.get('art'))
    bc.inputs['Bright'].default_value = 0.0 if museum else -0.06
    bc.inputs['Contrast'].default_value = 0.08 if museum else 0.3
    hs = nt.nodes.new('ShaderNodeHueSaturation')
    hs.inputs['Saturation'].default_value = 1.0 if museum else 1.3
    nt.links.new(img.outputs['Color'], bc.inputs['Color'])
    nt.links.new(bc.outputs['Color'], hs.inputs['Color'])
    nt.links.new(hs.outputs['Color'], b.inputs['Base Color'])
    bn = nt.nodes.new('ShaderNodeBump')
    bn.inputs['Strength'].default_value = 0.12 if museum else 0.35
    bn.inputs['Distance'].default_value = 0.002
    nt.links.new(img.outputs['Color'], bn.inputs['Height'])
    nt.links.new(bn.outputs['Normal'], b.inputs['Normal'])
    return m

# ── Geometry ────────────────────────────────────────────────────────────────
def mesh(name, verts, faces, mat, uv=False, bevel=0.0, segments=3):
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces)
    if uv:
        layer = me.uv_layers.new()
        for poly in me.polygons:
            for li in poly.loop_indices:
                v = me.vertices[me.loops[li].vertex_index].co
                layer.data[li].uv = (0 if v.x <= min(p[0] for p in verts) + 1e-6 else 1, 0 if v.z <= min(p[2] for p in verts) + 1e-6 else 1)
    bm = bmesh.new(); bm.from_mesh(me)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me); bm.free()
    me.materials.append(mat)
    ob = bpy.data.objects.new(name, me)
    col.objects.link(ob)
    if bevel > 0:
        mod = ob.modifiers.new('bevel', 'BEVEL')
        mod.width = bevel
        mod.segments = segments
        mod.limit_method = 'ANGLE'
        mod.harden_normals = False
    for p in me.polygons: p.use_smooth = True
    return ob

def box(name, x0, x1, y0, y1, z0, z1, mat, bevel=0.0):
    v = [(x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0), (x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)]
    f = [(0, 1, 2, 3), (4, 7, 6, 5), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)]
    return mesh(name, v, f, mat, bevel=bevel)

def ring(name, cx, cz, ow, oh, iw, ih, yf, yb, mat, bevel=0.0):
    """A rectangular ring (a frame moulding): outer w/h, inner opening w/h, front y and back y."""
    o = [(-ow / 2, -oh / 2), (ow / 2, -oh / 2), (ow / 2, oh / 2), (-ow / 2, oh / 2)]
    n = [(-iw / 2, -ih / 2), (iw / 2, -ih / 2), (iw / 2, ih / 2), (-iw / 2, ih / 2)]
    v = [(cx + x, yf, cz + z) for x, z in o] + [(cx + x, yf, cz + z) for x, z in n] + \
        [(cx + x, yb, cz + z) for x, z in o] + [(cx + x, yb, cz + z) for x, z in n]
    f = []
    for i in range(4):
        j = (i + 1) % 4
        f += [(i, j, 4 + j, 4 + i), (8 + i, 12 + i, 12 + j, 8 + j), (i, 8 + i, 8 + j, j), (4 + i, 4 + j, 12 + j, 12 + i)]
    return mesh(name, v, f, mat, bevel=bevel)

def plane(name, cx, cz, w, h, y, mat):
    v = [(cx - w / 2, y, cz - h / 2), (cx + w / 2, y, cz - h / 2), (cx + w / 2, y, cz + h / 2), (cx - w / 2, y, cz + h / 2)]
    return mesh(name, v, [(0, 1, 2, 3)], mat, uv=True)

V = LAYOUT['view']
WX0, WX1 = (V['x0'] - 300) * CM, (V['x1'] + 300) * CM
box('wall', WX0, WX1, 0, 0.3, -0.2, 9.5, MAT['wall'])
box('skirting', WX0, WX1, -0.022, 0.0, 0.0, 0.17, MAT['skirting'], bevel=0.004)
box('floor', WX0, WX1, -45, 0.3, -0.05, 0.0, MAT['floor'])

lit_frames = []
for f in LAYOUT['frames']:
    cx, cz = f['x'] * CM, f['z'] * CM
    ow, oh, m, p, d = f['outerW'] * CM, f['outerH'] * CM, f['moulding'] * CM, f['mount'] * CM, f['depth'] * CM
    st = f['style']
    mat = MAT[st]
    ow_in, oh_in = ow - 2 * m, oh - 2 * m
    lip = m * 0.32
    yb = -0.004                                    # frames stand off the wall a little
    ring(f'{f["id"]}-mould', cx, cz, ow, oh, ow_in + 2 * lip, oh_in + 2 * lip, -d, yb, mat, bevel=min(m * 0.22, 0.012))
    ring(f'{f["id"]}-lip', cx, cz, ow_in + 2 * lip, oh_in + 2 * lip, ow_in, oh_in, -d * 0.6, yb, MAT['gilt_dark'] if st == 'gilt' else mat, bevel=min(lip * 0.3, 0.004))
    if st in ('gilt', 'silver'):
        bead_o, bead_i = ow - 2 * m * 0.42, ow - 2 * m * 0.52
        ring(f'{f["id"]}-bead', cx, cz, bead_o, oh - (ow - bead_o), bead_i, oh - (ow - bead_i), -d - 0.004, -d + 0.002, mat, bevel=0.0015)
    if p > 0:
        ring(f'{f["id"]}-mount', cx, cz, ow_in, oh_in, f['artW'] * CM, f['artH'] * CM, -0.012, -0.008, MAT['mount'], bevel=0.0012)
    art_y = -0.007 if p > 0 else -d * 0.55
    art_mat = painting_material(f) if f['kind'] == 'painting' else MAT['canvas']
    aw, ah = (f['artW'] * CM, f['artH'] * CM) if p > 0 else (ow_in + 0.002, oh_in + 0.002)
    plane(f'{f["id"]}-art', cx, cz, aw, ah, art_y, art_mat)
    box(f'{f["id"]}-back', cx - ow_in / 2, cx + ow_in / 2, art_y + 0.0005, yb, cz - oh_in / 2, cz + oh_in / 2, MAT['black'])
    if f['kind'] == 'lit':
        lit_frames.append(f)
        # A brass picture light on an arm above the frame.
        top = cz + oh / 2
        bw = ow * 0.48
        box(f'{f["id"]}-arm1', cx - bw * 0.36 - 0.006, cx - bw * 0.36 + 0.006, -0.17, -d, top - 0.01, top + 0.012, MAT['brass'], bevel=0.003)
        box(f'{f["id"]}-arm2', cx + bw * 0.36 - 0.006, cx + bw * 0.36 + 0.006, -0.17, -d, top - 0.01, top + 0.012, MAT['brass'], bevel=0.003)
        box(f'{f["id"]}-bar', cx - bw / 2, cx + bw / 2, -0.2, -0.15, top + 0.0, top + 0.045, MAT['brass'], bevel=0.012)

# ── Lights ──────────────────────────────────────────────────────────────────
def light(name, kind, loc, energy, color, size=None, size_y=None, aim=None, rot_x=None, spot=None):
    ld = bpy.data.lights.new(name, kind)
    ld.energy = energy
    ld.color = color
    if kind == 'AREA':
        ld.shape = 'RECTANGLE'
        ld.size, ld.size_y = size, size_y
    if kind == 'SPOT':
        ld.spot_size, ld.spot_blend = spot
        ld.shadow_soft_size = 0.08
    ob = bpy.data.objects.new(name, ld)
    ob.location = loc
    if aim is not None:
        ob.rotation_euler = (Vector(aim) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    elif rot_x is not None:
        ob.rotation_euler = (math.radians(rot_x), 0, 0)
    col.objects.link(ob)
    return ob

WARM, PICTURE = (1.0, 0.9, 0.78), (1.0, 0.8, 0.6)
mid_x = (V['x0'] + V['x1']) / 2 * CM
# Ceiling track spots every 1.3 m give the soft pools of a real gallery; a weak wash
# from the room fills the shadows.
GENERAL = [light('fill', 'AREA', (mid_x, -24, 3.6), 520, (0.95, 0.95, 1.0), size=24, size_y=12, rot_x=90),
           light('wash', 'AREA', (mid_x, -1.6, 8.8), 180, WARM, size=20, size_y=1.2, rot_x=30)]
x = V['x0'] * CM - 0.4
while x < V['x1'] * CM + 0.6:
    GENERAL.append(light(f'track-{x:.1f}', 'SPOT', (x, -3.0, 7.9), 2300, WARM, aim=(x + 0.15, 0, 2.5), spot=(math.radians(66), 0.85)))
    x += 1.3
PICTURE_LIGHTS = []
for f in lit_frames:
    cx, cz = f['x'] * CM, f['z'] * CM
    top = cz + f['outerH'] * CM / 2
    PICTURE_LIGHTS.append(light(f'pl-{f["id"]}', 'AREA', (cx, -0.18, top - 0.004), 60, PICTURE, size=f['outerW'] * CM * 0.44, size_y=0.025, rot_x=24))
    PICTURE_LIGHTS.append(light(f'spot-{f["id"]}', 'SPOT', (cx, -3.2, 7.4), 3200, PICTURE, aim=(cx, 0, cz - 0.05), spot=(math.radians(15), 0.45)))

world = bpy.data.worlds.new('world')
world.use_nodes = True
world.node_tree.nodes['Background'].inputs['Color'].default_value = (0.012, 0.01, 0.009, 1)
scene.world = world

# ── Camera: a long lens, straight on, framing the 16:9 view of the wall ──────
LENS, SENSOR = 85.0, 36.0
W_view = (V['x1'] - V['x0']) * CM
dist = (W_view / 2) / math.tan(math.atan((SENSOR / 2) / LENS))
cam_d = bpy.data.cameras.new('cam')
cam_d.lens, cam_d.sensor_width, cam_d.sensor_fit = LENS, SENSOR, 'HORIZONTAL'
cam_d.clip_end = 200
cam = bpy.data.objects.new('cam', cam_d)
cam.location = (mid_x, -dist, (V['z0'] + V['z1']) / 2 * CM)
cam.rotation_euler = (math.pi / 2, 0, 0)
col.objects.link(cam)
scene.camera = cam

# ── Render settings ─────────────────────────────────────────────────────────
res = int(opt['res'])
scene.render.engine = 'CYCLES'
scene.render.resolution_x, scene.render.resolution_y = res, round(res * 9 / 16)
scene.render.resolution_percentage = 100
try:
    if opt['device'] != 'gpu': raise RuntimeError('CPU chosen')
    prefs = bpy.context.preferences.addons['cycles'].preferences
    prefs.compute_device_type = 'METAL'
    prefs.get_devices()
    for dev in prefs.devices: dev.use = True
    scene.cycles.device = 'GPU'
except Exception as e:
    print('GPU not available, using CPU:', e)
scene.cycles.use_adaptive_sampling = True
scene.cycles.max_bounces = 6
scene.view_settings.view_transform = 'AgX'
scene.view_settings.look = 'AgX - Medium High Contrast'
scene.view_settings.exposure = float(opt.get('exposure', -1.0))

if opt['region']:
    x0, y0, x1, y1 = [float(v) for v in opt['region'].split(',')]
    scene.render.use_border, scene.render.use_crop_to_border = True, True
    scene.render.border_min_x, scene.render.border_max_x = x0, x1
    scene.render.border_min_y, scene.render.border_max_y = 1 - y1, 1 - y0

def render(path, fmt='JPEG', color='RGB', quality=92):
    scene.render.image_settings.file_format = fmt
    scene.render.image_settings.color_mode = color
    if fmt == 'JPEG': scene.render.image_settings.quality = quality
    if fmt == 'PNG': scene.render.image_settings.color_depth = '8'
    scene.render.filepath = path
    try:
        bpy.ops.render.render(write_still=True)
    except RuntimeError as e:
        # The Metal GPU sometimes faults; render that pass again on the CPU.
        if scene.cycles.device != 'GPU': raise
        print('GPU render failed, retrying on the CPU:', str(e).splitlines()[0])
        scene.cycles.device = 'CPU'
        bpy.ops.render.render(write_still=True)
    print('wrote', path)

name = opt['name'] or ''
for p in opt['pass'].split(','):
    if p in ('on', 'off') or p[:2] == 'on' and p[2:].isdigit():
        # on: every picture light; onN: the first N lit frames; off: none.
        k = len(lit_frames) if p == 'on' else 0 if p == 'off' else int(p[2:])
        for i, l in enumerate(PICTURE_LIGHTS): l.hide_render = (i // 2) >= k
        scene.cycles.samples = int(opt['samples'])
        scene.cycles.use_denoising = True
        render(os.path.join(OUT, f'{p}{name}.jpg'))
    elif p == 'mask':
        # Emission only: the wall white, everything else black, no lights.
        white = bpy.data.materials.new('mask-white'); white.use_nodes = True
        black = bpy.data.materials.new('mask-black'); black.use_nodes = True
        for m_, c_ in ((white, 1.0), (black, 0.0)):
            nt = m_.node_tree
            for n_ in list(nt.nodes): nt.nodes.remove(n_)
            em = nt.nodes.new('ShaderNodeEmission'); em.inputs['Color'].default_value = (c_, c_, c_, 1)
            out = nt.nodes.new('ShaderNodeOutputMaterial'); nt.links.new(em.outputs['Emission'], out.inputs['Surface'])
        for ob in scene.objects:
            if ob.type == 'MESH':
                ob.data.materials.clear(); ob.data.materials.append(white if ob.name == 'wall' else black)
            if ob.type == 'LIGHT': ob.hide_render = True
        world.node_tree.nodes['Background'].inputs['Color'].default_value = (0, 0, 0, 1)
        scene.view_settings.view_transform, scene.view_settings.look, scene.view_settings.exposure = 'Standard', 'None', 0
        scene.cycles.samples, scene.cycles.use_denoising = 16, False
        render(os.path.join(OUT, f'mask{name}.png'), fmt='PNG', color='BW')

# ── Where each frame falls in the image ─────────────────────────────────────
def rect(cx, cz, w, h, y):
    pts = [world_to_camera_view(scene, cam, Vector((cx + sx * w / 2, y, cz + sz * h / 2))) for sx in (-1, 1) for sz in (-1, 1)]
    xs, ys = [p.x for p in pts], [1 - p.y for p in pts]
    return {'x': round(min(xs), 6), 'y': round(min(ys), 6), 'w': round(max(xs) - min(xs), 6), 'h': round(max(ys) - min(ys), 6)}
slots = []
for f in LAYOUT['frames']:
    cx, cz = f['x'] * CM, f['z'] * CM
    p = f['mount'] * CM
    ow_in, oh_in = (f['outerW'] - 2 * f['moulding']) * CM, (f['outerH'] - 2 * f['moulding']) * CM
    aw, ah = (f['artW'] * CM, f['artH'] * CM) if p > 0 else (ow_in, oh_in)
    slots.append({'id': f['id'], 'kind': f['kind'], 'slot': f.get('slot'), 'style': f['style'],
                  'art': rect(cx, cz, aw, ah, -0.007), 'outer': rect(cx, cz, f['outerW'] * CM, f['outerH'] * CM, -f['depth'] * CM)})
T = LAYOUT['title']
json.dump({'seed': LAYOUT['seed'], 'aspect': 16 / 9, 'title': rect((T['x0'] + T['x1']) / 2 * CM, (T['z0'] + T['z1']) / 2 * CM, (T['x1'] - T['x0']) * CM, (T['z1'] - T['z0']) * CM, 0),
           'frames': slots}, open(os.path.join(OUT, 'slots.json'), 'w'), indent=1)
print('wrote slots.json')

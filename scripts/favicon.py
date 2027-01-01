# The favicon's scene: a white cube cut by two dark bands, so that it is both a
# capital E and the office block, seen in true isometric. Run by
# make-favicon.mjs:
#
#   blender -b -P scripts/favicon.py -- <pixels> <out.png>
import math
import sys

import bpy
from mathutils import Vector

PIXELS, OUT = sys.argv[sys.argv.index("--") + 1 :]

SLAB = 0.33  # the E's three bars
BAND = 0.33  # the gaps between them
SIDE = 3 * SLAB + 2 * BAND
HALF = SIDE / 2
SPINE = 0.40  # the E's upright
FRAME = 3.05  # width of the picture, in scene units

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene


def material(color):
    m = bpy.data.materials.new("m")
    m.use_nodes = True
    s = m.node_tree.nodes["Principled BSDF"]
    s.inputs["Base Color"].default_value = (*color, 1)
    s.inputs["Roughness"].default_value = 0.7
    return m


def box(x0, x1, y0, y1, z0, z1, mat):
    at = ((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2)
    bpy.ops.mesh.primitive_cube_add(size=1, location=at)
    o = bpy.context.object
    o.scale = (x1 - x0, y1 - y0, z1 - z0)
    bpy.ops.object.transform_apply(scale=True)
    o.data.materials.append(mat)
    return o


white = material((0.92, 0.92, 0.91))
dark = material((0.035, 0.045, 0.055))

# The block: a cube, less its bands
block = box(-HALF, HALF, -HALF, HALF, 0, SIDE, white)
for z in (SLAB, 2 * SLAB + BAND):
    band = box(SPINE - HALF, HALF + 1, -HALF - 1, HALF + 1, z, z + BAND, dark)
    band.hide_render = True
    cut = block.modifiers.new("cut", "BOOLEAN")
    cut.object, cut.solver, cut.material_mode = band, "EXACT", "TRANSFER"
bevel = block.modifiers.new("bevel", "BEVEL")
bevel.width, bevel.segments, bevel.limit_method = 0.014, 4, "ANGLE"

bpy.ops.mesh.primitive_plane_add(size=80)
bpy.context.object.data.materials.append(material((0.8, 0.82, 0.84)))


def aim(o, direction):
    o.rotation_euler = direction.to_track_quat("Z", "Y").to_euler()
    scene.collection.objects.link(o)


sun = bpy.data.lights.new("sun", "SUN")
sun.energy, sun.angle, sun.color = 2.9, math.radians(7), (1, 0.98, 0.95)
aim(bpy.data.objects.new("sun", sun), Vector((-0.75, -0.45, 0.9)))

scene.world = bpy.data.worlds.new("sky")
scene.world.use_nodes = True
sky = scene.world.node_tree.nodes["Background"]
sky.inputs[0].default_value = (0.8, 0.89, 1, 1)
sky.inputs[1].default_value = 0.3

camera = bpy.data.cameras.new("camera")
camera.type, camera.ortho_scale, camera.clip_end = "ORTHO", FRAME, 200
scene.camera = bpy.data.objects.new("camera", camera)
isometric = Vector((1, -1, 1)).normalized()
scene.camera.location = Vector((0, 0, HALF)) + isometric * 30
aim(scene.camera, isometric)

scene.render.engine = "CYCLES"
scene.cycles.samples = 128
scene.cycles.use_denoising = True
prefs = bpy.context.preferences.addons["cycles"].preferences
if sys.platform == "darwin":
    prefs.compute_device_type = "METAL"
    prefs.get_devices()
    for d in prefs.devices:
        d.use = d.type == "METAL"
    scene.cycles.device = "GPU"
scene.view_settings.view_transform = "Standard"
scene.render.resolution_x = scene.render.resolution_y = int(PIXELS)
scene.render.filepath = OUT
bpy.ops.render.render(write_still=True)

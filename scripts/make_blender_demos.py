"""Build three original studio shots. Run with Blender 5 in background, passing an output directory."""

import bpy
import math
import sys
from pathlib import Path
from mathutils import Vector
from math import pi, sin, cos

OUT = Path(sys.argv[sys.argv.index("--") + 1]).resolve()
FPS, END = 24, 72


def mat(name, rgb, rough=0.42, metal=0):
    m = bpy.data.materials.new(name)
    m.diffuse_color = (*rgb, 1)
    m.use_nodes = True
    node = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    for k, v in (("Base Color", (*rgb, 1)), ("Roughness", rough), ("Metallic", metal)):
        node.inputs[k].default_value = v
    return m


def finish(name, material, smooth=False):
    obj = bpy.context.object
    obj.name = name
    obj.data.materials.append(material)
    if smooth:
        for poly in obj.data.polygons:
            poly.use_smooth = True
    return obj


def block(name, loc, size, material, bevel=0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    obj = finish(name, material)
    obj.dimensions = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if bevel:
        mod = obj.modifiers.new("Soft edge", "BEVEL")
        mod.width = bevel
        mod.segments = 4
        obj.modifiers.new("Face normals", "WEIGHTED_NORMAL")
    return obj


def tube(name, a, b, radius, material, top=None):
    a, b = Vector(a), Vector(b)
    bpy.ops.mesh.primitive_cone_add(
        vertices=32,
        radius1=radius,
        radius2=radius if top is None else top,
        depth=(b - a).length,
        location=(a + b) / 2,
    )
    obj = finish(name, material, True)
    obj.rotation_euler = (b - a).to_track_quat("Z", "Y").to_euler()
    return obj


def revolved(name, xy, profile, material):
    n = 64
    verts = [
        (xy[0] + r * cos(2 * pi * i / n), xy[1] + r * sin(2 * pi * i / n), z)
        for z, r in profile
        for i in range(n)
    ]
    faces = [
        (j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i)
        for j in range(len(profile) - 1)
        for i in range(n)
    ]
    faces.extend([tuple(reversed(range(n))), tuple(range(len(verts) - n, len(verts)))])
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    mesh.materials.append(material)
    for poly in mesh.polygons:
        poly.use_smooth = True
    return obj


def type_on_front(text, pos, size, material):
    bpy.ops.object.text_add(location=pos, rotation=(pi / 2, 0, 0))
    obj = bpy.context.object
    obj.data.body = text
    obj.data.align_x = "CENTER"
    obj.data.size = size
    obj.data.materials.append(material)


def bottles():
    ground = mat("Seafoam plaster", (0.29, 0.48, 0.44))
    block("Studio floor", (0, 0, -0.10), (200, 200, 0.20), ground)
    paper = mat("Uncoated paper", (0.92, 0.82, 0.56))
    ink = mat("Botanical ink", (0.015, 0.095, 0.065))
    for x, y, tint, title in [
        (-0.45, 0.08, (0.022, 0.18, 0.11), "LIME"),
        (0.53, 0.34, (0.38, 0.10, 0.027), "YUZU"),
    ]:
        glass = mat(title + " satin enamel", tint, 0.19, 0.25)
        revolved(
            title + " bottle",
            (x, y),
            [
                (0, 0.25),
                (0.025, 0.31),
                (0.09, 0.34),
                (0.17, 0.35),
                (1.24, 0.35),
                (1.34, 0.34),
                (1.43, 0.30),
                (1.55, 0.19),
                (1.65, 0.115),
                (1.91, 0.115),
                (1.96, 0.135),
            ],
            glass,
        )
        revolved("Printed sleeve", (x, y), [(0.35, 0.351), (0.87, 0.351)], paper)
        revolved("Screw cap", (x, y), [(1.92, 0.145), (2.045, 0.145), (2.06, 0.137)], ink)
        for i in range(26):
            a = i * 2 * pi / 26
            xx = x + 0.144 * cos(a)
            yy = y + 0.144 * sin(a)
            tube("Cap knurl", (xx, yy, 1.94), (xx, yy, 2.03), 0.006, ink)
        type_on_front(title, (x, y - 0.354, 0.61), 0.125, ink)
        type_on_front("S O D A", (x, y - 0.355, 0.48), 0.056, ink)
    return (0, 0.15, 1), (-1.1, -5.9, 2.45), (1.1, -5.7, 2.18), 44


def chair():
    wood = mat("Honey oak", (0.43, 0.19, 0.065), 0.38)
    seat = mat("Walnut seat", (0.24, 0.09, 0.033), 0.35)
    floor = mat("Sandstone", (0.58, 0.45, 0.31))
    plaster = mat("Limestone plaster", (0.70, 0.65, 0.54))
    block("Floor", (0, 0, -0.1), (80, 80, 0.2), floor)
    block("Wall", (0, 3.3, 3), (40, 0.14, 6), plaster)
    block("Baseboard", (0, 3.18, 0.095), (40, 0.08, 0.19), wood, 0.013)
    block("Sculpted seat", (0, 0, 1.02), (1.27, 1.16, 0.16), seat, 0.105)
    for x in (-1, 1):
        for y in (-1, 1):
            tube(
                "Splayed oak leg", (0.61 * x, 0.52 * y, 0.02), (0.46 * x, 0.40 * y, 1.02), 0.047, wood, 0.071
            )
        tube("Back upright", (0.49 * x, 0.42, 1.04), (0.55 * x, 0.58, 2.08), 0.055, wood)
        tube("Side stretcher", (0.555 * x, -0.46, 0.36), (0.555 * x, 0.46, 0.36), 0.031, wood)
    tube("Cross stretcher", (-0.55, 0, 0.36), (0.55, 0, 0.36), 0.033, wood)
    for x in (-0.34, -0.17, 0, 0.17, 0.34):
        tube("Back spindle", (x, 0.43, 1.08), (x * 1.1, 0.56, 1.96), 0.022, wood, 0.031)
    block("Rounded back rail", (0, 0.575, 2.02), (1.24, 0.14, 0.21), seat, 0.065)
    return (0, 0, 1.03), (2.8, -4.7, 2.55), (1.5, -5.1, 2.16), 44


def bicycle():
    rubber = mat("Graphite rubber", (0.021, 0.025, 0.026), 0.65)
    alloy = mat("Brushed alloy", (0.48, 0.53, 0.55), 0.26, 0.8)
    frame = mat("Saffron powder coat", (0.82, 0.25, 0.019), 0.30, 0.4)
    floor = mat("Blue grey concrete", (0.27, 0.35, 0.39))
    block("Pavement", (0, 0, -0.11), (200, 200, 0.20), floor)
    for x in (-1.9, 1.9):
        block("Pavement joint", (x, 0, -0.008), (0.011, 32, 0.012), rubber)
    for x in (-0.86, 0.88):
        for r, thick, m in ((0.56, 0.045, rubber), (0.513, 0.016, alloy)):
            bpy.ops.mesh.primitive_torus_add(
                major_segments=80,
                minor_segments=12,
                major_radius=r,
                minor_radius=thick,
                rotation=(pi / 2, 0, 0),
                location=(x, 0, 0.605),
            )
            finish("Wheel", m, True)
        tube("Hub", (x, -0.075, 0.605), (x, 0.075, 0.605), 0.039, alloy)
        for j in range(28):
            a = j * 2 * pi / 28
            tube(
                "Spoke",
                (x + 0.035 * cos(a + 0.2), (-1) ** j * 0.059, 0.605 + 0.035 * sin(a + 0.2)),
                (x + 0.508 * cos(a), 0, 0.605 + 0.508 * sin(a)),
                0.004,
                alloy,
            )
    rear = (-0.86, 0, 0.605)
    crank = (-0.23, 0, 0.53)
    saddle = (-0.43, 0, 1.27)
    head = (0.63, 0, 1.27)
    fork = (0.69, 0, 1.13)
    for a, b, r in [(crank, saddle, 0.043), (saddle, head, 0.038), (crank, fork, 0.048), (head, fork, 0.044)]:
        tube("Main triangle", a, b, r, frame)
    for side in (-0.068, 0.068):
        r = (rear[0], side, rear[2])
        f = (0.88, side, 0.605)
        for a, b in ((r, crank), (r, saddle), (fork, f)):
            tube("Stay or fork", a, b, 0.024, frame)
    tube("Seatpost", saddle, (-0.47, 0, 1.44), 0.026, alloy)
    block("Leather saddle", (-0.46, 0, 1.45), (0.34, 0.18, 0.075), rubber, 0.033)
    tube("Stem", head, (0.67, 0, 1.50), 0.027, alloy)
    tube("Handlebar", (0.67, -0.265, 1.50), (0.67, 0.265, 1.50), 0.019, alloy)
    for y in (-0.26, 0.26):
        tube("Grip", (0.67, y, 1.50), (0.56, y, 1.48), 0.027, rubber)
    tube("Chain wheel", (-0.23, -0.09, 0.53), (-0.23, -0.115, 0.53), 0.113, alloy)
    for sign in (-1, 1):
        y = 0.13 * sign
        tube("Crank", (-0.23, y, 0.53), (-0.23 + 0.15 * sign, y, 0.53 + 0.08 * sign), 0.017, alloy)
        block(
            "Pedal", (-0.23 + 0.15 * sign, y * 1.4, 0.53 + 0.08 * sign), (0.094, 0.12, 0.045), rubber, 0.009
        )
    for z in (-0.08, 0.08):
        tube("Chain", (-0.86, -0.10, 0.605 + z * 0.42), (-0.23, -0.10, 0.53 + z), 0.009, rubber)
    return (0, 0, 0.77), (1.65, -5.7, 1.68), (-0.58, -5.8, 1.32), 48


def aim(obj, point):
    obj.rotation_euler = (Vector(point) - obj.location).to_track_quat("-Z", "Y").to_euler()


def shoot(name, build):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    point, first, last, lens = build()
    world = bpy.data.worlds.new("Soft daylight")
    sc.world = world
    world.use_nodes = True
    next(n for n in world.node_tree.nodes if n.type == "BACKGROUND").inputs[0].default_value = (
        0.48,
        0.53,
        0.6,
        1,
    )
    for pos, power, size, tint in [
        ((-3, -4, 5), 520, 3, (1, 0.86, 0.72)),
        ((3, 1, 4), 420, 2.8, (0.76, 0.87, 1)),
    ]:
        bpy.ops.object.light_add(type="AREA", location=pos)
        o = bpy.context.object
        o.data.energy = power
        o.data.shape = "DISK"
        o.data.size = size
        o.data.color = tint
        aim(o, point)
    bpy.ops.object.camera_add()
    cam = bpy.context.object
    cam.data.lens = lens
    sc.camera = cam
    for frame, loc in [(1, first), (END, last)]:
        cam.location = loc
        aim(cam, point)
        cam.keyframe_insert(data_path="location", frame=frame)
        cam.keyframe_insert(data_path="rotation_euler", frame=frame)
    sc.frame_start = 1
    sc.frame_end = END
    sc.frame_set(1)
    sc.render.engine = "CYCLES"
    sc.cycles.samples = 8
    sc.cycles.use_denoising = True
    prefs = bpy.context.preferences.addons["cycles"].preferences
    try:
        prefs.compute_device_type = "OPTIX"
        prefs.refresh_devices()
        gpu = [d for d in prefs.devices if d.type == "OPTIX"]
        if gpu:
            for d in prefs.devices:
                d.use = d in gpu
            sc.cycles.device = "GPU"
    except TypeError:
        pass
    sc.render.resolution_x = 768
    sc.render.resolution_y = 432
    sc.render.resolution_percentage = 100
    sc.render.fps = FPS
    sc.render.image_settings.file_format = "PNG"
    sc.render.filepath = "//frames/" + name + "/"
    OUT.mkdir(parents=True, exist_ok=True)
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=str(OUT / (name + ".blend")))
    bpy.ops.render.render(animation=True)


for name, factory in [("citrus-bottles", bottles), ("spindle-chair", chair), ("city-bicycle", bicycle)]:
    shoot(name, factory)

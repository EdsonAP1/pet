"""Generador de modelos industriales para PlasticSim 3D.

Se ejecuta en modo desatendido:

    blender -b -P blender/scripts/build_models.py -- --out <dir_salida>

Cada modelo se construye con primitivas de bpy (sin assets externos), se
guarda como archivo .blend original y se exporta a .glb optimizado para
Three.js.

Convenciones:
  * Unidades en metros, eje +Y hacia arriba, origen en el centro de la base
    (el suelo del modelo queda en y = 0).
  * Las piezas que la aplicación anima se exportan como objetos separados y
    con nombres estables (MoldLeft, MoldRight, Piston, ...).
  * Escala realista: un envase mide ~0.25 m, una extrusora ~3.2 m de largo.
"""

from __future__ import annotations

import argparse
import math
import os
import sys

import bpy
from mathutils import Matrix, Vector


# ---------------------------------------------------------------------------
# Utilidades generales
# ---------------------------------------------------------------------------


def parse_args() -> argparse.Namespace:
    argv = sys.argv
    argv = argv[argv.index("--") + 1 :] if "--" in argv else []
    parser = argparse.ArgumentParser(description="Genera los modelos de PlasticSim 3D")
    parser.add_argument("--out", required=True, help="Directorio de exportación (.glb)")
    parser.add_argument("--blend", required=True, help="Directorio de archivos .blend")
    return parser.parse_args(argv)


def reset_scene() -> None:
    """Elimina todo el contenido de la escena y las colecciones huérfanas."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    for block in (bpy.data.meshes, bpy.data.materials, bpy.data.objects, bpy.data.curves):
        for item in list(block):
            block.remove(item)


def make_material(
    name: str,
    color: tuple[float, float, float, float],
    metallic: float = 0.0,
    roughness: float = 0.5,
    emission: tuple[float, float, float, float] | None = None,
    alpha: float = 1.0,
):
    material = bpy.data.materials.get(name)
    if material is not None:
        return material

    material = bpy.data.materials.new(name)
    material.use_nodes = True
    bsdf = material.node_tree.nodes.get("Principled BSDF")
    if bsdf is not None:
        bsdf.inputs["Base Color"].default_value = color
        bsdf.inputs["Metallic"].default_value = metallic
        bsdf.inputs["Roughness"].default_value = roughness
        if "Alpha" in bsdf.inputs:
            bsdf.inputs["Alpha"].default_value = alpha
        if emission is not None:
            if "Emission Color" in bsdf.inputs:
                bsdf.inputs["Emission Color"].default_value = emission
                bsdf.inputs["Emission Strength"].default_value = 2.0
            elif "Emission" in bsdf.inputs:
                bsdf.inputs["Emission"].default_value = emission

    if alpha < 1.0:
        material.blend_method = "BLEND"
    return material


def assign_material(obj, material) -> None:
    obj.data.materials.clear()
    obj.data.materials.append(material)


def add_box(
    name: str,
    size: tuple[float, float, float],
    location: tuple[float, float, float],
    material,
    bevel: float = 0.02,
):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=location)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = (size[0], size[1], size[2])
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    assign_material(obj, material)
    if bevel > 0:
        modifier = obj.modifiers.new("Bevel", "BEVEL")
        modifier.width = bevel
        modifier.segments = 2
        modifier.limit_method = "ANGLE"
        bpy.context.view_layer.objects.active = obj
        bpy.ops.object.modifier_apply(modifier=modifier.name)
    return obj


def add_cylinder(
    name: str,
    radius: float,
    depth: float,
    location: tuple[float, float, float],
    material,
    rotation: tuple[float, float, float] = (0, 0, 0),
    vertices: int = 24,
    vertical: bool = False,
):
    """Cilindro.

    El modelo se authoriza con Y como altura, mientras que el cilindro de
    Blender nace con el eje en Z. Con `vertical=True` se gira 90° sobre X
    para que el eje quede en Y (vertical en el marco de autoria).
    """
    if vertical:
        rotation = (rotation[0] + math.radians(90), rotation[1], rotation[2])
    bpy.ops.mesh.primitive_cylinder_add(
        radius=radius, depth=depth, location=location, rotation=rotation, vertices=vertices
    )
    obj = bpy.context.active_object
    obj.name = name
    assign_material(obj, material)
    return obj


def add_cone(
    name: str,
    radius1: float,
    radius2: float,
    depth: float,
    location: tuple[float, float, float],
    material,
    vertices: int = 24,
    vertical: bool = True,
):
    """Cono. Por defecto se orienta con el eje en Y (vertical en autoria)."""
    rotation = (math.radians(90), 0, 0) if vertical else (0, 0, 0)
    bpy.ops.mesh.primitive_cone_add(
        radius1=radius1,
        radius2=radius2,
        depth=depth,
        location=location,
        rotation=rotation,
        vertices=vertices,
    )
    obj = bpy.context.active_object
    obj.name = name
    assign_material(obj, material)
    return obj


def add_tube(name: str, points: list[tuple[float, float, float]], radius: float, material):
    """Tubería construida con una curva Bézier convertida a malla."""
    curve_data = bpy.data.curves.new(name=f"{name}Curve", type="CURVE")
    curve_data.dimensions = "3D"
    curve_data.resolution_u = 6
    curve_data.bevel_depth = radius
    curve_data.bevel_resolution = 3

    spline = curve_data.splines.new("BEZIER")
    spline.bezier_points.add(len(points) - 1)
    for index, point in enumerate(points):
        bezier_point = spline.bezier_points[index]
        bezier_point.co = Vector(point)
        bezier_point.handle_left_type = "AUTO"
        bezier_point.handle_right_type = "AUTO"

    obj = bpy.data.objects.new(name, curve_data)
    bpy.context.collection.objects.link(obj)
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.convert(target="MESH")
    assign_material(obj, material)
    return obj


def add_text(name: str, body: str, location: tuple[float, float, float], material, size: float = 0.18):
    bpy.ops.object.text_add(location=location)
    obj = bpy.context.active_object
    obj.name = name
    obj.data.body = body
    obj.data.size = size
    obj.data.extrude = 0.01
    obj.rotation_euler = (math.radians(90), 0, 0)
    assign_material(obj, material)
    bpy.ops.object.convert(target="MESH")
    return obj


def join(objects: list, name: str):
    """Une objetos en uno solo conservando los materiales."""
    if not objects:
        raise ValueError(f"join({name}) sin objetos")
    for obj in bpy.context.selected_objects:
        obj.select_set(False)
    for obj in objects:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    bpy.ops.object.join()
    joined = bpy.context.active_object
    joined.name = name
    return joined


def shade_smooth(obj, angle_deg: float = 35.0) -> None:
    """Sombrea suave respetando el ángulo entre caras (normales automáticas)."""
    for selected in bpy.context.selected_objects:
        selected.select_set(False)
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    try:
        bpy.ops.object.shade_smooth_by_angle(angle=math.radians(angle_deg))
    except (AttributeError, RuntimeError):
        for polygon in obj.data.polygons:
            polygon.use_smooth = True


def export_glb(objects: list, out_dir: str, filename: str) -> None:
    """Exporta solo los objetos indicados a un .glb independiente.

    Los modelos se authorizan con el eje Y como altura (convención de la
    aplicación), pero Blender trabaja en Z-arriba. Antes de exportar se
    endereza el conjunto y se hornea la rotación para que los nodos queden
    con traslación pura y el glTF resultante use Y como altura.
    """
    upright = Matrix.Rotation(math.radians(90), 4, "X")
    for obj in objects:
        obj.matrix_world = upright @ obj.matrix_world

    for obj in bpy.context.scene.objects:
        obj.select_set(False)
    for obj in objects:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=False)

    path = os.path.join(out_dir, filename)
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format="GLB",
        use_selection=True,
        export_apply=True,
        export_yup=True,
        export_materials="EXPORT",
        export_cameras=False,
        export_lights=False,
    )
    size_kb = os.path.getsize(path) / 1024.0
    print(f"[glb] {filename:24s} {size_kb:8.1f} KB")


def save_blend(blend_dir: str, filename: str) -> None:
    path = os.path.join(blend_dir, filename)
    bpy.ops.wm.save_as_mainfile(filepath=path)
    print(f"[blend] {filename}")


# ---------------------------------------------------------------------------
# Paleta de materiales industriales
# ---------------------------------------------------------------------------


def build_materials() -> dict:
    return {
        "steel": make_material("Acero", (0.62, 0.65, 0.68, 1), metallic=0.95, roughness=0.32),
        "dark_steel": make_material("AceroOscuro", (0.16, 0.18, 0.21, 1), metallic=0.9, roughness=0.45),
        "paint": make_material("PinturaIndustrial", (0.13, 0.55, 0.52, 1), metallic=0.25, roughness=0.42),
        "paint_light": make_material("PinturaClara", (0.83, 0.86, 0.88, 1), metallic=0.1, roughness=0.5),
        "orange": make_material("NaranjaSeguridad", (0.9, 0.35, 0.03, 1), metallic=0.15, roughness=0.45),
        "rubber": make_material("Caucho", (0.05, 0.05, 0.06, 1), metallic=0.0, roughness=0.85),
        "hdpe": make_material("HDPE", (0.92, 0.94, 0.92, 1), metallic=0.0, roughness=0.28, alpha=0.96),
        "glass": make_material("Vidrio", (0.7, 0.85, 0.9, 1), metallic=0.0, roughness=0.05, alpha=0.25),
        "screen": make_material(
            "Pantalla", (0.02, 0.12, 0.2, 1), metallic=0.0, roughness=0.2,
            emission=(0.05, 0.5, 0.85, 1),
        ),
        "led_green": make_material(
            "LedVerde", (0.05, 0.35, 0.12, 1), metallic=0.0, roughness=0.3,
            emission=(0.1, 0.9, 0.3, 1),
        ),
        "floor": make_material("Hormigon", (0.42, 0.44, 0.46, 1), metallic=0.0, roughness=0.9),
        "concrete": make_material("HormigonClaro", (0.55, 0.56, 0.58, 1), metallic=0.0, roughness=0.85),
    }


# ---------------------------------------------------------------------------
# Modelos
# ---------------------------------------------------------------------------


def build_silo(materials: dict) -> list:
    """Depósito de materia prima con patas, escalera y tubo de descarga."""
    steel = materials["steel"]
    dark = materials["dark_steel"]
    paint = materials["paint"]
    orange = materials["orange"]

    body = add_cylinder(
        "SiloBody", 1.15, 2.6, (0, 2.9, 0), materials["paint_light"], vertices=32, vertical=True
    )
    shade_smooth(body)

    cone = add_cone("SiloCone", 1.15, 0.18, 1.0, (0, 1.1, 0), materials["paint_light"], vertices=32)
    shade_smooth(cone)

    top = add_cone("SiloTop", 0.2, 1.15, 0.55, (0, 4.47, 0), materials["paint_light"], vertices=32)
    shade_smooth(top)

    support = add_cylinder("SiloNeck", 0.18, 0.5, (0, 0.35, 0), steel, vertices=16, vertical=True)

    ring_top = add_cylinder("SiloRingTop", 1.19, 0.08, (0, 4.05, 0), paint, vertices=32, vertical=True)
    ring_bottom = add_cylinder(
        "SiloRingBottom", 1.19, 0.08, (0, 1.72, 0), paint, vertices=32, vertical=True
    )

    legs = []
    for index in range(4):
        angle = math.radians(45 + index * 90)
        x = math.cos(angle) * 0.92
        y = math.sin(angle) * 0.92
        leg = add_box(f"SiloLeg{index}", (0.1, 0.1, 1.65), (x, 0.82, y), dark, bevel=0.01)
        legs.append(leg)
        brace = add_box(
            f"SiloBrace{index}", (0.06, 0.06, 1.0), (x * 0.55, 0.9, y * 0.55), dark, bevel=0.005
        )
        brace.rotation_euler = (math.radians(28), 0, 0)
        legs.append(brace)

    ladder = add_box("SiloLadder", (0.42, 2.3, 0.05), (0, 2.6, -1.2), steel, bevel=0.005)
    ladder.rotation_euler = (math.radians(4), 0, 0)
    legs.append(ladder)

    sign = add_box("SiloSign", (0.5, 0.28, 0.02), (0, 3.4, -1.22), orange, bevel=0.005)
    legs.append(sign)

    pipe = add_tube(
        "SiloPipe",
        [(0, 0.1, 0), (0.9, 0.1, 0), (1.6, 0.35, 0), (1.6, 1.9, 0)],
        0.09,
        steel,
    )

    return [body, cone, top, support, ring_top, ring_bottom, pipe, *legs]


def build_extruder(materials: dict) -> dict:
    """Extrusora con barril transparente, tornillo visible y zona de fundido.

    El barril se modela semitransparente para que se vea el proceso: los
    gránulos entran por la tolva, el tornillo los arrastra y comprime, y el
    plástico fundido (anillo emisivo) sale por el cabezal formando el parisón.
    """
    steel = materials["steel"]
    dark = materials["dark_steel"]
    paint = materials["paint"]
    orange = materials["orange"]
    screen = materials["screen"]
    hdpe = materials["hdpe"]

    glass_steel = make_material(
        "AceroTransparente", (0.55, 0.62, 0.68, 1), metallic=0.75, roughness=0.25, alpha=0.32
    )
    hot = make_material(
        "PlasticoFundido", (1.0, 0.55, 0.15, 1), roughness=0.35, emission=(1.0, 0.45, 0.1, 1)
    )
    granules = make_material("Granulado", (0.85, 0.87, 0.85, 1), roughness=0.5)

    base = add_box("ExtruderBase", (3.3, 0.45, 1.15), (0, 0.28, 0), dark, bevel=0.03)
    frame = add_box("ExtruderFrame", (3.0, 0.12, 1.0), (0, 0.62, 0), steel, bevel=0.01)

    # Barril transparente: deja ver el tornillo y el fundido.
    barrel = add_cylinder(
        "ExtruderBarrel", 0.26, 2.35, (0.15, 0.95, 0), glass_steel,
        rotation=(0, math.radians(90), 0), vertices=32,
    )
    shade_smooth(barrel)

    # Tornillo: eje, filetes helicoidales y anillo de fundido (pieza animable).
    screw_parts = [
        add_cylinder(
            "ScrewShaft", 0.07, 2.2, (0.15, 0.95, 0), steel,
            rotation=(0, math.radians(90), 0), vertices=16,
        )
    ]
    for index in range(14):
        x = -0.85 + index * 0.145
        flight = add_box("ScrewFlight", (0.045, 0.4, 0.09), (x, 0.95, 0), steel, bevel=0.004)
        flight.rotation_euler = (math.radians(28), 0, 0)
        screw_parts.append(flight)
    screw_parts.append(
        add_cylinder(
            "MeltRing", 0.19, 0.5, (0.95, 0.95, 0), hot,
            rotation=(0, math.radians(90), 0), vertices=24,
        )
    )
    screw = join(screw_parts, "Screw")

    # Bandas de calentamiento (por fuera del barril).
    bands = []
    for index in range(5):
        bands.append(
            add_cylinder(
                f"ExtruderBand{index}", 0.29, 0.17, (-0.55 + index * 0.42, 0.95, 0), orange,
                rotation=(0, math.radians(90), 0), vertices=24,
            )
        )

    # Tolva con gránulos visibles.
    hopper = add_cone("ExtruderHopper", 0.62, 0.16, 0.85, (-1.05, 1.85, 0), paint, vertices=28)
    shade_smooth(hopper)
    hopper_neck = add_cylinder("HopperNeck", 0.16, 0.35, (-1.05, 1.28, 0), steel, vertices=20, vertical=True)
    hopper_lid = add_cylinder("HopperLid", 0.64, 0.05, (-1.05, 2.29, 0), dark, vertices=28, vertical=True)
    granule_parts = []
    for index in range(18):
        angle = index * 2.399
        radius = 0.05 + (index % 4) * 0.09
        granule_parts.append(
            add_cylinder(
                "Granule", 0.035, 0.03,
                (-1.05 + math.cos(angle) * radius, 1.62 + (index % 5) * 0.06, math.sin(angle) * radius),
                granules, vertices=8, vertical=True,
            )
        )
    granule_cluster = join(granule_parts, "HopperGranules")

    motor = add_cylinder(
        "ExtruderMotor", 0.3, 0.62, (-1.35, 0.95, 0), paint, rotation=(0, math.radians(90), 0), vertices=28
    )
    shade_smooth(motor)
    gearbox = add_box("ExtruderGearbox", (0.55, 0.55, 0.5), (-0.95, 0.95, 0), dark, bevel=0.02)
    fan = add_cylinder(
        "ExtruderFan", 0.22, 0.06, (-1.7, 0.95, 0), steel, rotation=(0, math.radians(90), 0), vertices=20
    )

    head = add_box("ExtruderHead", (0.34, 0.4, 0.42), (1.45, 0.95, 0), dark, bevel=0.02)
    nozzle = add_cone("ExtruderNozzle", 0.11, 0.055, 0.2, (1.45, 0.66, 0), steel, vertices=20)
    shade_smooth(nozzle)

    # Parisón: tubo caliente visible, semitransparente y con emisión cálida.
    hot_parison = make_material(
        "ParisonCaliente", (1.0, 0.7, 0.35, 1), metallic=0.0, roughness=0.35, alpha=0.55,
        emission=(0.9, 0.4, 0.12, 1),
    )
    parison = add_cylinder("Parison", 0.09, 0.6, (1.45, 0.36, 0), hot_parison, vertices=20, vertical=True)
    shade_smooth(parison)

    control = add_box("ExtruderPanel", (0.55, 0.7, 0.16), (0.9, 1.5, -0.02), dark, bevel=0.02)
    display = add_box("ExtruderScreen", (0.4, 0.42, 0.02), (0.9, 1.52, -0.11), screen, bevel=0.005)
    button_row = add_box("ExtruderButtons", (0.36, 0.08, 0.02), (0.9, 1.32, -0.11), orange, bevel=0.004)
    support_column = add_cylinder(
        "ExtruderColumn", 0.05, 0.85, (0.9, 1.5, 0), steel, vertices=12, vertical=True
    )

    pipes = add_tube(
        "ExtruderPipes",
        [(1.45, 1.15, 0), (0.4, 1.45, 0), (0.4, 1.6, 0)],
        0.045,
        steel,
    )

    body = join(
        [
            base, frame, barrel, *bands, hopper, hopper_neck, hopper_lid, granule_cluster,
            motor, gearbox, fan, head, nozzle, control, display, button_row,
            support_column, pipes,
        ],
        "ExtruderBody",
    )

    # `Screw` y `Parison` se animan por separado en la escena.
    return {"body": body, "parison": parison, "screw": screw}

def build_blower(materials: dict) -> dict:
    """Sopladora con moldes móviles, pistones y sistema de aire."""
    steel = materials["steel"]
    dark = materials["dark_steel"]
    paint = materials["paint"]
    orange = materials["orange"]
    screen = materials["screen"]

    base = add_box("BlowerBase", (2.2, 0.4, 1.35), (0, 0.25, 0), dark, bevel=0.03)
    column_left = add_box("BlowerColumnL", (0.28, 2.3, 0.4), (-0.85, 1.55, 0), paint, bevel=0.02)
    column_right = add_box("BlowerColumnR", (0.28, 2.3, 0.4), (0.85, 1.55, 0), paint, bevel=0.02)
    crown = add_box("BlowerCrown", (2.0, 0.32, 0.42), (0, 2.6, 0), paint, bevel=0.02)

    platen_left = add_box("BlowerPlatenL", (0.16, 1.2, 0.9), (-0.45, 1.45, 0), steel, bevel=0.015)
    platen_right = add_box("BlowerPlatenR", (0.16, 1.2, 0.9), (0.45, 1.45, 0), steel, bevel=0.015)

    # Pistones hidráulicos de cierre.
    pistons = []
    for index, sign in enumerate((-1, 1)):
        for depth in (-0.35, 0.35):
            piston = add_cylinder(
                f"BlowerPiston{index}{int((depth + 0.35) * 10)}",
                0.055,
                0.55,
                (sign * 0.82, 1.55, depth),
                steel,
                rotation=(0, math.radians(90), 0),
                vertices=16,
            )
            pistons.append(piston)
            rod = add_cylinder(
                f"BlowerRod{index}{int((depth + 0.35) * 10)}",
                0.03,
                0.5,
                (sign * 0.55, 1.55, depth),
                steel,
                rotation=(0, math.radians(90), 0),
                vertices=12,
            )
            pistons.append(rod)

    # Tanque de aire comprimido + tuberías.
    tank = add_cylinder(
        "BlowerAirTank", 0.28, 1.1, (0, 0.75, 0.85), paint, rotation=(0, math.radians(90), 0), vertices=24
    )
    shade_smooth(tank)
    air_pipe = add_tube(
        "BlowerAirPipe",
        [(0, 0.75, 0.85), (0, 1.2, 0.8), (0, 2.55, 0.5), (0, 2.55, 0)],
        0.045,
        steel,
    )
    valve = add_cylinder("BlowerValve", 0.09, 0.12, (0, 2.4, 0.32), orange, vertices=16, vertical=True)

    # Unidad de enfriamiento.
    chiller = add_box("BlowerChiller", (0.7, 0.9, 0.55), (-1.25, 0.75, 0), paint, bevel=0.02)
    fins = []
    for index in range(6):
        fin = add_box("BlowerFin", (0.06, 0.8, 0.04), (-1.25, 1.2 + index * 0.02, 0), steel, bevel=0.0)
        fins.append(fin)

    control = add_box("BlowerPanel", (0.5, 0.65, 0.14), (1.25, 1.35, -0.35), dark, bevel=0.02)
    display = add_box("BlowerScreen", (0.36, 0.4, 0.02), (1.25, 1.37, -0.43), screen, bevel=0.005)

    guard = add_box("BlowerGuard", (1.5, 0.06, 0.6), (0, 0.75, -0.9), orange, bevel=0.01)

    body = join(
        [
            base, column_left, column_right, crown, platen_left, platen_right,
            *pistons, tank, air_pipe, valve, chiller, *fins, control, display, guard,
        ],
        "BlowerBody",
    )

    # Moldes móviles (se animan en la escena).
    mold_left = add_box("MoldLeft", (0.32, 1.0, 0.8), (-0.06, 1.45, 0), steel, bevel=0.02)
    cavity_left = add_box("MoldLeftCavity", (0.06, 0.55, 0.22), (0.1, 1.45, 0), dark, bevel=0.02)
    mold_left = join([mold_left, cavity_left], "MoldLeft")

    mold_right = add_box("MoldRight", (0.32, 1.0, 0.8), (0.06, 1.45, 0), steel, bevel=0.02)
    cavity_right = add_box("MoldRightCavity", (0.06, 0.55, 0.22), (-0.1, 1.45, 0), dark, bevel=0.02)
    mold_right = join([mold_right, cavity_right], "MoldRight")

    blow_pin = add_cylinder("BlowPin", 0.035, 0.7, (0, 2.15, 0), steel, vertices=12, vertical=True)

    return {"body": body, "mold_left": mold_left, "mold_right": mold_right, "blow_pin": blow_pin}


def build_conveyor(materials: dict) -> dict:
    """Cinta transportadora de 4 m con rodillos y guías laterales."""
    steel = materials["steel"]
    dark = materials["dark_steel"]
    rubber = materials["rubber"]
    orange = materials["orange"]

    belt = add_box("Belt", (4.0, 0.06, 0.62), (0, 0.92, 0), rubber, bevel=0.015)
    frame_left = add_box("BeltFrameL", (4.0, 0.1, 0.06), (0, 0.9, -0.34), dark, bevel=0.01)
    frame_right = add_box("BeltFrameR", (4.0, 0.1, 0.06), (0, 0.9, 0.34), dark, bevel=0.01)

    rollers = []
    for index in range(9):
        x = -1.8 + index * 0.45
        # El eje del rodillo debe ser transversal a la cinta (eje Z del modelo).
        roller = add_cylinder(
            f"BeltRoller{index}", 0.07, 0.58, (x, 0.86, 0), steel,
            vertices=16,
        )
        rollers.append(roller)

    legs = []
    for index, x in enumerate((-1.7, -0.55, 0.55, 1.7)):
        for z in (-0.3, 0.3):
            leg = add_box(f"BeltLeg{index}{'A' if z < 0 else 'B'}", (0.08, 0.86, 0.08), (x, 0.43, z), steel, bevel=0.008)
            legs.append(leg)
        cross = add_box(f"BeltCross{index}", (0.06, 0.06, 0.6), (x, 0.25, 0), steel, bevel=0.005)
        legs.append(cross)

    guide_left = add_box("BeltGuideL", (4.0, 0.05, 0.03), (0, 1.0, -0.32), orange, bevel=0.005)
    guide_right = add_box("BeltGuideR", (4.0, 0.05, 0.03), (0, 1.0, 0.32), orange, bevel=0.005)

    motor = add_cylinder("BeltMotor", 0.13, 0.3, (-1.9, 0.62, 0.42), dark, rotation=(math.radians(90), 0, 0), vertices=20)

    body = join([belt, frame_left, frame_right, *rollers, *legs, guide_left, guide_right, motor], "ConveyorBody")
    return {"body": body}


def build_inspector(materials: dict) -> dict:
    """Estación de inspección con cámara, escáner, panel de resultados y cinta.

    Piezas animables: `InspectorScan` (barra que recorre el envase),
    `InspectorPusher` (expulsor de rechazos), `InspectorLedOk` e
    `InspectorLedBad` (el motor muestra el que corresponda).
    """
    steel = materials["steel"]
    dark = materials["dark_steel"]
    paint = materials["paint"]
    orange = materials["orange"]
    screen = materials["screen"]
    rubber = materials["rubber"]

    green = make_material(
        "LedOk", (0.1, 0.8, 0.35, 1), roughness=0.3, emission=(0.1, 0.9, 0.35, 1)
    )
    red = make_material(
        "LedNok", (0.9, 0.15, 0.15, 1), roughness=0.3, emission=(1.0, 0.15, 0.1, 1)
    )
    light = make_material(
        "LuzInspeccion", (0.95, 0.97, 1.0, 1), roughness=0.2, emission=(0.9, 0.95, 1.0, 1)
    )

    base = add_box("InspectorBase", (2.6, 0.12, 1.4), (0, 0.06, 0), dark, bevel=0.02)

    # Pórtico de inspección.
    post_left = add_box("InspectorPostL", (0.14, 2.0, 0.14), (-0.8, 1.06, -0.52), paint, bevel=0.01)
    post_right = add_box("InspectorPostR", (0.14, 2.0, 0.14), (0.8, 1.06, -0.52), paint, bevel=0.01)
    top = add_box("InspectorTop", (1.9, 0.16, 0.2), (0, 2.12, -0.52), paint, bevel=0.01)
    beam = add_box("InspectorBeam", (0.16, 0.16, 1.3), (0, 2.12, 0.05), paint, bevel=0.01)

    # Cámara con lente y foco de luz sobre la cinta.
    camera = add_box("InspectorCamera", (0.26, 0.2, 0.22), (0, 1.98, 0.1), dark, bevel=0.015)
    lens = add_cylinder("InspectorLens", 0.07, 0.12, (0, 1.9, 0.1), steel, vertices=18, vertical=True)
    spotlight = add_cone("InspectorLight", 0.16, 0.05, 0.16, (0, 1.84, 0.1), light, vertices=16)

    # Sensores laterales (lectura de diámetro y altura).
    for index, x in enumerate((-0.55, 0.0, 0.55)):
        add_box(
            f"InspectorSensor{index}", (0.12, 0.12, 0.1), (x, 1.6, 0.42), dark, bevel=0.008
        )

    # Panel de resultados inclinado con pantalla y dos LEDs.
    console = add_box("InspectorConsole", (0.7, 0.5, 0.3), (1.35, 0.95, 0.3), dark, bevel=0.02)
    display = add_box("InspectorDisplay", (0.56, 0.34, 0.02), (1.35, 1.02, 0.46), screen, bevel=0.004)
    led_ok = add_cylinder("InspectorLedOk", 0.045, 0.03, (1.2, 0.76, 0.47), green, rotation=(math.radians(90), 0, 0), vertices=14)
    led_bad = add_cylinder("InspectorLedBad", 0.045, 0.03, (1.5, 0.76, 0.47), red, rotation=(math.radians(90), 0, 0), vertices=14)

    # Cinta de paso integrada.
    belt = add_box("InspectorBelt", (2.4, 0.08, 0.62), (0, 0.86, 0.1), rubber, bevel=0.01)
    rollers = []
    for index in range(6):
        rollers.append(
            add_cylinder(
                f"InspectorRoller{index}", 0.06, 0.56, (-1.0 + index * 0.4, 0.8, 0.1), steel,
                vertices=14,
            )
        )
    rails = [
        add_box("InspectorRailL", (2.4, 0.06, 0.05), (0, 0.95, -0.24), orange, bevel=0.004),
        add_box("InspectorRailR", (2.4, 0.06, 0.05), (0, 0.95, 0.44), orange, bevel=0.004),
    ]

    # Tolva de rechazos.
    bin_body = add_box("RejectBin", (0.7, 0.5, 0.6), (1.1, 0.25, 0.95), orange, bevel=0.02)
    bin_lip = add_box("RejectBinLip", (0.76, 0.06, 0.66), (1.1, 0.5, 0.95), dark, bevel=0.01)

    body = join(
        [
            base, post_left, post_right, top, beam, camera, lens, spotlight,
            *[obj for obj in bpy.context.scene.objects if obj.name.startswith("InspectorSensor")],
            console, display, led_ok, led_bad, belt, *rollers, *rails, bin_body, bin_lip,
        ],
        "InspectorBody",
    )

    # Barra de escaneo: recorre el envase en vertical.
    scan = add_box("InspectorScan", (0.9, 0.06, 0.5), (0, 1.75, 0.1), orange, bevel=0.01)
    scan_light = add_box("InspectorScanLight", (0.8, 0.02, 0.4), (0, 1.71, 0.1), light, bevel=0.004)
    scan = join([scan, scan_light], "InspectorScan")

    pusher = add_box("RejectPusher", (0.12, 0.14, 0.34), (0.45, 1.02, 0.6), orange, bevel=0.01)

    return {"body": body, "pusher": pusher, "scan": scan}


def build_bottle(materials: dict) -> list:
    """Envase de HDPE de 30 g generado por revolución de un perfil."""
    hdpe = materials["hdpe"]

    # Perfil (radio, altura) de un envase soplado de 1 L.
    profile = [
        (0.001, 0.0), (0.052, 0.0), (0.055, 0.01), (0.056, 0.03), (0.056, 0.10),
        (0.058, 0.12), (0.055, 0.16), (0.048, 0.19), (0.040, 0.205), (0.032, 0.215),
        (0.022, 0.222), (0.019, 0.228), (0.021, 0.232), (0.021, 0.245), (0.023, 0.25),
        (0.001, 0.25),
    ]

    curve = bpy.data.curves.new("BottleCurve", type="CURVE")
    curve.dimensions = "3D"
    spline = curve.splines.new("POLY")
    spline.points.add(len(profile) - 1)
    for index, (radius, height) in enumerate(profile):
        spline.points[index].co = (radius, height, 0, 1)

    obj = bpy.data.objects.new("Bottle", curve)
    bpy.context.collection.objects.link(obj)

    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.convert(target="MESH")

    # El perfil está en el plano XY; se rota para que el eje sea Y y se
    # genera el sólido de revolución con un modificador Spin.
    obj.rotation_euler = (0, 0, 0)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.mesh.spin(steps=32, angle=math.radians(360), axis=(0, 1, 0), center=(0, 0, 0))
    bpy.ops.object.mode_set(mode="OBJECT")
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.mesh.remove_doubles(threshold=0.0005)
    bpy.ops.mesh.normals_make_consistent(inside=False)
    bpy.ops.object.mode_set(mode="OBJECT")

    obj.name = "Bottle"
    assign_material(obj, hdpe)
    shade_smooth(obj, 60)

    # Guardar los alias "Bottle" con la orientación final (Y arriba).
    return [obj]


def build_pallet(materials: dict) -> list:
    """Palé con cajas de producto terminado."""
    wood = make_material("Madera", (0.45, 0.32, 0.18, 1), metallic=0.0, roughness=0.85)
    cardboard = make_material("Carton", (0.62, 0.45, 0.26, 1), metallic=0.0, roughness=0.9)

    parts = []
    for index, z in enumerate((-0.32, 0.0, 0.32)):
        parts.append(add_box(f"PalletSlat{index}", (1.1, 0.06, 0.14), (0, 0.03, z), wood, bevel=0.005))
    for index, x in enumerate((-0.45, 0.0, 0.45)):
        parts.append(add_box(f"PalletBlock{index}", (0.12, 0.1, 0.9), (x, 0.11, 0), wood, bevel=0.005))

    for layer in range(3):
        for index, x in enumerate((-0.32, 0.32)):
            z = -0.24 if layer % 2 == 0 else 0.24
            parts.append(
                add_box(
                    f"Crate{layer}{index}", (0.56, 0.34, 0.5),
                    (x, 0.36 + layer * 0.36, z), cardboard, bevel=0.01,
                )
            )
    return parts


def build_panel(materials: dict) -> list:
    """Armario eléctrico con puertas, pantalla y rejillas."""
    steel = materials["steel"]
    paint = materials["paint_light"]
    dark = materials["dark_steel"]
    screen = materials["screen"]
    orange = materials["orange"]

    body = add_box("PanelBody", (0.7, 1.7, 0.35), (0, 0.85, 0), paint, bevel=0.02)
    door = add_box("PanelDoor", (0.62, 1.5, 0.03), (0, 0.85, 0.18), steel, bevel=0.01)
    screen_panel = add_box("PanelScreen", (0.34, 0.26, 0.02), (0, 1.45, 0.2), screen, bevel=0.005)
    handle = add_box("PanelHandle", (0.03, 0.14, 0.03), (0.24, 0.9, 0.2), dark, bevel=0.004)
    vents = []
    for index in range(5):
        vents.append(add_box("PanelVent", (0.4, 0.02, 0.02), (0, 0.35 + index * 0.05, 0.2), dark, bevel=0.0))
    plate = add_box("PanelPlate", (0.3, 0.1, 0.01), (0, 1.68, 0.19), orange, bevel=0.004)
    return [body, door, screen_panel, handle, *vents, plate]


def build_guardrail(materials: dict) -> list:
    """Barrera de seguridad de 2 m."""
    steel = materials["steel"]
    orange = materials["orange"]
    dark = materials["dark_steel"]

    parts = []
    for index, x in enumerate((-0.9, 0.0, 0.9)):
        parts.append(
            add_cylinder(f"GuardPost{index}", 0.045, 1.05, (x, 0.52, 0), orange, vertices=14, vertical=True)
        )
        parts.append(add_box(f"GuardFoot{index}", (0.2, 0.05, 0.2), (x, 0.02, 0), dark, bevel=0.005))
    parts.append(add_box("GuardRailTop", (2.0, 0.07, 0.05), (0, 1.0, 0), orange, bevel=0.005))
    parts.append(add_box("GuardRailMid", (2.0, 0.05, 0.04), (0, 0.6, 0), steel, bevel=0.004))
    return parts


def build_robot(materials: dict) -> dict:
    """Robot de paletizado de 4 ejes (piezas animables separadas)."""
    paint = materials["paint"]
    dark = materials["dark_steel"]
    steel = materials["steel"]
    orange = materials["orange"]

    base = add_cylinder("RobotBase", 0.42, 0.22, (0, 0.11, 0), dark, vertices=28)
    base = join([base, add_cylinder("RobotBaseRing", 0.34, 0.1, (0, 0.26, 0), orange, vertices=28)], "RobotBase")

    turret = add_cylinder("RobotTurret", 0.3, 0.36, (0, 0.44, 0), paint, vertices=24)
    turret = join([turret], "RobotTurret")

    arm1 = add_box("RobotArm1", (0.24, 0.9, 0.26), (0, 0.45, 0), paint, bevel=0.03)
    arm1.location = (0, 0, 0)
    arm1 = join([arm1], "RobotArm1")

    arm2 = add_box("RobotArm2", (0.18, 0.8, 0.2), (0, 0.4, 0), paint, bevel=0.025)
    arm2 = join([arm2], "RobotArm2")

    wrist = add_cylinder("RobotWrist", 0.09, 0.16, (0, 0.04, 0), steel, vertices=18)
    gripper_l = add_box("RobotGripL", (0.03, 0.16, 0.1), (-0.08, 0.1, 0), dark, bevel=0.005)
    gripper_r = add_box("RobotGripR", (0.03, 0.16, 0.1), (0.08, 0.1, 0), dark, bevel=0.005)
    gripper = join([wrist, gripper_l, gripper_r], "RobotGripper")

    return {"base": base, "turret": turret, "arm1": arm1, "arm2": arm2, "gripper": gripper}


def build_materials() -> dict:
    return {
        "steel": make_material("Acero", (0.62, 0.65, 0.68, 1), metallic=0.95, roughness=0.32),
        "dark_steel": make_material("AceroOscuro", (0.16, 0.18, 0.21, 1), metallic=0.9, roughness=0.45),
        "paint": make_material("PinturaIndustrial", (0.13, 0.55, 0.52, 1), metallic=0.25, roughness=0.42),
        "paint_light": make_material("PinturaClara", (0.83, 0.86, 0.88, 1), metallic=0.1, roughness=0.5),
        "orange": make_material("NaranjaSeguridad", (0.9, 0.35, 0.03, 1), metallic=0.15, roughness=0.45),
        "rubber": make_material("Caucho", (0.05, 0.05, 0.06, 1), metallic=0.0, roughness=0.85),
        "hdpe": make_material("HDPE", (0.92, 0.94, 0.92, 1), metallic=0.0, roughness=0.28, alpha=0.96),
        "glass": make_material("Vidrio", (0.7, 0.85, 0.9, 1), metallic=0.0, roughness=0.05, alpha=0.25),
        "screen": make_material(
            "Pantalla", (0.02, 0.12, 0.2, 1), metallic=0.0, roughness=0.2,
            emission=(0.05, 0.5, 0.85, 1),
        ),
        "led_green": make_material(
            "LedVerde", (0.05, 0.35, 0.12, 1), metallic=0.0, roughness=0.3,
            emission=(0.1, 0.9, 0.3, 1),
        ),
        "floor": make_material("Hormigon", (0.42, 0.44, 0.46, 1), metallic=0.0, roughness=0.9),
        "concrete": make_material("HormigonClaro", (0.55, 0.56, 0.58, 1), metallic=0.0, roughness=0.85),
        # Nuevos materiales para la nave y la logística.
        "safety_yellow": make_material("AmarilloSeguridad", (0.85, 0.62, 0.05, 1), metallic=0.2, roughness=0.45),
        "cardboard": make_material("Carton", (0.62, 0.45, 0.26, 1), metallic=0.0, roughness=0.9),
        "cardboard_dark": make_material("CartonOscuro", (0.42, 0.3, 0.17, 1), metallic=0.0, roughness=0.9),
        "bag_white": make_material("SacoHDPE", (0.9, 0.91, 0.89, 1), metallic=0.0, roughness=0.55),
        "blue_stripe": make_material("FranjaAzul", (0.09, 0.24, 0.52, 1), metallic=0.0, roughness=0.5),
        "dark_glass": make_material("CristalOscuro", (0.07, 0.1, 0.13, 1), metallic=0.6, roughness=0.12),
        "rack_blue": make_material("EstanteriaAzul", (0.12, 0.28, 0.55, 1), metallic=0.35, roughness=0.45),
        # Materiales para los almacenes y la zona de expedición.
        "wood": make_material("Madera", (0.45, 0.32, 0.18, 1), metallic=0.0, roughness=0.85),
        "film": make_material(
            "FilmRetractil", (0.82, 0.9, 0.95, 1), metallic=0.0, roughness=0.18, alpha=0.38
        ),
        "bin_blue": make_material("BandejaAzul", (0.12, 0.38, 0.58, 1), metallic=0.05, roughness=0.5),
    }


def build_rack(materials: dict) -> list:
    """Estantería de paletización industrial de 3 cuerpos y 3 niveles."""
    blue = materials["rack_blue"]
    orange = materials["orange"]
    steel = materials["steel"]

    parts = []
    bays = 3
    bay_width = 2.7
    depth = 1.1
    height = 4.6
    levels = [0.12, 1.75, 3.15, 4.45]

    # Montantes verticales: dos marcos a los extremos de cada cuerpo.
    for index in range(bays + 1):
        x = -((bays * bay_width) / 2) + index * bay_width
        for z in (-depth, depth):
            parts.append(add_box(f"RackPost{index}{z}", (0.09, height, 0.09), (x, height / 2, z), blue, bevel=0.008))
        # Arriostramiento lateral.
        parts.append(add_box(f"RackBrace{index}", (0.05, 1.2, 0.05), (x, 1.0, 0), steel, bevel=0.004))

    # Vigas horizontales por nivel.
    for level_index, y in enumerate(levels):
        for z in (-depth, depth):
            beam = add_box(
                f"RackBeam{level_index}{z}",
                (bays * bay_width, 0.12, 0.06),
                (0, y, z),
                orange,
                bevel=0.006,
            )
            parts.append(beam)
        # Largueros transversales que sostienen los palés.
        for index in range(bays):
            x = -((bays - 1) * bay_width) / 2 + index * bay_width
            parts.append(add_box(f"RackSlat{level_index}{index}", (bay_width, 0.03, 2 * depth), (x, y + 0.07, 0), steel, bevel=0.003))

    return parts


def build_sack(materials: dict) -> list:
    """Saco de 25 kg de granulado de HDPE, con etiqueta y boca doblada."""
    bag = materials["bag_white"]
    blue = materials["blue_stripe"]
    label = materials["screen"]

    body = add_box("SackBody", (0.62, 0.42, 0.34), (0, 0.21, 0), bag, bevel=0.06)
    shoulder = add_box("SackShoulder", (0.5, 0.16, 0.28), (0, 0.46, 0), bag, bevel=0.05)
    top = add_box("SackTop", (0.44, 0.1, 0.2), (0, 0.56, 0), bag, bevel=0.03)
    stripe = add_box("SackStripe", (0.64, 0.1, 0.35), (0, 0.3, 0), blue, bevel=0.05)
    tag = add_box("SackLabel", (0.26, 0.18, 0.005), (0, 0.24, 0.175), label, bevel=0.002)
    tag.rotation_euler = (math.radians(0), 0, 0)

    return [body, shoulder, top, stripe, tag]


def build_carton_box(materials: dict) -> list:
    """Caja de cartón cerrada con cinta de sellado."""
    cardboard = materials["cardboard"]
    tape = materials["cardboard_dark"]

    body = add_box("CartonBody", (0.6, 0.42, 0.4), (0, 0.21, 0), cardboard, bevel=0.012)
    tape_strip = add_box("CartonTape", (0.61, 0.006, 0.08), (0, 0.423, 0), tape, bevel=0.002)
    flap_left = add_box("CartonFlapL", (0.29, 0.012, 0.4), (-0.15, 0.424, 0), cardboard, bevel=0.004)
    flap_right = add_box("CartonFlapR", (0.29, 0.012, 0.4), (0.15, 0.424, 0), cardboard, bevel=0.004)
    label = add_box("CartonLabel", (0.22, 0.14, 0.004), (-0.12, 0.28, 0.202), materials["paint_light"], bevel=0.002)

    return [body, tape_strip, flap_left, flap_right, label]


def build_forklift(materials: dict) -> dict:
    """Montacargas contrapesado con mástil, horquillas y pórtico de seguridad."""
    yellow = materials["safety_yellow"]
    dark = materials["dark_steel"]
    steel = materials["steel"]
    rubber = materials["rubber"]
    screen = materials["screen"]

    chassis = add_box("ForkliftChassis", (2.1, 0.55, 1.15), (0, 0.62, 0), yellow, bevel=0.06)
    counterweight = add_box("ForkliftCounterweight", (0.7, 0.75, 1.05), (-1.0, 0.75, 0), dark, bevel=0.05)
    hood = add_box("ForkliftHood", (0.9, 0.35, 0.95), (-0.45, 1.05, 0), yellow, bevel=0.04)
    seat_base = add_box("ForkliftSeatBase", (0.5, 0.12, 0.5), (-0.35, 1.24, 0), dark, bevel=0.03)
    seat_back = add_box("ForkliftSeatBack", (0.12, 0.45, 0.5), (-0.55, 1.45, 0), dark, bevel=0.03)

    # Pórtico de protección (ROPS).
    for x in (-0.8, 0.55):
        for z in (-0.5, 0.5):
            chassis_parts = add_box(f"ForkliftRops{x}{z}", (0.06, 1.15, 0.06), (x, 1.75, z), dark, bevel=0.006)
            chassis_parts.name = f"ForkliftRops{int(x * 10)}{int(z * 10)}"
    roof = add_box("ForkliftRoof", (1.5, 0.06, 1.1), (-0.12, 2.34, 0), dark, bevel=0.02)

    steering = add_cylinder("ForkliftWheel", 0.16, 0.04, (0.25, 1.35, 0), dark, vertices=16, vertical=True)
    steering.rotation_euler.x = math.radians(25)

    panel = add_box("ForkliftPanel", (0.3, 0.22, 0.18), (0.62, 1.3, 0.25), dark, bevel=0.02)
    display = add_box("ForkliftDisplay", (0.16, 0.09, 0.01), (0.62, 1.36, 0.34), screen, bevel=0.003)

    # Mástil y horquillas (piezas animables).
    mast_parts = []
    for z in (-0.42, 0.42):
        mast_parts.append(add_box(f"ForkliftMastPost{int(z * 10)}", (0.1, 2.35, 0.12), (1.0, 1.2, z), steel, bevel=0.008))
    mast_parts.append(add_box("ForkliftMastTop", (0.16, 0.1, 1.0), (1.0, 2.36, 0), steel, bevel=0.006))
    mast_parts.append(add_box("ForkliftMastCross", (0.14, 0.1, 1.0), (1.0, 1.3, 0), steel, bevel=0.006))
    mast = join(mast_parts, "ForkliftMast")

    carriage = add_box("ForkliftCarriage", (0.1, 0.55, 1.0), (1.12, 0.72, 0), dark, bevel=0.02)
    fork_left = add_box("ForkliftForkL", (0.9, 0.06, 0.11), (1.55, 0.12, -0.3), steel, bevel=0.008)
    fork_right = add_box("ForkliftForkR", (0.9, 0.06, 0.11), (1.55, 0.12, 0.3), steel, bevel=0.008)
    forks = join([carriage, fork_left, fork_right], "ForkliftForks")

    wheels = []
    for index, (x, z) in enumerate(((0.55, 0.6), (0.55, -0.6), (-0.75, 0.62), (-0.75, -0.62))):
        wheel = add_cylinder(f"ForkliftWheel{index}", 0.34, 0.28, (x, 0.34, z), rubber, vertices=20)
        hub = add_cylinder(f"ForkliftHub{index}", 0.12, 0.3, (x, 0.34, z), steel, vertices=14)
        wheels.extend([wheel, hub])
    wheel_group = join(wheels, "ForkliftWheels")

    body = join(
        [
            chassis, counterweight, hood, seat_base, seat_back, roof, steering,
            panel, display, *[obj for obj in bpy.context.scene.objects if obj.name.startswith("ForkliftRops")],
        ],
        "ForkliftBody",
    )

    return {"body": body, "mast": mast, "forks": forks, "wheels": wheel_group}


def build_truck(materials: dict) -> dict:
    """Camión rígido de caja para el despacho de palés."""
    white = make_material("CarroceriaBlanca", (0.86, 0.87, 0.86, 1), metallic=0.15, roughness=0.45)
    dark = materials["dark_steel"]
    steel = materials["steel"]
    rubber = materials["rubber"]
    glass = materials["dark_glass"]
    headlight = make_material(
        "Faro", (0.9, 0.9, 0.75, 1), metallic=0.2, roughness=0.2, emission=(1.0, 0.95, 0.8, 1)
    )

    chassis = add_box("TruckChassis", (9.0, 0.3, 2.2), (0, 0.85, 0), dark, bevel=0.03)
    cab = add_box("TruckCab", (2.1, 2.1, 2.3), (3.35, 2.0, 0), white, bevel=0.06)
    windshield = add_box("TruckWindshield", (0.06, 0.85, 2.0), (4.42, 2.45, 0), glass, bevel=0.02)
    side_window = add_box("TruckSideWindow", (0.9, 0.7, 0.06), (3.6, 2.5, 1.16), glass, bevel=0.015)
    bumper = add_box("TruckBumper", (0.25, 0.45, 2.3), (4.5, 0.55, 0), dark, bevel=0.04)
    grille = add_box("TruckGrille", (0.08, 0.35, 1.1), (4.44, 1.0, 0), dark, bevel=0.02)
    for index, z in enumerate((-0.8, 0.8)):
        add_box(f"TruckLight{index}", (0.08, 0.16, 0.3), (4.46, 0.78, z), headlight, bevel=0.03)

    cargo = add_box("TruckCargoBox", (6.4, 2.75, 2.45), (-0.9, 2.4, 0), white, bevel=0.05)
    rail = add_box("TruckCargoRail", (6.5, 0.1, 2.5), (-0.9, 1.02, 0), materials["blue_stripe"], bevel=0.02)
    rear_doors = add_box("TruckRearDoors", (0.1, 2.6, 2.35), (-4.14, 2.4, 0), materials["paint_light"], bevel=0.03)
    rear_frame = add_box("TruckRearFrame", (0.14, 2.75, 2.5), (-4.1, 2.4, 0), steel, bevel=0.02)
    rear_bumper = add_box("TruckRearBumper", (0.2, 0.3, 2.3), (-4.35, 0.6, 0), dark, bevel=0.03)

    wheels = []
    for index, (x, z) in enumerate(((3.2, 1.12), (3.2, -1.12), (-1.4, 1.12), (-1.4, -1.12), (-2.6, 1.12), (-2.6, -1.12))):
        wheel = add_cylinder(f"TruckWheel{index}", 0.52, 0.34, (x, 0.52, z), rubber, vertices=20)
        hub = add_cylinder(f"TruckHub{index}", 0.2, 0.36, (x, 0.52, z), steel, vertices=14)
        wheels.extend([wheel, hub])
    wheel_group = join(wheels, "TruckWheels")

    body = join(
        [
            chassis, cab, windshield, side_window, bumper, grille, cargo, rail,
            rear_doors, rear_frame, rear_bumper,
            *[obj for obj in bpy.context.scene.objects if obj.name.startswith("TruckLight")],
        ],
        "TruckBody",
    )

    return {"body": body, "wheels": wheel_group}


def build_lamp(materials: dict) -> list:
    """Luminaria industrial de alta bahía."""
    body = materials["paint_light"]
    dark = materials["dark_steel"]
    light = make_material(
        "LuzIndustrial", (0.95, 0.96, 0.94, 1), metallic=0.0, roughness=0.3,
        emission=(1.0, 0.97, 0.9, 1),
    )

    housing = add_cone("LampHousing", 0.16, 0.42, 0.34, (0, 0.17, 0), body, vertices=20)
    stem = add_cylinder("LampStem", 0.03, 0.5, (0, 0.6, 0), dark, vertices=10, vertical=True)
    diffuser = add_cylinder("LampDiffuser", 0.36, 0.04, (0, 0.02, 0), light, vertices=24, vertical=True)
    return [housing, stem, diffuser]


def build_worker(materials: dict) -> list:
    """Operario humanoide articulado.

    Cada pieza se crea con su origen en la articulación correspondiente y se
    emparenta con la pieza padre, de modo que el glTF conserve una jerarquía
    real: girar el muslo mueve la espinilla y la bota, girar el brazo mueve
    el antebrazo y la mano. La animación (caminar, agacharse, transportar,
    calibrar, inspeccionar) se reproduce después en Three.js.
    """
    skin = make_material("Piel", (0.72, 0.53, 0.42, 1), roughness=0.65)
    vest = make_material("ChalecoAltaVisibilidad", (0.92, 0.62, 0.05, 1), roughness=0.55)
    stripe = make_material("FranjaReflectante", (0.86, 0.88, 0.9, 1), metallic=0.3, roughness=0.3)
    trousers = make_material("Pantalon", (0.13, 0.19, 0.32, 1), roughness=0.8)
    boots = make_material("Bota", (0.06, 0.06, 0.07, 1), roughness=0.7)
    helmet = make_material("Casco", (0.96, 0.74, 0.06, 1), roughness=0.35)
    gloves = make_material("Guante", (0.1, 0.1, 0.12, 1), roughness=0.75)

    parts: list = []

    def add_part(
        name: str,
        size: tuple[float, float, float],
        pivot: tuple[float, float, float],
        offset: tuple[float, float, float],
        material,
        parent=None,
        bevel: float = 0.02,
    ):
        bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0, 0, 0))
        obj = bpy.context.active_object
        obj.name = name
        obj.scale = size
        bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
        # La geometría se desplaza respecto al origen para que el pivote
        # quede exactamente en la articulación.
        obj.data.transform(Matrix.Translation(offset))
        obj.location = pivot
        assign_material(obj, material)
        if bevel > 0:
            modifier = obj.modifiers.new("Bevel", "BEVEL")
            modifier.width = bevel
            modifier.segments = 2
            bpy.context.view_layer.objects.active = obj
            bpy.ops.object.modifier_apply(modifier=modifier.name)
        if parent is not None:
            obj.parent = parent
            obj.matrix_parent_inverse = parent.matrix_world.inverted()
        parts.append(obj)
        return obj

    hips = add_part("WorkerHips", (0.34, 0.2, 0.24), (0, 0.95, 0), (0, 0, 0), trousers)
    torso = add_part("WorkerTorso", (0.4, 0.48, 0.26), (0, 1.02, 0), (0, 0.24, 0), vest, hips)
    add_part("WorkerStripe", (0.41, 0.06, 0.27), (0, 1.02, 0), (0, 0.3, 0), stripe, hips, bevel=0.01)
    head = add_part("WorkerHead", (0.19, 0.22, 0.2), (0, 1.52, 0), (0, 0.11, 0), skin, torso, bevel=0.05)

    # Casco: casquete y visera.
    bpy.ops.mesh.primitive_uv_sphere_add(radius=0.125, location=(0, 0, 0), segments=20, ring_count=12)
    shell = bpy.context.active_object
    shell.name = "WorkerHelmet"
    shell.scale = (1.0, 0.85, 1.05)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    shell.data.transform(Matrix.Translation((0, 0.13, 0)))
    shell.location = (0, 1.52, 0)
    assign_material(shell, helmet)
    shell.parent = head
    shell.matrix_parent_inverse = head.matrix_world.inverted()
    parts.append(shell)
    brim = add_part("WorkerVisor", (0.26, 0.03, 0.16), (0, 1.6, 0), (0, 0, 0.1), helmet, head, bevel=0.01)

    for side, sign in (("L", 1), ("R", -1)):
        arm = add_part(
            f"WorkerArm{side}", (0.12, 0.3, 0.14), (sign * 0.24, 1.46, 0), (0, -0.15, 0), vest, torso
        )
        forearm = add_part(
            f"WorkerForearm{side}", (0.1, 0.28, 0.11), (sign * 0.24, 1.16, 0), (0, -0.14, 0), skin, arm
        )
        add_part(
            f"WorkerHand{side}", (0.1, 0.1, 0.1), (sign * 0.24, 0.88, 0), (0, -0.04, 0), gloves, forearm, bevel=0.02
        )
        thigh = add_part(
            f"WorkerThigh{side}", (0.15, 0.44, 0.17), (sign * 0.1, 0.92, 0), (0, -0.22, 0), trousers, hips
        )
        shin = add_part(
            f"WorkerShin{side}", (0.13, 0.44, 0.15), (sign * 0.1, 0.48, 0), (0, -0.22, 0), trousers, thigh
        )
        add_part(
            f"WorkerBoot{side}", (0.15, 0.12, 0.3), (sign * 0.1, 0.06, 0), (0, -0.02, 0.06), boots, shin, bevel=0.02
        )

    return parts


def export_glb_hierarchy(objects: list, out_dir: str, filename: str) -> None:
    """Exporta una jerarquía de objetos sin hornear las rotaciones.

    A diferencia de `export_glb`, aquí cada pieza conserva su transformación
    local porque hay relaciones padre-hijo que la animación necesita.
    """
    upright = Matrix.Rotation(math.radians(90), 4, "X")
    for obj in objects:
        if obj.parent is None:
            obj.matrix_world = upright @ obj.matrix_world

    for obj in bpy.context.scene.objects:
        obj.select_set(False)
    for obj in objects:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]

    path = os.path.join(out_dir, filename)
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format="GLB",
        use_selection=True,
        export_apply=False,
        export_yup=True,
        export_materials="EXPORT",
        export_cameras=False,
        export_lights=False,
    )
    size_kb = os.path.getsize(path) / 1024.0
    print(f"[glb] {filename:24s} {size_kb:8.1f} KB")


# ---------------------------------------------------------------------------

def build_packer(materials: dict) -> dict:
    """Empaquetadora automatica de cajas.

    Diseno compacto y coherente con la linea: cinta de entrada a la altura de
    la cinta principal, mesa de formado, cabezal de vacio con guias, sellador,
    cinta de salida y revistero de cajas plegadas.

    Piezas animables: `PackHead` (baja con las ventosas) y `SealBar` (barra de
    sellado y etiquetado).
    """
    paint = materials["paint"]
    dark = materials["dark_steel"]
    steel = materials["steel"]
    orange = materials["orange"]
    screen = materials["screen"]
    cardboard = materials["cardboard"]
    rubber = materials["rubber"]

    led_green = make_material(
        "TorreVerde", (0.1, 0.8, 0.35, 1), roughness=0.3, emission=(0.1, 0.9, 0.35, 1)
    )
    led_amber = make_material(
        "TorreAmbar", (0.95, 0.65, 0.1, 1), roughness=0.3, emission=(1.0, 0.6, 0.1, 1)
    )

    parts = []

    # Bastidor y bancada.
    parts.append(add_box("PackerBase", (3.8, 0.28, 2.0), (0, 0.14, 0), dark, bevel=0.04))
    parts.append(add_box("PackerBed", (1.5, 0.1, 1.1), (0, 0.93, 0), steel, bevel=0.015))

    # Cinta de entrada (alineada con la linea, y = 0.98).
    parts.append(add_box("PackerInfeedBelt", (1.3, 0.08, 0.66), (-1.35, 0.98, 0), rubber, bevel=0.015))
    for index in range(3):
        x = -1.85 + index * 0.45
        parts.append(add_box(f"PackerInLegA{index}", (0.07, 0.9, 0.07), (x, 0.49, 0.26), steel, bevel=0.006))
        parts.append(add_box(f"PackerInLegB{index}", (0.07, 0.9, 0.07), (x, 0.49, -0.26), steel, bevel=0.006))

    # Cinta de salida de cajas.
    parts.append(add_box("PackerOutfeedBelt", (1.3, 0.08, 0.72), (1.35, 0.98, 0), rubber, bevel=0.015))
    for index in range(3):
        x = 0.85 + index * 0.45
        parts.append(add_box(f"PackerOutLegA{index}", (0.07, 0.9, 0.07), (x, 0.49, 0.28), steel, bevel=0.006))
        parts.append(add_box(f"PackerOutLegB{index}", (0.07, 0.9, 0.07), (x, 0.49, -0.28), steel, bevel=0.006))

    # Guias verticales del cabezal.
    for x in (-0.5, 0.5):
        for z in (-0.45, 0.45):
            parts.append(add_box("PackerGuide", (0.07, 1.4, 0.07), (x, 1.66, z), steel, bevel=0.005))

    # Estructura superior.
    parts.append(add_box("PackerTopL", (1.4, 0.14, 0.14), (0, 2.42, -0.45), paint, bevel=0.012))
    parts.append(add_box("PackerTopR", (1.4, 0.14, 0.14), (0, 2.42, 0.45), paint, bevel=0.012))
    parts.append(add_box("PackerTopCross", (0.14, 0.14, 1.0), (0, 2.42, 0), paint, bevel=0.012))
    parts.append(add_box("PackerTopBeam", (0.16, 0.2, 1.0), (0, 2.18, 0), dark, bevel=0.012))

    # Caja abierta en la mesa de formado.
    parts.append(add_box("PackerBoxFloor", (0.62, 0.04, 0.46), (0.15, 1.0, 0), cardboard, bevel=0.005))
    for index, (dx, dz, sx, sz) in enumerate(
        ((0, 0.23, 0.62, 0.03), (0, -0.23, 0.62, 0.03), (0.31, 0, 0.03, 0.46), (-0.31, 0, 0.03, 0.46))
    ):
        parts.append(
            add_box(f"PackerBoxWall{index}", (sx, 0.3, sz), (0.15 + dx, 1.17, dz), cardboard, bevel=0.005)
        )

    # Revistero de cajas plegadas (vertical, junto a la maquina).
    parts.append(add_box("PackerMagazine", (0.5, 1.3, 0.55), (-1.6, 0.9, -1.05), steel, bevel=0.02))
    for index in range(9):
        parts.append(
            add_box("PackerFlat", (0.44, 0.04, 0.5), (-1.6, 1.3 + index * 0.055, -1.05), cardboard, bevel=0.004)
        )

    # Panel de control con pantalla.
    parts.append(add_box("PackerConsole", (0.55, 0.7, 0.22), (1.55, 1.45, 0.82), dark, bevel=0.02))
    parts.append(add_box("PackerScreen", (0.4, 0.32, 0.02), (1.55, 1.58, 0.94), screen, bevel=0.004))
    parts.append(add_box("PackerButton", (0.1, 0.1, 0.03), (1.55, 1.32, 0.94), orange, bevel=0.004))

    # Torre de balizas.
    parts.append(add_cylinder("PackerTower", 0.035, 0.9, (1.72, 1.6, -0.85), steel, vertices=10, vertical=True))
    parts.append(add_cylinder("PackerTowerGreen", 0.06, 0.1, (1.72, 1.98, -0.85), led_green, vertices=12, vertical=True))
    parts.append(add_cylinder("PackerTowerAmber", 0.06, 0.1, (1.72, 1.86, -0.85), led_amber, vertices=12, vertical=True))

    body = join(parts, "PackerBody")

    # Cabezal de vacio: placa, cuatro ventosas y guias.
    head_parts = [add_box("PackHead", (0.62, 0.16, 0.5), (0, 1.8, 0), steel, bevel=0.02)]
    for index in range(4):
        x = -0.18 + (index % 2) * 0.36
        z = -0.16 + (index // 2) * 0.32
        head_parts.append(
            add_cylinder(f"PackCup{index}", 0.045, 0.14, (x, 1.66, z), rubber, vertices=12, vertical=True)
        )
    head = join(head_parts, "PackHead")

    # Barra de sellado.
    seal = add_box("SealBar", (0.6, 0.1, 0.5), (0, 1.5, 0), orange, bevel=0.015)

    return {"body": body, "head": head, "seal": seal}


# ---------------------------------------------------------------------------
# Almacenes y logística ampliada
# ---------------------------------------------------------------------------


def build_high_bay_rack(materials: dict) -> list:
    """Estantería de gran altura para producto terminado (4 cuerpos, 4 niveles)."""
    blue = materials["rack_blue"]
    orange = materials["orange"]
    steel = materials["steel"]
    wood = materials["wood"]
    cardboard = materials["cardboard"]

    bays = 4
    bay_width = 2.4
    depth = 1.15
    height = 7.2
    levels = [0.12, 1.85, 3.55, 5.25, 6.95]
    half_width = (bays * bay_width) / 2

    parts = []

    # Montantes y arriostramiento de los marcos extremos.
    for index in range(bays + 1):
        x = -half_width + index * bay_width
        for z in (-depth, depth):
            parts.append(
                add_box(
                    f"HBRackPost{index}{z}",
                    (0.12, height, 0.12),
                    (x, height / 2, z),
                    blue,
                    bevel=0.008,
                )
            )
        if index in (0, bays):
            for level in range(2):
                y0 = 0.25 + level * 3.4
                y1 = y0 + 2.9
                dz = 2 * depth
                dy = y1 - y0
                length = math.hypot(dz, dy)
                angle = math.atan2(dz, dy) * (1 if level % 2 == 0 else -1)
                brace = add_box(
                    f"HBBrace{index}{level}",
                    (0.05, length, 0.05),
                    (x, (y0 + y1) / 2, 0),
                    steel,
                    bevel=0.0,
                )
                brace.rotation_euler = (angle, 0, 0)
                parts.append(brace)

    # Vigas naranjas, largueros y carga encajonada en los niveles inferiores.
    for level_index, y in enumerate(levels):
        for z in (-depth, depth):
            parts.append(
                add_box(
                    f"HBBeam{level_index}{z}",
                    (bays * bay_width, 0.14, 0.07),
                    (0, y, z),
                    orange,
                    bevel=0.006,
                )
            )
        for bay in range(bays):
            x = -half_width + bay_width / 2 + bay * bay_width
            parts.append(
                add_box(
                    f"HBSlat{level_index}{bay}",
                    (bay_width - 0.06, 0.035, 2 * depth),
                    (x, y + 0.085, 0),
                    steel,
                    bevel=0.0,
                )
            )

            # No todas las posiciones están ocupadas: da sensación de almacén real.
            if level_index >= len(levels) - 1 or (bay * 2 + level_index) % 3 == 2:
                continue

            base_y = y + 0.13
            for board in (-0.36, 0.0, 0.36):
                parts.append(
                    add_box(
                        f"HBWood{level_index}{bay}{board}",
                        (1.02, 0.05, 0.12),
                        (x, base_y, board),
                        wood,
                        bevel=0.0,
                    )
                )
            for block in (-0.4, 0.0, 0.4):
                parts.append(
                    add_box(
                        f"HBBlock{level_index}{bay}{block}",
                        (0.12, 0.09, 0.86),
                        (x + block, base_y + 0.06, 0),
                        wood,
                        bevel=0.0,
                    )
                )
            for col in (-0.27, 0.27):
                for row in (-0.2, 0.2):
                    parts.append(
                        add_box(
                            f"HBCrate{level_index}{bay}{col}{row}",
                            (0.5, 0.38, 0.38),
                            (x + col, base_y + 0.3, row),
                            cardboard,
                            bevel=0.0,
                        )
                    )

    return parts


def build_wrapped_pallet(materials: dict) -> list:
    """Palé de producto terminado envuelto en film retráctil."""
    wood = materials["wood"]
    cardboard = materials["cardboard"]
    label = materials["paint_light"]
    film = materials["film"]

    parts = []

    # Palé de madera.
    for z in (-0.4, 0.0, 0.4):
        parts.append(add_box(f"WPBaseBoard{z}", (1.15, 0.05, 0.12), (0, 0.025, z), wood, bevel=0.0))
    for x in (-0.45, 0.0, 0.45):
        parts.append(add_box(f"WPBlock{x}", (0.14, 0.09, 0.96), (x, 0.095, 0), wood, bevel=0.0))
    for z in (-0.4, -0.2, 0.0, 0.2, 0.4):
        parts.append(add_box(f"WPDeck{z}", (1.15, 0.04, 0.15), (0, 0.16, z), wood, bevel=0.0))

    # Cajas apiladas en tres capas.
    for layer in range(3):
        y = 0.38 + layer * 0.41
        for x in (-0.28, 0.28):
            for z in (-0.23, 0.23):
                parts.append(
                    add_box(
                        f"WPCrate{layer}{x}{z}",
                        (0.52, 0.4, 0.42),
                        (x, y, z),
                        cardboard,
                        bevel=0.008,
                    )
                )

    # Film retráctil envolviendo la carga y etiqueta de trazabilidad.
    parts.append(add_box("WPFilm", (1.2, 1.18, 1.02), (0, 0.78, 0), film, bevel=0.04))
    for y in (-0.55, 0.55):
        parts.append(add_box(f"WPFilmBand{y}", (1.22, 0.06, 1.04), (0, 0.78 + y, 0), film, bevel=0.02))
    parts.append(add_box("WPLabel", (0.28, 0.2, 0.01), (0, 0.95, 0.52), label, bevel=0.0))

    return parts


def build_ibc_tank(materials: dict) -> list:
    """Contenedor IBC de granulado: cuba de HDPE, jaula metálica y válvula."""
    hdpe = materials["hdpe"]
    steel = materials["steel"]
    dark = materials["dark_steel"]
    wood = materials["wood"]

    parts = []

    # Palé base.
    for z in (-0.38, 0.0, 0.38):
        parts.append(add_box(f"IBCRunner{z}", (1.18, 0.13, 0.14), (0, 0.065, z), wood, bevel=0.006))
    parts.append(add_box("IBCDeck", (1.2, 0.05, 1.0), (0, 0.155, 0), wood, bevel=0.006))

    # Cuba de HDPE con tapa y boca de llenado.
    parts.append(add_box("IBCTank", (0.94, 1.05, 0.86), (0, 0.18 + 0.525, 0), hdpe, bevel=0.1))
    parts.append(add_cylinder("IBCNeck", 0.19, 0.07, (0, 1.25, 0), hdpe, vertices=20, vertical=True))
    parts.append(add_cylinder("IBCCap", 0.15, 0.06, (0, 1.3, 0), dark, vertices=20, vertical=True))

    # Jaula de tubos metálicos.
    for x in (-0.48, 0.0, 0.48):
        for z in (-0.44, 0.44):
            parts.append(
                add_cylinder(
                    f"IBCPost{x}{z}",
                    0.022,
                    1.08,
                    (x, 0.7, z),
                    steel,
                    vertices=10,
                    vertical=True,
                )
            )
    for y in (0.24, 0.52, 0.8, 1.08, 1.22):
        for z in (-0.44, 0.44):
            parts.append(add_box(f"IBCHRail{y}{z}", (1.0, 0.035, 0.035), (0, y, z), steel, bevel=0.0))
        for x in (-0.48, 0.48):
            parts.append(add_box(f"IBCVRail{y}{x}", (0.035, 0.035, 0.92), (x, y, 0), steel, bevel=0.0))

    # Válvula de descarga frontal.
    parts.append(add_cylinder("IBCValve", 0.05, 0.2, (0, 0.34, 0.5), dark, vertices=14))
    parts.append(add_cylinder("IBCValveCap", 0.075, 0.05, (0, 0.34, 0.62), dark, vertices=14))

    return parts


def build_barrel(materials: dict) -> list:
    """Bidón industrial de 200 litros con refuerzos y tapa."""
    body = materials["rack_blue"]
    orange = materials["orange"]
    dark = materials["dark_steel"]

    parts = [
        add_cylinder("BarrelBody", 0.29, 0.88, (0, 0.44, 0), body, vertices=24, vertical=True),
        add_cylinder("BarrelRibLow", 0.3, 0.035, (0, 0.27, 0), body, vertices=24, vertical=True),
        add_cylinder("BarrelRibHigh", 0.3, 0.035, (0, 0.61, 0), body, vertices=24, vertical=True),
        add_cylinder("BarrelBand", 0.297, 0.07, (0, 0.44, 0), orange, vertices=24, vertical=True),
        add_cylinder("BarrelRim", 0.295, 0.03, (0, 0.875, 0), dark, vertices=24, vertical=True),
        add_cylinder("BarrelLid", 0.25, 0.02, (0, 0.885, 0), dark, vertices=24, vertical=True),
        add_cylinder("BarrelBung", 0.045, 0.035, (0.12, 0.905, 0), dark, vertices=12, vertical=True),
    ]
    return parts


def build_shelving(materials: dict) -> list:
    """Estantería ligera de repuestos y embalajes con cajas y bandejas."""
    blue = materials["rack_blue"]
    steel = materials["steel"]
    orange = materials["orange"]
    cardboard = materials["cardboard"]
    cardboard_dark = materials["cardboard_dark"]
    bin_blue = materials["bin_blue"]
    paint_light = materials["paint_light"]

    bays = 4
    bay_width = 1.4
    width = bays * bay_width
    depth = 0.32
    height = 3.0
    levels = [0.15, 0.95, 1.75, 2.55]
    half_width = width / 2

    parts = []

    for index in range(bays + 1):
        x = -half_width + index * bay_width
        for z in (-depth, depth):
            parts.append(
                add_box(
                    f"SHPost{index}{z}",
                    (0.07, height, 0.07),
                    (x, height / 2, z),
                    blue,
                    bevel=0.006,
                )
            )
        # Refuerzo horizontal del marco lateral.
        parts.append(
            add_box(f"SHFrame{index}", (0.04, 0.04, 2 * depth), (x, 1.55, 0), blue, bevel=0.0)
        )

    for level_index, y in enumerate(levels):
        parts.append(
            add_box(
                f"SHShelf{level_index}",
                (width, 0.04, 2 * depth + 0.04),
                (0, y, 0),
                paint_light,
                bevel=0.005,
            )
        )
        parts.append(
            add_box(
                f"SHShelfBeam{level_index}",
                (width, 0.07, 0.05),
                (0, y - 0.05, depth + 0.04),
                orange,
                bevel=0.0,
            )
        )

        for bay in range(bays):
            x = -half_width + bay_width / 2 + bay * bay_width
            shelf_top = y + 0.02
            kind = (bay + level_index * 2) % 3
            if kind == 0:
                for cx in (-0.32, 0.32):
                    parts.append(
                        add_box(
                            f"SHCarton{level_index}{bay}{cx}",
                            (0.5, 0.34, 0.44),
                            (x + cx, shelf_top + 0.17, 0),
                            cardboard,
                            bevel=0.008,
                        )
                    )
            elif kind == 1:
                for cx in (-0.42, 0.0, 0.42):
                    parts.append(
                        add_box(
                            f"SHBin{level_index}{bay}{cx}",
                            (0.36, 0.24, 0.44),
                            (x + cx, shelf_top + 0.12, 0),
                            bin_blue,
                            bevel=0.008,
                        )
                    )
            else:
                parts.append(
                    add_box(
                        f"SHLongBox{level_index}{bay}",
                        (0.9, 0.4, 0.46),
                        (x, shelf_top + 0.2, 0),
                        cardboard_dark,
                        bevel=0.008,
                    )
                )
                parts.append(
                    add_box(
                        f"SHLongLabel{level_index}{bay}",
                        (0.3, 0.14, 0.012),
                        (x, shelf_top + 0.22, 0.235),
                        paint_light,
                        bevel=0.0,
                    )
                )

    return parts


# ---------------------------------------------------------------------------
# Entorno urbano: edificios, farolas, árboles y peatones
# ---------------------------------------------------------------------------


def add_sphere(
    name: str,
    radius: float,
    location: tuple[float, float, float],
    material,
    scale: tuple[float, float, float] = (1.0, 1.0, 1.0),
    segments: int = 16,
    rings: int = 10,
):
    """Esfera (follaje, remates) en el marco de autoría Y-arriba."""
    bpy.ops.mesh.primitive_uv_sphere_add(
        radius=radius, location=location, segments=segments, ring_count=rings
    )
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = scale
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    assign_material(obj, material)
    shade_smooth(obj, 60)
    return obj


def build_city_building(
    materials: dict,
    name: str,
    width: float,
    depth: float,
    stories: int,
    ground_h: float,
    upper_h: float,
    facade_color: tuple[float, float, float, float],
    accent_color: tuple[float, float, float, float],
    industrial: bool = False,
) -> list:
    """Edificio urbano sencillo con escaparate, ventanas y equipos de cubierta."""
    facade = make_material(f"{name}Fachada", facade_color, metallic=0.0, roughness=0.82)
    accent = make_material(f"{name}Acento", accent_color, metallic=0.15, roughness=0.55)
    frame = materials["dark_steel"]
    steel = materials["steel"]
    glass_cool = make_material(
        f"{name}VentanaFria", (0.42, 0.58, 0.74, 1), metallic=0.3, roughness=0.15,
        emission=(0.38, 0.55, 0.78, 1),
    )
    glass_warm = make_material(
        f"{name}VentanaCalida", (0.86, 0.66, 0.36, 1), metallic=0.2, roughness=0.2,
        emission=(0.95, 0.68, 0.32, 1),
    )
    glass_shop = make_material(
        f"{name}Escaparate",
        (0.06, 0.11, 0.15, 1), metallic=0.4, roughness=0.1,
        emission=(0.16, 0.28, 0.34, 1),
    )

    total_height = ground_h + (stories - 1) * upper_h
    half_w = width / 2
    half_d = depth / 2
    parts = []

    parts.append(add_box(f"{name}Body", (width, total_height, depth), (0, total_height / 2, 0), facade, bevel=0.05))
    parts.append(add_box(f"{name}Plinth", (width + 0.12, 1.0, depth + 0.12), (0, 0.5, 0), accent, bevel=0.03))
    parts.append(add_box(f"{name}Parapet", (width + 0.24, 0.5, depth + 0.24), (0, total_height + 0.1, 0), accent, bevel=0.03))
    parts.append(add_box(f"{name}Belt", (width + 0.16, 0.28, depth + 0.16), (0, ground_h, 0), accent, bevel=0.02))

    # Equipos de cubierta.
    parts.append(add_box(f"{name}RoofUnit", (2.0, 0.75, 1.5), (width * 0.2, total_height + 0.55, 0), steel, bevel=0.04))
    parts.append(
        add_cylinder(f"{name}RoofVent", 0.34, 0.4, (-width * 0.2, total_height + 0.5, 0), steel, vertices=14, vertical=True)
    )

    # Planta baja: escaparates, puerta y toldo en las fachadas frontales y traseras.
    bays = max(2, int(width / 3.2))
    bay_width = width / bays
    for side in (-1, 1):
        z_frame = side * (half_d + 0.03)
        z_glass = side * (half_d + 0.065)
        for bay in range(bays):
            cx = -half_w + bay_width * (bay + 0.5)
            if bay == bays // 2:
                # Puerta de acceso.
                parts.append(add_box(f"{name}DoorFrame{side}{bay}", (1.5, 2.5, 0.07), (cx, 1.45, z_frame), frame, bevel=0.0))
                parts.append(add_box(f"{name}Door{side}{bay}", (1.28, 2.25, 0.05), (cx, 1.33, z_glass), glass_shop, bevel=0.0))
            else:
                w = bay_width * 0.66
                parts.append(add_box(f"{name}ShopFrame{side}{bay}", (w + 0.18, 2.25, 0.06), (cx, 1.7, z_frame), frame, bevel=0.0))
                parts.append(add_box(f"{name}ShopGlass{side}{bay}", (w, 2.0, 0.04), (cx, 1.7, z_glass), glass_shop, bevel=0.0))
        # Toldo y placa de rótulo.
        parts.append(add_box(f"{name}Awning{side}", (width * 0.94, 0.18, 0.55), (0, 3.05, side * (half_d + 0.18)), accent, bevel=0.02))
        parts.append(add_box(f"{name}Sign{side}", (width * 0.34, 0.5, 0.08), (0, 3.55, side * (half_d + 0.05)), materials["paint_light"], bevel=0.015))

    # Planta baja en los laterales (±X): escaparates más pequeños.
    side_bays = max(1, int(depth / 3.4))
    side_bay = depth / side_bays
    for side in (-1, 1):
        x_frame = side * (half_w + 0.03)
        x_glass = side * (half_w + 0.065)
        for bay in range(side_bays):
            cz = -half_d + side_bay * (bay + 0.5)
            w = min(1.9, side_bay * 0.62)
            parts.append(add_box(f"{name}SideShopFrame{side}{bay}", (0.06, 2.1, w + 0.18), (x_frame, 1.7, cz), frame, bevel=0.0))
            parts.append(add_box(f"{name}SideShopGlass{side}{bay}", (0.04, 1.85, w), (x_glass, 1.7, cz), glass_shop, bevel=0.0))

    # Plantas superiores: ventanas con marco en las cuatro fachadas.
    if stories > 1:
        cols_z = max(2, int(width / (3.4 if industrial else 2.9)))
        cols_x = max(1, int(depth / (3.4 if industrial else 3.1)))
        win_h = upper_h * (0.46 if not industrial else 0.38)

        for floor_index in range(1, stories):
            y = ground_h + (floor_index - 1) * upper_h + upper_h * 0.55
            for side in (-1, 1):
                # Fachadas ±Z.
                bay = width / cols_z
                w = min(2.2 if industrial else 1.55, bay * (0.66 if industrial else 0.54))
                for col in range(cols_z):
                    cx = -half_w + bay * (col + 0.5)
                    z_frame = side * (half_d + 0.03)
                    z_glass = side * (half_d + 0.062)
                    warm = (col + floor_index + side) % 4 == 0
                    parts.append(add_box(f"{name}WinFrameZ{floor_index}{side}{col}", (w + 0.16, win_h + 0.16, 0.06), (cx, y, z_frame), frame, bevel=0.0))
                    parts.append(add_box(f"{name}WinGlassZ{floor_index}{side}{col}", (w, win_h, 0.04), (cx, y, z_glass), glass_warm if warm else glass_cool, bevel=0.0))
                # Fachadas ±X.
                bay_x = depth / cols_x
                w_x = min(2.0 if industrial else 1.45, bay_x * (0.64 if industrial else 0.52))
                for col in range(cols_x):
                    cz = -half_d + bay_x * (col + 0.5)
                    x_frame = side * (half_w + 0.03)
                    x_glass = side * (half_w + 0.062)
                    warm = (col + floor_index + side) % 4 == 0
                    parts.append(add_box(f"{name}WinFrameX{floor_index}{side}{col}", (0.06, win_h + 0.16, w_x + 0.16), (x_frame, y, cz), frame, bevel=0.0))
                    parts.append(add_box(f"{name}WinGlassX{floor_index}{side}{col}", (0.04, win_h, w_x), (x_glass, y, cz), glass_warm if warm else glass_cool, bevel=0.0))

    if industrial:
        # Gran portón enrollable en la fachada trasera.
        parts.append(add_box(f"{name}ShutterFrame", (4.2, 3.2, 0.08), (0, 1.6, -(half_d + 0.05)), frame, bevel=0.0))
        for slat in range(8):
            parts.append(
                add_box(
                    f"{name}ShutterSlat{slat}",
                    (3.9, 0.26, 0.05),
                    (0, 0.35 + slat * 0.36, -(half_d + 0.09)),
                    accent,
                    bevel=0.0,
                )
            )

    return parts


def build_street_lamp(materials: dict) -> list:
    """Farola urbana de 6 m con brazo y luminaria LED."""
    dark = materials["dark_steel"]
    light = make_material(
        "FarolLuz", (1.0, 0.86, 0.62, 1), roughness=0.3, emission=(1.0, 0.8, 0.5, 1)
    )
    parts = [
        add_cylinder("StreetLampBase", 0.2, 0.35, (0, 0.175, 0), dark, vertices=16, vertical=True),
        add_cylinder("StreetLampPole", 0.085, 6.0, (0, 3.0, 0), dark, vertices=14, vertical=True),
        add_box("StreetLampArm", (1.3, 0.09, 0.09), (0.55, 6.05, 0), dark, bevel=0.01),
        add_box("StreetLampHead", (0.56, 0.11, 0.26), (1.15, 6.08, 0), dark, bevel=0.02),
        add_box("StreetLampLight", (0.42, 0.035, 0.17), (1.15, 6.01, 0), light, bevel=0.01),
    ]
    return parts


def build_tree(materials: dict) -> list:
    """Árbol urbano sencillo: tronco y copa frondosa."""
    trunk = make_material("Tronco", (0.24, 0.16, 0.1, 1), metallic=0.0, roughness=0.9)
    leaf_a = make_material("FollajeA", (0.14, 0.34, 0.16, 1), metallic=0.0, roughness=0.85)
    leaf_b = make_material("FollajeB", (0.2, 0.43, 0.19, 1), metallic=0.0, roughness=0.85)
    parts = [
        add_cylinder("TreeTrunk", 0.16, 2.7, (0, 1.35, 0), trunk, vertices=12, vertical=True),
        add_sphere("TreeCrownA", 1.35, (0, 3.55, 0), leaf_a, scale=(1.0, 0.95, 1.0), segments=16, rings=10),
        add_sphere("TreeCrownB", 1.0, (0.78, 4.15, 0.25), leaf_b, scale=(1.0, 0.9, 1.0), segments=14, rings=8),
        add_sphere("TreeCrownC", 0.95, (-0.72, 3.95, -0.3), leaf_b, segments=14, rings=8),
    ]
    return parts


def build_pedestrian(
    jacket_color: tuple[float, float, float, float],
    pants_color: tuple[float, float, float, float],
    hair_color: tuple[float, float, float, float],
    shoe_color: tuple[float, float, float, float],
) -> list:
    """Peatón articulado con ropa de calle, mismo esqueleto que el operario."""
    skin = make_material("PedPiel", (0.72, 0.53, 0.42, 1), roughness=0.65)
    jacket = make_material("PedChaqueta", jacket_color, roughness=0.75)
    pants = make_material("PedPantalon", pants_color, roughness=0.85)
    shoes = make_material("PedZapato", shoe_color, roughness=0.7)
    hair = make_material("PedPelo", hair_color, roughness=0.9)

    parts: list = []

    def add_part(
        name: str,
        size: tuple[float, float, float],
        pivot: tuple[float, float, float],
        offset: tuple[float, float, float],
        material,
        parent=None,
        bevel: float = 0.02,
    ):
        bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0, 0, 0))
        obj = bpy.context.active_object
        obj.name = name
        obj.scale = size
        bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
        obj.data.transform(Matrix.Translation(offset))
        obj.location = pivot
        assign_material(obj, material)
        if bevel > 0:
            modifier = obj.modifiers.new("Bevel", "BEVEL")
            modifier.width = bevel
            modifier.segments = 2
            modifier.limit_method = "ANGLE"
            bpy.context.view_layer.objects.active = obj
            bpy.ops.object.modifier_apply(modifier=modifier.name)
        if parent is not None:
            obj.parent = parent
            obj.matrix_parent_inverse = parent.matrix_world.inverted()
        parts.append(obj)
        return obj

    hips = add_part("PedHips", (0.32, 0.2, 0.22), (0, 0.95, 0), (0, 0, 0), pants)
    torso = add_part("PedTorso", (0.38, 0.5, 0.25), (0, 1.02, 0), (0, 0.25, 0), jacket, hips)
    head = add_part("PedHead", (0.19, 0.22, 0.2), (0, 1.54, 0), (0, 0.11, 0), skin, torso, bevel=0.05)
    add_part("PedHair", (0.205, 0.11, 0.215), (0, 1.55, 0), (0, 0.185, 0), hair, head, bevel=0.04)

    for side, sign in (("L", 1), ("R", -1)):
        arm = add_part(
            f"PedArm{side}", (0.11, 0.3, 0.13), (sign * 0.225, 1.47, 0), (0, -0.15, 0), jacket, torso
        )
        forearm = add_part(
            f"PedForearm{side}", (0.095, 0.27, 0.105), (sign * 0.225, 1.17, 0), (0, -0.135, 0), jacket, arm
        )
        add_part(
            f"PedHand{side}", (0.09, 0.1, 0.09), (sign * 0.225, 0.9, 0), (0, -0.04, 0), skin, forearm, bevel=0.02
        )
        thigh = add_part(
            f"PedThigh{side}", (0.14, 0.44, 0.16), (sign * 0.09, 0.92, 0), (0, -0.22, 0), pants, hips
        )
        shin = add_part(
            f"PedShin{side}", (0.12, 0.44, 0.14), (sign * 0.09, 0.48, 0), (0, -0.22, 0), pants, thigh
        )
        add_part(
            f"PedShoe{side}", (0.14, 0.11, 0.28), (sign * 0.09, 0.06, 0), (0, -0.015, 0.055), shoes, shin, bevel=0.02
        )

    return parts

# ---------------------------------------------------------------------------

# Orquestación
# ---------------------------------------------------------------------------


def main() -> None:
    args = parse_args()
    os.makedirs(args.out, exist_ok=True)
    os.makedirs(args.blend, exist_ok=True)
    materials = build_materials()

    # 1. Silo de materia prima.
    reset_scene()
    materials = build_materials()
    silo = build_silo(materials)
    export_glb(silo, args.out, "silo.glb")
    save_blend(args.blend, "silo.blend")

    # 2. Extrusora.
    reset_scene()
    materials = build_materials()
    extruder = build_extruder(materials)
    export_glb(
        [extruder["body"], extruder["parison"], extruder["screw"]],
        args.out,
        "extruder.glb",
    )
    save_blend(args.blend, "extruder.blend")

    # 3. Sopladora.
    reset_scene()
    materials = build_materials()
    blower = build_blower(materials)
    export_glb(
        [blower["body"], blower["mold_left"], blower["mold_right"], blower["blow_pin"]],
        args.out,
        "blower.glb",
    )
    save_blend(args.blend, "blower.blend")

    # 4. Cinta transportadora.
    reset_scene()
    materials = build_materials()
    conveyor = build_conveyor(materials)
    export_glb([conveyor["body"]], args.out, "conveyor.glb")
    save_blend(args.blend, "conveyor.blend")

    # 5. Estación de inspección.
    reset_scene()
    materials = build_materials()
    inspector = build_inspector(materials)
    export_glb([inspector["body"], inspector["pusher"], inspector["scan"]], args.out, "inspector.glb")
    save_blend(args.blend, "inspector.blend")

    # 6. Envase.
    reset_scene()
    materials = build_materials()
    bottle = build_bottle(materials)
    export_glb(bottle, args.out, "bottle.glb")
    save_blend(args.blend, "bottle.blend")

    # 7. Palé con cajas.
    reset_scene()
    materials = build_materials()
    pallet = build_pallet(materials)
    export_glb([join(pallet, "Pallet")], args.out, "pallet.glb")
    save_blend(args.blend, "pallet.blend")

    # 8. Armario eléctrico.
    reset_scene()
    materials = build_materials()
    panel = build_panel(materials)
    export_glb([join(panel, "Panel")], args.out, "panel.glb")
    save_blend(args.blend, "panel.blend")

    # 9. Barrera de seguridad.
    reset_scene()
    materials = build_materials()
    guardrail = build_guardrail(materials)
    export_glb([join(guardrail, "Guardrail")], args.out, "guardrail.glb")
    save_blend(args.blend, "guardrail.blend")

    # 10. Estantería de paletización.
    reset_scene()
    materials = build_materials()
    rack = build_rack(materials)
    export_glb([join(rack, "Rack")], args.out, "rack.glb")
    save_blend(args.blend, "rack.blend")

    # 11. Saco de granulado.
    reset_scene()
    materials = build_materials()
    sack = build_sack(materials)
    export_glb([join(sack, "Sack")], args.out, "sack.glb")
    save_blend(args.blend, "sack.blend")

    # 12. Caja de cartón.
    reset_scene()
    materials = build_materials()
    carton = build_carton_box(materials)
    export_glb([join(carton, "Carton")], args.out, "carton.glb")
    save_blend(args.blend, "carton.blend")

    # 13. Montacargas (con piezas animables).
    reset_scene()
    materials = build_materials()
    forklift = build_forklift(materials)
    export_glb(
        [forklift["body"], forklift["mast"], forklift["forks"], forklift["wheels"]],
        args.out,
        "forklift.glb",
    )
    save_blend(args.blend, "forklift.blend")

    # 14. Camión de despacho.
    reset_scene()
    materials = build_materials()
    truck = build_truck(materials)
    export_glb([truck["body"], truck["wheels"]], args.out, "truck.glb")
    save_blend(args.blend, "truck.blend")

    # 15. Luminaria industrial.
    reset_scene()
    materials = build_materials()
    lamp = build_lamp(materials)
    export_glb([join(lamp, "Lamp")], args.out, "lamp.glb")
    save_blend(args.blend, "lamp.blend")

    # 17. Empaquetadora automática.
    reset_scene()
    materials = build_materials()
    packer = build_packer(materials)
    export_glb([packer["body"], packer["head"], packer["seal"]], args.out, "packer.glb")
    save_blend(args.blend, "packer.blend")
    # 16. Operario articulado (jerarquía padre-hijo).
    reset_scene()
    materials = build_materials()
    worker = build_worker(materials)
    export_glb_hierarchy(worker, args.out, "worker.glb")
    save_blend(args.blend, "worker.blend")

    # 18. Almacén de producto terminado: estantería de gran altura.
    reset_scene()
    materials = build_materials()
    high_bay = build_high_bay_rack(materials)
    export_glb([join(high_bay, "HighBayRack")], args.out, "high_bay_rack.glb")
    save_blend(args.blend, "high_bay_rack.blend")

    # 19. Palé de producto terminado envuelto en film.
    reset_scene()
    materials = build_materials()
    wrapped = build_wrapped_pallet(materials)
    export_glb([join(wrapped, "WrappedPallet")], args.out, "wrapped_pallet.glb")
    save_blend(args.blend, "wrapped_pallet.blend")

    # 20. Contenedor IBC para materia prima.
    reset_scene()
    materials = build_materials()
    ibc = build_ibc_tank(materials)
    export_glb([join(ibc, "IBCTank")], args.out, "ibc_tank.glb")
    save_blend(args.blend, "ibc_tank.blend")

    # 21. Bidón industrial.
    reset_scene()
    materials = build_materials()
    barrel = build_barrel(materials)
    export_glb([join(barrel, "Barrel")], args.out, "barrel.glb")
    save_blend(args.blend, "barrel.blend")

    # 22. Estantería ligera de repuestos y embalajes.
    reset_scene()
    materials = build_materials()
    shelving = build_shelving(materials)
    export_glb([join(shelving, "Shelving")], args.out, "shelving.glb")
    save_blend(args.blend, "shelving.blend")

    # 23. Edificios urbanos (tres variantes).
    reset_scene()
    materials = build_materials()
    building_a = build_city_building(
        materials, "CityBuildingA", 12.0, 10.0, 4, 4.0, 3.0,
        (0.5, 0.42, 0.33, 1), (0.32, 0.19, 0.11, 1),
    )
    export_glb([join(building_a, "CityBuildingA")], args.out, "city_building_a.glb")
    save_blend(args.blend, "city_building_a.blend")

    reset_scene()
    materials = build_materials()
    building_b = build_city_building(
        materials, "CityBuildingB", 13.0, 9.0, 2, 4.6, 3.2,
        (0.33, 0.4, 0.46, 1), (0.56, 0.25, 0.06, 1), industrial=True,
    )
    export_glb([join(building_b, "CityBuildingB")], args.out, "city_building_b.glb")
    save_blend(args.blend, "city_building_b.blend")

    reset_scene()
    materials = build_materials()
    building_c = build_city_building(
        materials, "CityBuildingC", 10.0, 10.0, 5, 4.0, 3.0,
        (0.54, 0.55, 0.56, 1), (0.1, 0.31, 0.33, 1),
    )
    export_glb([join(building_c, "CityBuildingC")], args.out, "city_building_c.glb")
    save_blend(args.blend, "city_building_c.blend")

    # 24. Farola urbana.
    reset_scene()
    materials = build_materials()
    street_lamp = build_street_lamp(materials)
    export_glb([join(street_lamp, "StreetLamp")], args.out, "street_lamp.glb")
    save_blend(args.blend, "street_lamp.blend")

    # 25. Árbol urbano.
    reset_scene()
    materials = build_materials()
    tree = build_tree(materials)
    export_glb([join(tree, "Tree")], args.out, "tree.glb")
    save_blend(args.blend, "tree.blend")

    # 26. Peatones con ropa de calle (tres variantes).
    for suffix, jacket_color, pants_color, hair_color, shoe_color in (
        ("a", (0.14, 0.28, 0.5, 1), (0.34, 0.31, 0.26, 1), (0.09, 0.07, 0.06, 1), (0.08, 0.07, 0.07, 1)),
        ("b", (0.52, 0.16, 0.14, 1), (0.13, 0.17, 0.24, 1), (0.28, 0.17, 0.09, 1), (0.2, 0.18, 0.16, 1)),
        ("c", (0.16, 0.38, 0.27, 1), (0.22, 0.22, 0.23, 1), (0.42, 0.3, 0.18, 1), (0.1, 0.09, 0.09, 1)),
    ):
        reset_scene()
        materials = build_materials()
        pedestrian = build_pedestrian(jacket_color, pants_color, hair_color, shoe_color)
        export_glb_hierarchy(pedestrian, args.out, f"pedestrian_{suffix}.glb")
        save_blend(args.blend, f"pedestrian_{suffix}.blend")

    # 10. Robot de paletizado (opcional, decorativo).
    # No se exporta: la animación articular requeriría un pivote por eje y no
    # aporta valor al modelo de simulación. El área de paletizado se compone
    # con pallets.glb repetidos.

    print("[ok] modelos generados")


if __name__ == "__main__":
    main()

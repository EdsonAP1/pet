"""Render de comprobaciÃ³n de la planta.

Importa los modelos .glb y los coloca con las MISMAS coordenadas que usa la
aplicaciÃ³n (`src/scene/layout.ts`) para verificar escala, apoyos en el suelo
y solapamientos antes de abrir el navegador.

Uso:
    blender -b -P blender/scripts/render_preview.py -- --models public/models --out docs

Genera:
    docs/preview-isometrica.png
    docs/preview-panoramica.png
"""

from __future__ import annotations

import argparse
import math
import os
import sys

import bpy
from mathutils import Vector

# ---------------------------------------------------------------------------
# DistribuciÃ³n idÃ©ntica a src/scene/layout.ts
# (la aplicaciÃ³n usa Y como altura; Blender usa Z, asÃ­ que y_blender = -z_app)
# ---------------------------------------------------------------------------

POSITIONS = {
    "silo": (-14.5, 0.0, -4.2),
    "extruder": (-9.2, 0.0, 0.0),
    "blower": (-5.4, 0.0, 0.0),
    "conveyor": (-2.85, 0.0, 0.0),
    "inspector": (0.6, 0.0, 0.0),
    "storage": (6.4, 0.0, 0.0),
    "racks": (13.5, 0.0, -3.5),
}

PANELS = [(-12.2, 0.0, -5.1), (2.4, 0.0, -5.1)]
RAILS = [(-12.5, 0.0, -2.6), (-10.5, 0.0, -2.6), (-8.5, 0.0, -2.6),
         (3.4, 0.0, -2.6), (5.4, 0.0, -2.6), (7.4, 0.0, -2.6)]

VIEWS = {
    "isometrica": {
        "position": (18.0, 12.5, 26.0),
        "target": (-3.0, 1.5, -0.5),
    },
    "panoramica": {
        "position": (0.8, 9.2, 26.5),
        "target": (-3.6, 1.5, -0.8),
    },
    "nave": {
        "position": (14.0, 15.0, 34.0),
        "target": (-3.0, 2.0, -2.0),
    },
}


def _material(name: str, color: tuple[float, float, float], roughness: float = 0.85):
    material = bpy.data.materials.get(name)
    if material is not None:
        return material
    material = bpy.data.materials.new(name)
    material.use_nodes = True
    bsdf = material.node_tree.nodes.get("Principled BSDF")
    if bsdf is not None:
        bsdf.inputs["Base Color"].default_value = (*color, 1)
        bsdf.inputs["Roughness"].default_value = roughness
    return material


def add_simple_box(name: str, size, location, material) -> None:
    bpy.ops.mesh.primitive_cube_add(size=1, location=location)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = size
    obj.data.materials.append(material)


def build_shell() -> None:
    """Cerramiento aproximado de la nave (las mismas cotas que la app)."""
    wall = _material("MuroNave", (0.72, 0.74, 0.76))
    skirt = _material("ZocaloNave", (0.16, 0.24, 0.33))
    steel = _material("AceroEstructural", (0.35, 0.4, 0.46), roughness=0.5)
    floor = _material("HormigonPulido", (0.38, 0.39, 0.38), roughness=0.6)
    lamp_mat = _material("Luminaria", (0.95, 0.95, 0.93), roughness=0.3)

    # Suelo.
    bpy.ops.mesh.primitive_plane_add(size=1, location=(0, 0, 0.004))
    ground = bpy.context.active_object
    ground.name = "SueloNave"
    ground.scale = (56, 32, 1)
    ground.data.materials.append(floor)

    # Muro de fondo (z_app = -16 â†’ y_blender = +16).
    add_simple_box("MuroFondo", (56, 0.35, 11), (0, 16, 5.5), wall)
    add_simple_box("ZocaloFondo", (56, 0.4, 1.5), (0, 15.9, 0.75), skirt)
    # Muro izquierdo.
    add_simple_box("MuroIzq", (0.35, 32, 11), (-28, 0, 5.5), wall)
    # Muro derecho con hueco de muelle.
    add_simple_box("MuroDerA", (0.35, 12, 11), (28, 10, 5.5), wall)
    add_simple_box("MuroDerB", (0.35, 12, 11), (28, -10, 5.5), wall)
    add_simple_box("DintelMuelle", (0.35, 8, 4.8), (28, 0, 8.6), wall)
    # Parapeto del frente abierto (z_app = +16 â†’ y_blender = -16).
    add_simple_box("Parapeto", (56, 0.35, 1.1), (0, -16, 0.55), skirt)

    # PÃ³rticos.
    for x in (-28, -20, -12, -4, 4, 12, 20):
        for y in (15.4, -15.4):
            add_simple_box(f"Col{x}{y}", (0.42, 0.42, 10.4), (x, y, 5.2), steel)
        add_simple_box(f"Cercha{x}", (0.25, 30.8, 0.6), (x, 0, 10.2), steel)

    # Luminarias.
    for x in (-24, -16, -8, 0, 8, 16, 24):
        for y in (9, -3):
            add_simple_box(f"Lamp{x}{y}", (0.8, 0.8, 0.14), (x, y, 7.6), lamp_mat)
            add_simple_box(f"LampStem{x}{y}", (0.05, 0.05, 1.2), (x, y, 8.3), steel)



def app_to_blender(point: tuple[float, float, float]) -> tuple[float, float, float]:
    """Convierte (x, altura, profundidad) de la app a coordenadas de Blender."""
    x, y, z = point
    return (x, -z, y)


def parse_args() -> argparse.Namespace:
    argv = sys.argv
    argv = argv[argv.index("--") + 1 :] if "--" in argv else []
    parser = argparse.ArgumentParser()
    parser.add_argument("--models", required=True)
    parser.add_argument("--out", required=True)
    parser.add_argument("--samples", type=int, default=40)
    return parser.parse_args(argv)


def reset_scene() -> None:
    bpy.ops.wm.read_factory_settings(use_empty=True)


def import_model(path: str, location: tuple[float, float, float], rotation_z_deg: float = 0.0):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=path)
    imported = [obj for obj in bpy.data.objects if obj not in before]
    roots = [obj for obj in imported if obj.parent is None]
    bx, by, bz = app_to_blender(location)
    for root in roots:
        root.location = (root.location.x + bx, root.location.y + by, root.location.z + bz)
        if rotation_z_deg:
            root.rotation_euler.z += math.radians(rotation_z_deg)
    return imported


def build_environment() -> None:
    bpy.ops.mesh.primitive_plane_add(size=90, location=(0, 0, -0.02))
    floor = bpy.context.active_object
    floor.name = "Exterior"
    material = bpy.data.materials.new("AsfaltoExterior")
    material.use_nodes = True
    bsdf = material.node_tree.nodes.get("Principled BSDF")
    if bsdf is not None:
        bsdf.inputs["Base Color"].default_value = (0.14, 0.15, 0.16, 1)
        bsdf.inputs["Roughness"].default_value = 0.95
    floor.data.materials.append(material)

    world = bpy.data.worlds.new("Mundo")
    world.use_nodes = True
    background = world.node_tree.nodes.get("Background")
    if background is not None:
        background.inputs["Color"].default_value = (0.012, 0.02, 0.032, 1)
        background.inputs["Strength"].default_value = 1.0
    bpy.context.scene.world = world

    # Luz principal cÃ¡lida y contraluz frÃ­a.
    bpy.ops.object.light_add(type="AREA", location=(6, -12, 16))
    key = bpy.context.active_object
    key.data.energy = 3200
    key.data.size = 14
    key.rotation_euler = (math.radians(28), 0, math.radians(28))

    bpy.ops.object.light_add(type="AREA", location=(-16, 6, 10))
    fill = bpy.context.active_object
    fill.data.energy = 3500
    fill.data.size = 16
    fill.data.color = (0.45, 0.75, 1.0)
    fill.rotation_euler = (math.radians(65), 0, math.radians(-70))

    bpy.ops.object.light_add(type="SUN", location=(0, 0, 20))
    sun = bpy.context.active_object
    sun.data.energy = 1.0
    sun.rotation_euler = (math.radians(35), math.radians(10), math.radians(20))


def build_camera(view: dict, name: str) -> bpy.types.Object:
    camera_data = bpy.data.cameras.new(name)
    camera_data.lens = 42
    camera = bpy.data.objects.new(name, camera_data)
    bpy.context.collection.objects.link(camera)

    position = Vector(app_to_blender(view["position"]))
    target = Vector(app_to_blender(view["target"]))
    camera.location = position
    direction = target - position
    camera.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    return camera


def setup_render(samples: int) -> None:
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = samples
    scene.cycles.use_denoising = True
    scene.render.resolution_x = 1600
    scene.render.resolution_y = 900
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.view_settings.view_transform = "Filmic"
    scene.view_settings.look = "Medium High Contrast"


def main() -> None:
    args = parse_args()
    models_dir = os.path.abspath(args.models)
    out_dir = os.path.abspath(args.out)
    os.makedirs(out_dir, exist_ok=True)

    reset_scene()
    build_environment()
    build_shell()

    model_files = {
        "silo": "silo.glb",
        "extruder": "extruder.glb",
        "blower": "blower.glb",
        "conveyor": "conveyor.glb",
        "inspector": "inspector.glb",
        "pallet": "pallet.glb",
        "panel": "panel.glb",
        "guardrail": "guardrail.glb",
    }

    missing = [name for name in model_files.values() if not os.path.exists(os.path.join(models_dir, name))]
    if missing:
        raise SystemExit(f"Faltan modelos en {models_dir}: {missing}")

    # MÃ¡quinas principales.
    for key in ("silo", "extruder", "blower", "conveyor", "inspector"):
        import_model(os.path.join(models_dir, model_files[key]), POSITIONS[key])

    # AlmacÃ©n: dos columnas de tres palets, igual que StorageArea en la app.
    for index in range(6):
        column = index // 3
        row = index % 3
        import_model(
            os.path.join(models_dir, "pallet.glb"),
            (POSITIONS["racks"][0] + column * 1.35, 0.0, POSITIONS["racks"][2] + row * 1.4 - 1.4),
        )

    for position in PANELS:
        import_model(os.path.join(models_dir, "panel.glb"), position, rotation_z_deg=90)

    for position in RAILS:
        import_model(os.path.join(models_dir, "guardrail.glb"), position)

    # --- Nuevos elementos de la nave ---------------------------------------
    for position in ((-25.6, 0.0, -6.2), (-25.6, 0.0, 4.2)):
        import_model(os.path.join(models_dir, "rack.glb"), position, rotation_z_deg=90)

    import_model(os.path.join(models_dir, "forklift.glb"), (13.5, 0.0, 6.4), rotation_z_deg=-90)
    import_model(os.path.join(models_dir, "truck.glb"), (25.5, 0.0, 0.0))
    import_model(os.path.join(models_dir, "packer.glb"), (5.6, 0.0, 0.0))

    for row in range(3):
        for column in range(4):
            for level in range(2):
                import_model(
                    os.path.join(models_dir, "sack.glb"),
                    (-21.2 + column * 0.72, 0.42 + level * 0.46, -9.4 + row * 0.46),
                )

    for index in range(3):
        import_model(os.path.join(models_dir, "pallet.glb"), (18.4, 0.0, -3.2 + index * 1.5))

    # Operarios en sus puestos.
    import_model(os.path.join(models_dir, "worker.glb"), (-10.6, 0.0, 1.4), rotation_z_deg=-90)
    import_model(os.path.join(models_dir, "worker.glb"), (-4.4, 0.0, 1.9), rotation_z_deg=-90)
    import_model(os.path.join(models_dir, "worker.glb"), (2.0, 0.0, 1.6), rotation_z_deg=-90)

    setup_render(args.samples)

    for name, view in VIEWS.items():
        camera = build_camera(view, f"Camara_{name}")
        bpy.context.scene.camera = camera
        bpy.context.scene.render.filepath = os.path.join(out_dir, f"preview-{name}.png")
        bpy.ops.render.render(write_still=True)
        print(f"[render] preview-{name}.png")


if __name__ == "__main__":
    main()

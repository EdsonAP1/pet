# AGENTS.md

Guía para personas y agentes automáticos que trabajen en este repositorio.

## Qué es este proyecto

Simulador industrial 3D de una línea de extrusión-soplado de envases de HDPE. Combina:

- un **motor de simulación por eventos discretos** en TypeScript puro;
- una **escena 3D** en React Three Fiber que representa el estado del motor;
- un **dashboard** con Chart.js alimentado por snapshots del motor;
- **modelos GLB** generados programáticamente con Blender y `bpy`.

La interfaz está **íntegramente en español**. No se usan emojis como iconos: los iconos son SVG propios (`src/components/Icon.tsx`).

## Comandos

```bash
pnpm install          # dependencias (nodeLinker hoisted)
pnpm dev              # servidor de desarrollo
pnpm build            # typecheck + build de producción
pnpm typecheck        # solo TypeScript
pnpm test             # 79 pruebas
pnpm verify           # typecheck + tests + build
pnpm models:inspect   # valida los .glb (nombres y dimensiones)
pnpm blender:models   # regenera los modelos con Blender
pnpm blender:preview  # renderiza docs/preview-*.png con la distribución real
```

## Invariantes que no se deben romper

1. **`src/simulation/**` no importa React, Three.js ni nada del DOM.** Debe poder ejecutarse en Node.
2. **Ningún componente calcula estadísticas.** Todo proviene de `SimulationSnapshot` o de los accesores del motor.
3. **Nada de `Math.random()` ni `Date.now()` dentro del motor.** Toda la aleatoriedad pasa por `Rng` con semilla.
4. **Los acumuladores de tiempo solo cambian al procesar eventos**, nunca en el bucle de renderizado. Romper esto destruye el determinismo.
5. **Una sola instancia del motor** por sesión; se reinicia con `engine.reset(params)`, no se recrea.
6. **La velocidad de simulación no entra en el motor.** Solo decide cuánto reloj consume cada fotograma.
7. **El envase no se dibuja con su escala real**: se agranda un 50 % por legibilidad. Las estadísticas usan las dimensiones reales.

## Dónde tocar cada cosa

| Quiero… | Archivo |
|---|---|
| cambiar una fórmula | `src/simulation/engine/formulas.ts` |
| cambiar la lógica de proceso | `src/simulation/engine/SimulationEngine.ts` |
| añadir un parámetro | `src/types/simulation.ts` → `defaults.ts` → `validation.ts` → `ConfigPanel.tsx` |
| añadir un indicador | `src/types/snapshot.ts` → `getSnapshot()` → `StatsPanel.tsx` |
| añadir una gráfica | `src/components/ChartsPanel.tsx` |
| mover una máquina en la planta | `src/scene/layout.ts` |
| animar una pieza nueva del modelo | `blender/scripts/build_models.py` + `src/scene/machines/Machines.tsx` |
| añadir una vista de cámara | `src/scene/layout.ts` (`CAMERA_VIEWS`) |

## Flujo de trabajo con Blender

1. Editar `blender/scripts/build_models.py` (no se modela a mano).
2. Ejecutar `pnpm blender:models`.
3. Ejecutar `pnpm models:inspect` y comprobar que las piezas animables siguen existiendo y que las dimensiones son coherentes (metros).
4. Ejecutar `pnpm blender:preview` y revisar `docs/preview-isometrica.png`: es la única comprobación visual disponible cuando no hay navegador.
5. Si se renombra una pieza (`MoldLeft`, `BlowPin`, `Parison`, `RejectPusher`), actualizar `REQUIRED_NODES` en `tools/inspect-models.mjs` **y** el `getObjectByName` correspondiente.

Convención de ejes: los modelos se authorizan con **Y como altura**; el exportador endereza y hornea la rotación para que el glTF use Y-arriba. Los cilindros y conos necesitan `vertical=True` porque Blender los crea con el eje en Z.

## Pruebas

- Toda funcionalidad del motor debe venir con una prueba.
- La prueba determinista de referencia (`tests/reference.test.ts`) **no se modifica** sin justificar el cambio del modelo: 24 s, 40 s, 56 s y 3 envases en 60 s.
- Antes de afirmar que algo funciona, ejecutar `pnpm verify`.
- No inventar resultados de pruebas ni cifras de producción.

## Estilo

- TypeScript estricto, con `noUncheckedIndexedAccess` y `verbatimModuleSyntax`.
- Sin dependencias nuevas salvo justificación clara.
- Comentarios y textos de interfaz en español.
- Números de la interfaz formateados con `src/utils/format.ts` (locale es-BO).

## Restricciones del entorno

- No modificar archivos fuera de la carpeta del proyecto.
- Los archivos descargados (`tools/downloads`, `tools/blender`, `.pnpm-store`) están ignorados por Git.
- En Windows con sandbox, `npm` puede fallar por su caché fuera del proyecto: usar `pnpm`.
- Vitest debe ejecutarse con `pool: 'threads'` (ya configurado); el pool de procesos falla con `EPERM` en entornos confinados.

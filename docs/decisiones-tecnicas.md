# Decisiones técnicas

Registro de las decisiones que condicionan el comportamiento del simulador. Cada una indica el problema, la decisión y sus consecuencias.

---

## D1 · El motor es TypeScript puro, sin React ni Three.js

**Problema.** Si la lógica vive dentro de componentes, no se puede probar sin navegador y el renderizado acaba influyendo en los resultados.

**Decisión.** `src/simulation/**` no importa React ni Three.js. El motor se instancia y se ejecuta igual en Node que en el navegador.

**Consecuencias.**

- Las 57 pruebas corren en Node en menos de un segundo.
- Es posible simular una jornada de 8 h en ~50 ms.
- La interfaz solo puede consumir el motor a través de su API pública.

---

## D2 · Extrusión y moldeado como una unidad productiva única

**Problema.** Modelar dos estaciones independientes con cola intermedia permitiría que la extrusora produjera parisones calientes en serie, algo que no ocurre en una soplado-extrusión real: el molde es el recurso compartido.

**Decisión.** Una sola unidad de capacidad 1 con ciclo `extrusión + moldeado`. El parisón no se almacena ni se transporta.

**Consecuencias.**

- La capacidad teórica es `3600 / (extrusión + moldeado)`.
- Coincide con la prueba determinista de referencia (24/40/56 s).
- El estado visual de la unidad progresa dentro de la misma estación: `extrusion → moldeado → enfriamiento`.

---

## D3 · Acumuladores de tiempo actualizados solo en eventos

**Problema.** Si la utilización se acumulara por fotograma, los FPS y el tamaño del paso alterarían las cifras.

**Decisión.** Los tiempos por estado se acumulan exclusivamente cuando una máquina cambia de estado, dentro del manejador de eventos. El intervalo abierto se suma solo al consultar, sin mutar el acumulador.

**Consecuencias.**

- El resultado es idéntico avanzando 600 s de golpe o 600 veces 1 s (probado).
- La velocidad de simulación no puede alterar nada: el motor ni siquiera la conoce.

---

## D4 · Dos ritmos de publicación hacia React

**Problema.** Un snapshot completo a 60 FPS implicaría recalcular series y re-renderizar Chart.js decenas de veces por segundo.

**Decisión.**

- 10 Hz para indicadores numéricos.
- 1 Hz para las gráficas.
- La escena 3D no usa snapshots: lee el motor en `useFrame`.

**Consecuencias.** La interfaz se mantiene fluida y las gráficas no dominan el coste de CPU.

---

## D5 · La animación 3D lee el motor, no el estado de React

**Problema.** Animar piezas (molde, aguja, parisón) con estado de React provocaría un re-render por fotograma.

**Decisión.** `useFrame` consulta `engine.getMachineStatus()`, `engine.getCurrentUnitFor()` y `engine.getRenderUnits()`, que son accesores baratos que no construyen snapshots.

**Consecuencias.**

- Las piezas se mueven con el reloj virtual, no con el reloj de pared.
- Al pausar, la animación se congela exactamente como el motor.

---

## D6 · Modelos generados con bpy y piezas animables por nombre

**Problema.** Un único GLB por máquina impide animar el molde, la aguja o el parisón.

**Decisión.** El script de Blender exporta las piezas móviles como nodos separados con nombres estables (`MoldLeft`, `MoldRight`, `BlowPin`, `Parison`, `RejectPusher`). La escena los localiza con `getObjectByName`.

**Consecuencias.**

- El script es reproducible y no requiere modelado manual.
- `tools/inspect-models.mjs` verifica que esos nombres sigan existiendo.

---

## D7 · Convención de ejes y corrección en el exportador

**Problema.** Los modelos se authorizan con Y como altura, pero Blender es Z-arriba; la primera exportación dejó las máquinas tumbadas.

**Decisión.** Antes de exportar se aplica una rotación de 90° sobre X a cada objeto, se hornea (`transform_apply`) y se exporta con `export_yup=True`. El resultado son nodos con traslación pura y altura en Y.

**Consecuencias.** La escena puede animar con `position.y` sin conversiones. Verificado midiendo cajas envolventes (silo 5,67 m de alto, envase 0,25 m).

---

## D8 · Dos flujos aleatorios derivados de la semilla

**Problema.** Con un solo flujo, cambiar la frecuencia de fallas altera las decisiones de calidad y los escenarios dejan de ser comparables.

**Decisión.** `Rng.derive(semilla, 1)` para calidad y `Rng.derive(semilla, 2)` para fallas.

**Consecuencias.** La comparación A/B/C aísla el efecto de los parámetros del proceso.

---

## D9 · Fallas que destruyen la unidad en curso

**Problema.** Reanudar una unidad tras una reparación exige recordar el tiempo restante de varias etapas y complica la contabilidad.

**Decisión.** Una falla descarta la unidad en proceso y la contabiliza como **desperdicio**, no como rechazo de calidad.

**Consecuencias.**

- La conservación de materia prima sigue cuadrando.
- El escenario C muestra un desperdicio apreciable, que es justamente el fenómeno que se quiere estudiar.

---

## D10 · Validación en dos niveles

**Problema.** Una entrada inválida (tiempo 0) provocaría un bucle infinito de eventos en el mismo instante.

**Decisión.**

1. `validateParams` devuelve errores que la interfaz muestra y bloquea la aplicación.
2. `normalizeParams` sanea cualquier valor antes de construir el motor.

**Consecuencias.** Ni la interfaz ni una URL manipulada ni un escenario corrupto pueden colgar la simulación.

---

## D11 · Árbol de `node_modules` plano (hoisted)

**Problema.** El modo por defecto de pnpm crea enlaces simbólicos; en el entorno de desarrollo utilizado, la resolución de módulos fallaba (`Cannot find package 'std-env'`).

**Decisión.** `nodeLinker: hoisted` en `pnpm-workspace.yaml`.

**Consecuencias.** Instalación algo más lenta, resolución fiable en Windows y en sistemas de archivos virtualizados.

---

## D12 · Pool de hilos en Vitest

**Problema.** El pool `forks` lanza procesos hijos con pipes; en entornos confinados falla con `EPERM`.

**Decisión.** `pool: 'threads'` y `fileParallelism: false`.

**Consecuencias.** Las pruebas corren igual en local y en entornos restringidos, con un coste de arranque ligeramente mayor.

---

## D13 · Envases dibujados con `InstancedMesh`

**Problema.** Cada envase podría ser un modelo GLB clonado; con una docena en pantalla el coste de dibujado se dispara.

**Decisión.** Una geometría de revolución (`LatheGeometry`) y un `InstancedMesh`, con matrices recalculadas por fotograma a partir del estado de cada unidad.

**Consecuencias.** Una sola llamada de dibujado para todos los envases y libertad total de movimiento.

---

## D14 · Exportación con separador `;` y coma decimal

**Problema.** El CSV debe abrirse correctamente en Excel con configuración regional española.

**Decisión.** Separador `;`, decimales con coma y campos entrecomillados cuando contienen el separador.

**Consecuencias.** El archivo se abre en columnas sin asistentes de importación. El JSON se mantiene neutro para uso programático.

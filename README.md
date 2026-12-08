# PlasticSim 3D
Co-authored-by: Edson Aruquipa <aruquipaed@gmail.com>
**Simulador industrial 3D de una fábrica de envases plásticos por extrusión-soplado.**

Gemelo digital interactivo que combina una nave industrial tridimensional con un motor de simulación por eventos discretos: cada botella, máquina, operario y camión que ves en pantalla está gobernado por el mismo motor matemático que alimenta las estadísticas.

[![React](https://img.shields.io/badge/React-19.3-61DAFB?logo=react&logoColor=white)](https://react.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Vite](https://img.shields.io/badge/Vite-8.4-646CFF?logo=vite&logoColor=white)](https://vite.dev)
[![Three.js](https://img.shields.io/badge/Three.js-0.187-000000?logo=three.js&logoColor=white)](https://threejs.org)
[![Blender](https://img.shields.io/badge/Blender-4.5%20LTS-E87D0D?logo=blender&logoColor=white)](https://www.blender.org)
[![Vitest](https://img.shields.io/badge/Tests-93%20passing-2ea44f?logo=vitest&logoColor=white)](./tests)
[![CI](https://github.com/EdsonAP1/pet/actions/workflows/ci.yml/badge.svg)](https://github.com/EdsonAP1/pet/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](./LICENSE)

![Vista general de la planta](docs/preview-nave.png)

---

## Índice

- [Qué es](#qué-es)
- [Características](#características)
- [Stack tecnológico](#stack-tecnológico)
- [Inicio rápido](#inicio-rápido)
- [Scripts](#scripts)
- [Cómo funciona el motor](#cómo-funciona-el-motor)
- [Los cinco procesos](#los-cinco-procesos)
- [Modelos 3D con Blender](#modelos-3d-con-blender)
- [Pruebas](#pruebas)
- [Estructura del proyecto](#estructura-del-proyecto)
- [Solución de problemas](#solución-de-problemas)
- [Documentación](#documentación)
- [Supuestos y alcance](#supuestos-y-alcance)
- [Licencia](#licencia)

---

## Qué es

PlasticSim 3D reproduce una línea completa de fabricación de envases de HDPE: la materia prima entra como granulado, se funde y extruye, se sopla dentro de un molde, se inspecciona, se empaqueta en cajas, se paletiza y sale en camión.

No es una animación: es un **simulador de eventos discretos**. La escena 3D no calcula nada; lee el estado del motor en cada fotograma. Si pausas la simulación, la fábrica se detiene de verdad.

| | |
|---|---|
| **93** pruebas automatizadas | **17** modelos 3D generados por código |
| **5** procesos encadenados | **3** operarios con estados lógicos |
| Motor determinista con semilla | Exportación a CSV y JSON |

---

## Características

### Simulación

- **Motor de eventos discretos** en TypeScript puro, sin dependencias de React ni de Three.js.
- **Reloj virtual** con velocidades ×1, ×5, ×10, ×50 y ×100 que no alteran los resultados.
- **Colas FIFO con capacidad**, bloqueo aguas arriba y parada real por falta de materia prima.
- **Fallas de maquinaria** con distribución exponencial y tiempo de reparación.
- **Aleatoriedad reproducible** (mulberry32) con flujos separados para calidad y fallas.
- **Trazabilidad individual**: cada botella conserva caja, palé y camión.

### Fábrica 3D

- Nave de 56 × 32 m con pórticos, cerchas, ventanas industriales, luminarias de alta bahía y suelo de hormigón texturizado.
- **Cinta continua** que enlaza todas las estaciones; las botellas recorren la línea completa.
- **Extrusora con barril semitransparente**, tornillo helicoidal giratorio y parisón de plástico fundido emisivo.
- **Sopladora** con moldes móviles, pistones y soplado animado.
- **Estación de inspección** con cámara, barra de escaneo, sensores y panel de resultados.
- **Empaquetadora** con ventosas de vacío, sellador, revistero de cajas y palé que se llena.
- **Montacargas** que retira palés y **camión** que entra, se carga y sale del muelle.
- **Tres operarios articulados** que caminan, transportan sacos, calibran e inspeccionan.

### Interfaz

- Dashboard con indicadores, gráficas, registro de eventos y comparación de escenarios.
- **Seguir producto**: la cámara acompaña a una botella por toda la línea con línea de tiempo.
- **Modo exposición** de cinco capítulos a pantalla completa.
- Exportación de resultados a **CSV** y **JSON**.

---

## Stack tecnológico

| Capa | Tecnología | Versión |
|---|---|---|
| Interfaz | React | 19.3.1 |
| Lenguaje | TypeScript (strict) | 5.9.3 |
| Empaquetado | Vite | 8.4.1 |
| 3D | Three.js | 0.187.0 |
| 3D declarativo | @react-three/fiber | 9.8.2 |
| Utilidades 3D | @react-three/drei | 10.7.9 |
| Gráficas | Chart.js + react-chartjs-2 | 4.6.3 / 6.0.0 |
| Pruebas | Vitest | 5.1.2 |
| Modelado | Blender + `bpy` | 4.5.17 LTS |

Las versiones están fijadas (sin `^`) para que la instalación sea reproducible.

---

## Inicio rápido

### Requisitos

- **Node.js** ≥ 20.19 (probado con 24 y 26)
- **pnpm** 11 (recomendado)
- **Blender 4.5 LTS** — solo si quieres regenerar los modelos `.glb`

### Instalación

```bash
git clone https://github.com/EdsonAP1/pet.git
cd pet
pnpm install
pnpm dev
```

Abre **http://localhost:5173**. La simulación arranca sola a los pocos segundos.

### Producción

```bash
pnpm build      # compila
pnpm preview    # sirve el resultado
```

> Los modelos `.glb` ya están incluidos en `public/models`, así que **no necesitas Blender para ejecutar** el proyecto.

---

## Scripts

| Comando | Qué hace |
|---|---|
| `pnpm dev` | Servidor de desarrollo |
| `pnpm build` | Verifica tipos y compila para producción |
| `pnpm preview` | Sirve la compilación |
| `pnpm typecheck` | Solo comprobación de tipos |
| `pnpm test` | 93 pruebas |
| `pnpm verify` | Tipos + pruebas + compilación |
| `pnpm models:inspect` | Valida los 17 `.glb` (nombres y dimensiones) |
| `pnpm blender:models` | Regenera los modelos con Blender |
| `pnpm blender:preview` | Renderiza las imágenes de `docs/` |
| `pnpm blender:install` | Descarga una copia portable de Blender |

---

## Cómo funciona el motor

El motor (`src/simulation/`) no conoce React ni Three.js. Mantiene una **cola de eventos ordenada por tiempo** y avanza el reloj saltando de evento en evento:

```ts
advanceTo(3600)   // procesa todos los eventos hasta la hora 1
advanceBy(1)      // equivale a un paso de un segundo
stepEvent()       // procesa exactamente un evento
```

**Tres garantías de diseño:**

1. **Determinismo.** Misma configuración y semilla producen exactamente el mismo resultado.
2. **Independencia del render.** Los acumuladores solo cambian al procesar eventos, nunca en el bucle de dibujado: da igual avanzar 600 s de golpe que en 600 pasos.
3. **Una sola fuente de verdad.** El dashboard y la escena leen del motor; ninguno calcula por su cuenta.

### Fórmulas principales

| Magnitud | Fórmula |
|---|---|
| Ciclo de la unidad | `extrusión + moldeado` |
| Capacidad de una estación | `3600 / tiempo de ciclo` |
| Capacidad de la línea | `min(unidad, inspección)` |
| Calidad | `aprobados / (aprobados + rechazados) × 100` |
| Utilización | `tiempo productivo / tiempo simulado × 100` |
| Proyección diaria | `tasa por hora × horas de jornada` |

**Conservación de materia prima**, verificada en cada instantánea:

```
inicial = restante + producto + rechazo + desperdicio + rebaba + en proceso
```

### Prueba de referencia

Con extrusión 6 s, moldeado 10 s e inspección 8 s, el primer envase termina en el **segundo 24**, el segundo en el **40** y el tercero en el **56**. En 60 segundos finalizan **exactamente tres**. Es la prueba que fija el modelo (`tests/reference.test.ts`).

---

## Los cinco procesos

| # | Proceso | Qué se puede ver |
|---|---|---|
| 1 | Alimentación y extrusión | El operario repone la tolva; el tornillo gira, el plástico se funde y sale el parisón |
| 2 | Moldeado por soplado | El molde se cierra, se inyecta aire, la botella se forma y se enfría |
| 3 | Control de calidad | Escáner, sensores y expulsión de rechazos a la caja naranja |
| 4 | Empaquetado automático | Ventosas, cajas de 12 botellas, sellado y paletizado |
| 5 | Almacenamiento y despacho | Montacargas a las estanterías y camión que sale cargado |

Los tres operarios tienen estados propios (`disponible`, `caminando`, `transportando`, `abasteciendo`, `calibrando`, `inspeccionando`) y su trabajo **condiciona la producción**: si la tolva se vacía y no quedan sacos, la línea se detiene.

---

## Modelos 3D con Blender

Los 17 modelos se generan **programáticamente** con `bpy`; no se modela a mano:

```bash
pnpm blender:models    # genera .blend + .glb
pnpm models:inspect    # verifica estructura, piezas animables y escala
```

| Modelo | Contenido |
|---|---|
| `silo`, `extruder` | Depósito, tolva, barril transparente, tornillo (`Screw`), parisón |
| `blower` | Moldes móviles (`MoldLeft`, `MoldRight`), aguja de soplado |
| `conveyor`, `inspector` | Cintas; cámara, escáner (`InspectorScan`) y expulsor |
| `packer`, `carton`, `pallet` | Empaquetadora (`PackHead`, `SealBar`), cajas y palés |
| `forklift`, `truck` | Montacargas y camión de reparto |
| `worker` | Operario articulado de 18 nodos con casco, chaleco y botas |
| `rack`, `sack`, `panel`, `guardrail`, `lamp` | Ambientación industrial |

---

## Pruebas

```bash
pnpm test
```

**93 pruebas en 14 archivos**, entre ellas:

- ✅ ningún producto termina sin pasar por los tres procesos
- ✅ no existen productos duplicados
- ✅ las colas respetan su capacidad
- ✅ aprobados + rechazados = producción terminada
- ✅ los rechazados nunca llegan al empaquetado
- ✅ cada caja y cada palé tienen el tamaño exacto
- ✅ no se despacha producto inexistente
- ✅ la trazabilidad sobrevive hasta el camión
- ✅ la pausa detiene el reloj virtual
- ✅ la velocidad y el tamaño de paso no alteran los resultados
- ✅ la materia prima se conserva

Además se comprueba la carga real de los 17 `.glb`, la fusión de geometría y el montaje de la escena.

```bash
pnpm verify   # tipos + pruebas + compilación
```

---

## Estructura del proyecto

```
pet/
├── blender/
│   ├── scripts/            # generadores bpy y render de verificación
│   └── models/             # archivos .blend originales
├── docs/                   # guía de exposición, decisiones y capturas
├── public/models/          # 17 modelos .glb
├── src/
│   ├── components/         # paneles, gráficas, modales, HUD
│   ├── dashboard/          # configuración de Chart.js
│   ├── hooks/              # puente motor ↔ React
│   ├── scene/              # nave, máquinas, operarios, logística
│   ├── simulation/         # motor por eventos discretos (sin React)
│   ├── styles/
│   ├── types/
│   └── utils/
├── tests/                  # 93 pruebas
├── tools/                  # scripts de Blender y de verificación
├── AGENTS.md               # convenciones para contribuir
└── vite.config.ts
```

---

## Solución de problemas

**La página queda en blanco.** Casi siempre es la caché del optimizador de Vite. Fuerza la recarga con `Ctrl + Shift + R` y, si persiste:

```bash
rm -rf node_modules/.vite   # Windows: Remove-Item -Recurse -Force node_modules/.vite
pnpm dev
```

**El vigilante de archivos falla con `EBUSY` (Windows).** El proyecto lo desactiva en `vite.config.ts` (`server.watch: null`) porque el antivirus bloquea los temporales y corrompe la caché. La recarga es manual.

**Conflicto de mayúsculas en Git.** Si trabajas en Windows, configura `git config core.protectNTFS false` solo si es necesario; lo recomendable es mantener nombres de archivo coherentes.

---

## Documentación

- [`docs/guia-exposicion.md`](docs/guia-exposicion.md) — guion de 8–10 minutos para presentar el proyecto.
- [`docs/decisiones-tecnicas.md`](docs/decisiones-tecnicas.md) — decisiones de diseño y sus consecuencias.
- [`AGENTS.md`](AGENTS.md) — invariantes del repositorio y convenciones de código.

---

## Supuestos y alcance

> **Aviso académico.** Los parámetros (tiempos, masas, capacidades) son valores hipotéticos de referencia para una demostración universitaria. **No proceden de mediciones de una fábrica real** y no deben interpretarse como datos industriales.

Simplificaciones conocidas:

- La unidad de extrusión-soplado tiene capacidad 1 y su ciclo es la suma de ambos tiempos.
- El transporte por cinta se modela como retardo más cola, sin colisiones.
- El almacén tiene capacidad finita, pero no se modelan pedidos individuales.
- Las fallas usan tasa constante (sin desgaste progresivo).

---

## Licencia

Distribuido bajo licencia **MIT**. Puedes usarlo, modificarlo y compartirlo citando la autoría. Consulta el archivo [`LICENSE`](LICENSE) para el texto completo.

## Autor

**Edson Aruquipa Pari** — proyecto académico de simulación industrial.

Si te resulta útil, deja una ⭐ en el repositorio.

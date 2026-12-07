# Guía de exposición — PlasticSim 3D

Guion pensado para una presentación de **8 a 10 minutos**. El objetivo no es enseñar la fábrica durante mucho tiempo, sino demostrar que **detrás de la imagen hay un modelo matemático**.

---

## Antes de empezar (5 minutos antes)

1. Ejecutar `pnpm dev` y abrir `http://localhost:5173`.
2. Comprobar que los nueve modelos cargan (si aparece una planta vacía, revisar `public/models`).
3. Pulsar **Iniciar** unos segundos para confirmar que el reloj avanzó y luego **Reiniciar**.
4. Poner la velocidad en **×10** y la vista **Isométrica**.
5. Tener a mano el panel **Escenarios** ya ejecutado una vez (tarda menos de un segundo).

---

## Guion sugerido

### 0:00–0:45 · Problema y objetivo

> «Queremos simular, no solo animar. El reto es que cada número del dashboard provenga de un evento real de la planta: ni una estadística es aleatoria ni está escrita a mano.»

Señalar la barra superior: nombre del proyecto, estado de la simulación y reloj virtual.

### 0:45–1:45 · Recorrido de la línea (vista isométrica)

Pulsar **Iniciar** (velocidad ×10) y seguir el material con el puntero:

1. **Silo y tolva**: entra el HDPE.
2. **Extrusora**: el parisón crece bajo el cabezal.
3. **Sopladora**: el molde se cierra, se anima el soplado, el envase se enfría y se expulsa.
4. **Cinta**: el envase avanza físicamente.
5. **Inspección**: los aprobados pasan al almacén y los rechazados caen en la caja naranja.

> «Cada máquina tiene una baliza: verde funcionando, amarillo esperando o bloqueada, rojo avería, gris detenida.»

### 1:45–3:00 · Los tres procesos, uno por uno (Modo exposición)

Pulsar **Modo exposición** en el HUD y avanzar con **Siguiente**:

- **Proceso 1**: alimentación, fundición y formación del parisón.
- **Proceso 2**: molde cerrado, aire comprimido, enfriamiento, expulsión.
- **Proceso 3**: rebaba, sensores, clasificación y almacén.

Frase clave en el proceso 2:

> «Extrusión y soplado comparten molde, por eso son una sola unidad productiva. Su ciclo es la suma de los tiempos: 6 + 10 = 16 segundos. Eso limita la línea a 3600/16 = 225 envases por hora.»

### 3:00–4:15 · El motor: una sola fuente de verdad

- Pausar la simulación y señalar que el reloj **se detiene de verdad** (no es una animación que sigue girando).
- Pulsar **Avanzar un evento**: el reloj salta exactamente al siguiente evento de la cola.
- Abrir el registro de eventos: cada línea es un evento del motor con su instante virtual.

> «La escena 3D no calcula nada: lee el estado del motor. Si se apaga el renderizado, los resultados no cambian.»

### 4:15–5:30 · Parámetros y validación

Abrir **Parámetros**:

1. Mostrar que intentar poner un tiempo de proceso en 0 provoca un error de validación («evita divisiones entre cero»).
2. Cambiar el **tiempo de moldeado** a 14 s, aplicar y observar cómo baja la capacidad de la línea y el cuello de botella sigue siendo la unidad de extrusión-soplado.
3. Mencionar el aviso académico: son valores de referencia, no mediciones reales.

### 5:30–7:00 · Fallas y cuello de botella

1. Abrir **Parámetros** y poner «Tiempo medio entre fallas» en 600 s y reparación 120 s.
2. Aplicar, ejecutar **Simular jornada completa**.
3. Contar la historia con tres cifras:
   - producción aprobada frente al escenario sin fallas;
   - tiempo de espera medio (sube mucho);
   - **desperdicio**: cada avería destruye la unidad en curso.

> «El cuello de botella no se elige a mano: se calcula comparando capacidades teóricas y se contrasta con la utilización real.»

### 7:00–8:30 · Comparación de escenarios

Abrir **Escenarios** y pulsar **Ejecutar comparación**:

| | Aprobados | Calidad | u/h |
|---|---|---|---|
| A · Normal | 1 773 | 98,55 % | 224,88 |
| B · Optimizada | 2 366 | 98,62 % | 299,88 |
| C · Fallas | 883 | 98,00 % | 112,63 |

> «Los tres usan la misma semilla y la misma jornada: la única variable son los parámetros. B mejora un 33 %; C pierde más de la mitad de la producción.»

### 8:30–9:30 · Rigor y cierre

Mostrar la terminal:

```bash
pnpm test
```

Y explicar la prueba estrella:

> «Con extrusión de 6 s, moldeado de 10 s e inspección de 8 s, el primer envase termina en el segundo 24, el segundo en el 40 y el tercero en el 56. En 60 segundos finalizan exactamente tres. Eso no es una estimación: es lo que verifica la prueba.»

Cerrar con las tres ideas:

1. Un motor determinista y reproducible.
2. Una representación 3D que refleja el estado real.
3. Unas estadísticas que se pueden auditar evento a evento.

---

## Preguntas previsibles y respuestas cortas

**¿Las estadísticas son inventadas?**
No. Salen de contadores que solo se incrementan cuando una unidad completa la etapa. La prueba de conservación de materia prima cuadra con delta 0 g.

**¿Por qué la extrusora solo está al 37,5 %?**
Porque solo trabaja 6 de los 16 segundos del ciclo; los otros 10 los ocupa el molde. Es exactamente 6/16 = 37,5 %.

**¿Cómo sé que el cuello de botella es el correcto?**
Se compara la capacidad teórica de cada estación y se contrasta con su utilización y el tamaño de cola. Con 6+10 s frente a 8 s, la unidad combinada es la más lenta.

**¿Qué pasa si acelero a ×100?**
Cambia el reloj, no la producción: hay una prueba que compara ×1 con ×100 y exige resultados idénticos.

**¿Se puede comparar con una fábrica real?**
No directamente: los parámetros son académicos. La arquitectura sí es la de un simulador de eventos discretos real; bastaría calibrar los tiempos.

**¿Cómo se generaron los modelos?**
Con un script de Python y la API `bpy` de Blender, sin modelado manual. Se guardan los `.blend` y se exportan a `.glb`.

---

## Atajos y detalles que lucen

- Clic en una máquina: ficha con utilización, tiempos por estado, ciclos, fallas y unidad en curso.
- Vista **Superior**: se aprecia la distribución en línea de los tres procesos.
- **Detener** una máquina en mitad del ciclo: se genera desperdicio y se ve caer la producción.
- Cambiar la **capacidad intermedia** a 1 con inspección lenta: aparece el bloqueo (estado ámbar) y la línea se frena.
- **Exportar CSV/JSON** y abrirlo delante del tribunal: demuestra que los datos son auditables.

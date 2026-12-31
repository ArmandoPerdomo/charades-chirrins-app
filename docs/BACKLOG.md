# Backlog — Chirrins · Charadas

Objetivo: implementar todo lo pendiente de la lluvia de ideas, cada punto con pruebas acotadas.

**Reglas de diseño**
- Se juega en laptop + TV: todo legible de lejos y usable con teclado o clicker.
- Solo adivina la pareja que juega; el público no interviene.
- Lo que cambia el puntaje o el ritmo es **opcional** y se activa en el paso de Reglas (apagado por defecto).

**Definición de hecho (cada punto)**
1. Lógica pura en `game-rules.ts` (u otro archivo propio) con test unitario.
2. Flujo en pantalla cubierto por un e2e en `e2e/` (Playwright + reloj falso).
3. `npm test`, `npm run e2e` y `ng build` en verde. Revisión visual a 1920×1080 si cambia la UI.
4. Commit propio.

---

## Fase A — Ritmo y caos

- [x] **A1. Cuenta regresiva 3-2-1-¡YA!** — Siempre activa. Al pulsar Comenzar, overlay a pantalla completa 3 → 2 → 1 → ¡YA! (1 s cada uno) con sonido; el reloj de la ronda arranca al terminar y la palabra no se ve antes.
  - Unit: el turno no empieza hasta 3 s después; C/S no hacen nada durante la cuenta.
  - E2E: se ven 3, 2, 1; el reloj sigue en el tiempo completo hasta el ¡YA!.
- [x] **A2. Ruleta de retos** — Regla opcional. Antes de cada turno gira una ruleta con un reto ("solo con una mano", "en cámara lenta", "con acento maracucho"…) y queda visible durante la ronda. Con «Otro reto» (o `←`) se vuelve a girar sin límite antes de comenzar.
  - Unit: sorteo determinista con `random` inyectado; nunca repite el reto anterior, tampoco al volver a girar.
  - E2E: con la regla activa aparece la ruleta y el reto sale en la ronda; sin ella no aparece.
- [x] **A3. Modos de ronda progresivos** — Regla opcional (requiere 2+ vueltas). Vuelta 1: se puede hablar describiendo. Vuelta 2: solo mímica. Vuelta 3: una sola palabra. Vuelta 4+: solo sonidos. El modo se anuncia antes del turno y se ve en la ronda.
  - Unit: modo correcto para cada vuelta.
  - E2E: 2 parejas y 3 vueltas: cambia el modo en cada vuelta.
- [x] ~~**A4. Evento sorpresa**~~ *Quitado el 2026-12-24: no gustó al jugarlo.* — Regla opcional. Una vez por turno, en un momento aleatorio del tercio central, suena una alarma y aparece un evento ("¡Cambio de actor!", "¡De espaldas!", "¡Sin manos!"…) durante 5 s. No cambia el puntaje.
  - Unit: el instante cae en el tercio central; un solo evento por turno.
  - E2E: con `Math.random` fijo, el aviso aparece en el segundo esperado y desaparece.
- [x] **A5. Ronda relámpago final** — Regla opcional (requiere 2+ vueltas). En la última vuelta los turnos duran la mitad y cada acierto vale doble.
  - Unit: tiempo y puntos de la última vuelta.
  - E2E: el aviso "Relámpago" sale en la última vuelta y los aciertos suman 2.
- [x] **A6. Muerte súbita** — Regla opcional. Si hay empate en el primer lugar, los equipos empatados juegan un duelo: una palabra cada uno y gana quien la adivine más rápido. Si nadie acierta, otra ronda.
  - Unit: elige al más rápido, repite si nadie acierta.
  - E2E: un empate lleva al duelo y termina con un ganador.
- [x] ~~**A7. Castigo para el último lugar**~~ *Quitado el 2026-12-24: no gustó al jugarlo.* — Regla opcional. En los resultados gira una ruleta con un castigo divertido para el último lugar.
  - Unit: castigo para el último (o los últimos, si empatan).
  - E2E: aparece en resultados solo con la regla activa.

## Fase B — Espectáculo

- [x] **B1. Color y monograma por equipo** — Cada pareja recibe un color de una paleta legible (sin repetir hasta agotarla) y un monograma con sus iniciales. Su turno tiñe el acento de la pantalla.
  - Unit: colores únicos e iniciales correctas.
  - E2E: el color del equipo se aplica en su turno.
- [x] **B2. Marcador tipo carrera** — Antes de cada turno, una pista horizontal con el monograma de cada equipo avanzando según sus puntos.
  - Unit: posición proporcional al líder.
  - E2E: el líder va adelante.
- [x] **B3. Ruleta de categoría** — Botón "Ruleta" en la elección de categoría: gira y elige una al azar.
  - E2E: con `Math.random` fijo, la ruleta elige la categoría esperada y arranca el turno.
- [x] **B4. Resumen final y logros** — En resultados: "Palabras imposibles" (pasadas y nunca adivinadas) y logros: más aciertos en un turno, mejor racha, sin pasar ninguna.
  - Unit: cálculo de logros con un historial de turnos.
  - E2E: aparecen los logros con el equipo correcto.
- [x] **B5. Música de fondo** — Opción en el sonido: base rítmica sintetizada durante la ronda que acelera en los últimos 10 s y se detiene en pausa o al terminar.
  - Unit: tempo según el tiempo restante; se apaga con silencio.
  - E2E: con la música activa se crean sonidos periódicos durante la ronda.
- [x] **B6. Narrador con voz** — En Ajustes, encendido por defecto y aparte de los efectos: la voz del navegador (`speechSynthesis`, español) anuncia el turno, "¡quedan 10 segundos!" y al ganador. También dice cómo terminó el turno, el reto, la categoría de la ruleta, la vuelta y el modo nuevos, quién toma la punta y las palabras bomba. Nunca dice la palabra en juego ni cada acierto o pase. Prefiere voz venezolana, luego latina y luego española (las naturales primero); sin conexión usa las instaladas. La música baja mientras habla y pausar o silenciar lo calla.
  - Unit: textos, elección de voz, esperas e interrupciones del narrador, y cada anuncio en la partida.
  - E2E: con un `speechSynthesis` falso se anuncian los textos esperados.

## Fase C — Comodidad

- [x] **C1. Clicker de presentación** — `→`/`PageDown` = comenzar o acertó, `←`/`PageUp` = otro reto (antes del turno) o pasar, `B`/`.` = pausa o reanudar.
  - Unit + E2E: cada tecla hace su acción en cada pantalla.
- [x] **C2. Recordar las parejas** — Las parejas de la última partida se cargan al abrir; "Vaciar lista" las borra.
  - E2E: recargar conserva las parejas.
- [x] **C3. Categorías personalizadas** — En la elección de categoría: crear una con nombre y palabras (una por línea), guardada en el navegador; se puede borrar.
  - Unit: validación (nombre, mínimo de palabras, sin duplicados).
  - E2E: crear, jugar con ella y borrarla.
- [x] **C4. Salón de la fama** — Al terminar se guarda la partida; desde el inicio se ve el historial y el ranking de campeones.
  - Unit: ranking a partir del historial.
  - E2E: tras dos partidas el ranking muestra al campeón.

## Fase D — Técnico

- [x] **D1. CI en GitHub Actions** — Corre unitarias, e2e (Chromium en Linux) y build en cada push. *Verde en GitHub: checks rápidos 41 s, e2e en Linux 1 min 40 s.*
- [x] **D2. PWA** — Manifest e íconos; service worker que deja el juego y las palabras disponibles sin internet.
  - Comprobación: build de producción con `ngsw.json` y el juego cargando sin red.
- [x] **D3. Publicar en GitHub Pages** — Workflow de despliegue con `base-href` correcto. *Publicado en https://armandoperdomo.github.io/charades-chirrins-app/ (despliegue automático tras los checks rápidos); comprobado con una partida en línea y sin conexión.*
- [x] **D4. Actualizar Angular** — De 17 a la última versión que soporte el Node instalado, paso a paso con `ng update`; todas las pruebas en verde después de cada salto. *Hecho: 17 → 18 → 19 → 20 → 21 → 22; CI en Node 24.*

## Fase E · Ajustes tras jugar

- [x] **E1. Detalles de las reglas** — Botón «Detalles» en las reglas con más que contar (retos, modos, muerte súbita, rachas, bomba, robo, relámpago, ventaja). Abre un panel con la explicación completa; en la ruleta, «Ver los retos» lista todos y dice cuándo sale cada uno. Los textos salen de las mismas constantes del juego.
  - Unit: el panel de retos lista todos los retos; abrir el panel no activa el interruptor.
  - E2E: abrir, ver todos los retos, cerrar con Esc y con «Entendido»; la regla sigue apagada.
- [x] **E2. Cómo se actúa** — Una opción con Mímica y voz (por defecto), Solo voz, Solo mímica y Cambia cada vuelta (reemplaza «Modos por vuelta»: mímica y voz → solo voz → mímica y sonidos → solo mímica). Las categorías que no encajan se deshabilitan con su motivo (capitales y famosos sin palabras; partes del cuerpo con gestos) y salen de Ligadito y de la ruleta; los retos dependen del modo (ver E3).
  - Unit: modos por vuelta, motivos de bloqueo, exclusiones de Ligadito, retos según el modo, migración de «Modos por vuelta».
  - E2E: cambia cada vuelta en 3 vueltas; deshabilitadas por defecto, en solo mímica y ninguna en solo voz.
- [x] **E3. Retos según el modo** — Cada reto sale solo donde estorba de verdad. Hablando: voz y estilos; las posturas y límites del cuerpo (rodillas, un pie, silla, una mano, cámara lenta, sin manos) solo sin hablar, porque con voz se compensan. «Con los ojos cerrados» pasa a quien adivina y solo con mímica y voz: quien actúa tiene que leer la pantalla. Se quitó «Sin mover los pies» (repetía el de la silla) y se agregaron gritado, pasito, una palabra por pista y sin usar las manos. «Bailando» se dividió en salsa, reggaetón, merengue y raspacanilla. Los acentos salen 1 de cada 3 veces.
  - Unit: lista exacta de retos por modo; frecuencia de los acentos; no repite.
  - E2E: el panel lista todos y dice cuándo salen.

## Fase F · Teléfono y TV

- [x] **F1. Teléfono** — Configuración en cualquier orientación; ronda solo en horizontal. «Continuar» pone pantalla completa y enseña en dos pasos a colocarlo en la frente y a responder; a los 2 s sale «Empezar» y ahí corre el 3-2-1. Tocar media pantalla: derecha acertó, izquierda pasar. Deslizar o inclinar: arriba acertó, abajo pasar. Inclinar viene encendido y se apaga en la ficha de turno.
  - Unit: gestos, postura de reposo y levantar el teléfono de la mesa sin responder.
  - E2E: colocar el teléfono, tocar cada mitad, girar pausa y reanuda, deslizar, inclinar, y que todo quepa en los cinco temas.
- [x] **F2. TV con su control** — Flechas y OK en todas las pantallas; la ronda cabe en 960×540.
  - Unit: a dónde salta el foco.
  - E2E: partida completa solo con flechas y OK.
- [x] **F3. Ajustes en un solo botón** — Música, efectos, narrador y tema en un panel. Los tres sonidos van aparte y vienen encendidos; `M` silencia todo.
  - Unit: valores por defecto, interruptores separados y volver del silencio.
  - E2E: sin desbordes en cada pantalla, y uso con flechas en TV.

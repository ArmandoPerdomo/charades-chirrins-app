# Guía para agentes

Chirrins · Charadas: juego de charadas por parejas para una laptop proyectada en un TV. Angular 22 con componentes
standalone, sin backend. Reglas del juego, temas y despliegue: [README.md](README.md). Decisiones y criterios de cada
función: [docs/BACKLOG.md](docs/BACKLOG.md).

Esta es la única fuente de instrucciones: `CLAUDE.md` la importa y `.gemini/settings.json` apunta aquí. Edita solo este archivo.

## Límites

- **Un push a `master` publica el sitio.** Commit, push y PR solo si el usuario los pide. No uses `--no-verify`.
- Responde y escribe en español (con tildes): interfaz, comentarios, pruebas y commits. Los identificadores del código van en inglés.
- No agregues dependencias sin preguntar.
- No toques worktrees, ramas ni procesos que no creaste tú: puede haber otro agente trabajando ahí.

## Comandos

| Para | Comando |
| --- | --- |
| Instalar | `npm ci` |
| Servir | `npm start` (el puerto lo dice `npm run -s port`) |
| Unitarias | `npm test -- --watch=false --browsers=ChromeHeadless` |
| Un spec unitario | lo anterior más `--include=src/app/game/game-rules.spec.ts` |
| E2E | `npm run e2e` |
| Un e2e | `npx playwright test e2e/ritmo.spec.ts -g "solo voz"` |
| Solo teléfono, tablet o TV | `npx playwright test --project=tv` (`movil`, `movil-chico`, `tablet`) |
| Ventana emulada | `npm run ver -- tv` (con `npm start` corriendo) |
| Abrirlo en un teléfono real | `npm run movil` (HTTPS en la red local; ocupa el puerto de `npm start`) |
| Build | `npm run build` |
| Todo, como antes de publicar | `npm run precheck` |

- Sin `--watch=false`, las unitarias no terminan nunca.
- Si no hay Chrome, define `CHROME_BIN` con la ruta de Edge (ver README). `precheck` lo hace solo en Windows.
- Las e2e usan el Edge instalado y levantan el servidor si no está corriendo.
- No hay linter. El estilo está en `.editorconfig`; sigue el del archivo que edites.

## Trabajo en paralelo

- Cada worktree tiene su puerto: 4200 el checkout principal, 4215, 4225… los demás. Se reserva solo, aunque lo haya
  creado otra herramienta. No escribas `4200` en código ni en pruebas; `PORT` lo cambia a mano.
- Crear uno listo para usar: `npm run wt:new -- <nombre>`. En uno creado de otra forma, corre `npm ci` primero.
- Ver todos: `npm run wt:list`. Quitar uno tuyo: detén su servidor y `git worktree remove <carpeta>`.
- `localStorage` va por puerto: cada worktree tiene sus propias parejas, reglas e historial.
- Las e2e reutilizan lo que ya responda en su puerto. Si fallan todas al empezar, revisa que ahí esté esta app.
- Con varias e2e a la vez la máquina se satura y fallan las que leen el reloj: usa `npm run e2e -- --workers=2`.
- `.vscode/launch.json` abre siempre el 4200: solo sirve en el checkout principal.

## Mapa

| Ruta | Qué hay |
| --- | --- |
| `src/app/game/game.component.*` | Toda la partida: pantallas, turnos, reloj y teclado |
| `src/app/game/{game-rules,acting,team,summary,history}.ts` | Lógica pura: puntaje, modos, equipos, logros, historial |
| `src/app/theme/` | Datos de los temas, servicio y piezas animadas |
| `src/app/device/` | Teléfono y TV: control remoto, deslizar, inclinar, orientación y pantalla encendida |
| `src/themes/pantallas.scss` | Ajustes por tamaño de pantalla, para todos los temas |
| `src/themes/*.scss` | Colores, letras y animaciones, bajo `:root[data-theme='…']` |
| `src/app/{words,sound,narrator}.service.ts` | Palabras, sonido y voz |
| `src/assets/words/*.json` | Listas de palabras |
| `e2e/helpers.ts` | Pasos comunes de las e2e: registrar, empezar, jugar un turno |

## Convenciones

- La lógica nueva va en funciones puras fuera de `game.component.ts`, con su spec al lado. El azar y el almacenamiento
  se reciben como parámetro (`random = Math.random`, `storage = localStorage`) para poder probarlos.
- Las reglas que cambian el puntaje o el ritmo son opcionales y vienen apagadas.
- Lo guardado usa claves `chirrins-*`. Lo que ya guardó un jugador debe seguir cargando: tolera datos viejos o rotos.
- Todo se lee de lejos (1920×1080) y se maneja con teclado, clicker, control remoto o dedo.
- La ronda cabe sin desplazar en 667×315 (teléfono horizontal) y 960×540 (TV). `e2e/dispositivos.spec.ts` lo revisa.
- Las animaciones que pasan sobre botones llevan `pointer-events: none`, o roban los clics.
- El juego funciona sin conexión: los recursos nuevos van en `src/assets`, no en una URL externa.
- En las e2e el reloj es falso: avanza con `page.clock.runFor(ms)`, nunca con esperas reales. Si lo congelas, tras
  reanudar hace falta un `runFor(10)`.

## Recetas

**Categoría de palabras**
1. `src/assets/words/<id>.json`: lista de textos sin vacíos ni duplicados (hay una prueba que lo revisa).
2. Agrega el id en `src/app/words.service.ts` y, si debe salir en la mezcla, en `ligadito.json`.
3. Si no se puede jugar con voz o con gestos, agrégala a `CATEGORY_LIMITS` en `src/app/game/acting.ts`.

**Regla opcional**
1. Campo en `GameConfig` y `DEFAULT_CONFIG` (apagada), función pura y spec en `game-rules.ts`.
2. Texto en `activeRules` y, si necesita explicación, en `RULE_INFO`.
3. Interruptor en el paso de reglas de `game.component.html` y una e2e del flujo.

**Tema**
1. `ThemeId` y `THEMES` en `src/app/theme/themes.ts`.
2. `src/themes/<id>.scss`, su `@use` en `src/styles.sass` y la muestra del selector en `src/themes/base.scss`.
3. Sus casos en `scene.component.ts` y `tally.component.ts`, y sus reacciones en `src/themes/reacciones.scss`.
4. Letra nueva: en `src/index.html` y en la lista de `theme.service.ts`.
5. Sonidos: función en `tools/sonidos.py` y `python tools/sonidos.py <id>`. No edites los mp3 a mano.
6. Agrégalo a `TEMAS` en `e2e/temas.spec.ts`, `e2e/sonidos-temas.spec.ts` y `e2e/dispositivos.spec.ts`.

## Antes de dar algo por terminado

1. Unitarias, e2e y build en verde. Si solo cambió documentación, no hace falta.
2. Si cambió la interfaz, míralo a 1920×1080 en más de un tema.
3. Actualiza README, BACKLOG o esta guía si lo que dicen dejó de ser cierto.
4. Di qué comprobaste y qué no.

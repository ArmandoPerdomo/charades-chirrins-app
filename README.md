# Chirrins · Charadas

Juego de charadas por parejas, pensado para jugarse en una laptop proyectada en un televisor.

1. **Parejas:** se registran una a una (Jugador 1 & Jugador 2), con nombre de equipo opcional y sugerencias.
2. **Reglas:** tiempo por ronda, vueltas, categoría fija o por turno, y reglas de puntaje opcionales
   (rachas, palabra bomba, robo, ventaja al último, límite o penalización de pases). Se recuerdan entre partidas.
3. **Categoría** y a jugar: `C` acertó, `S` pasar, `M` silencia todo o lo devuelve.

Con la regla de **robo**, las palabras que un equipo pasa le salen primero al siguiente equipo.
Cada tema tiene sus propios efectos de sonido; `src/app/sound.service.ts` los toca y, si no cargan, los sintetiza.

## Teléfono y TV

Cada dispositivo corre el juego completo y se controla a sí mismo.

- **Teléfono:** la configuración va en vertical u horizontal; la ronda, solo en horizontal (en vertical se pausa y pide girarlo).
  Antes de cada turno, una animación enseña a ponerlo en la frente de quien adivina y a responder.
  Se responde tocando media pantalla (derecha acertó, izquierda pasar), deslizando (arriba acertó, abajo pasar) o inclinando
  la pantalla (al techo acertó, al piso pasar).
  Inclinar se apaga en la ficha de turno y necesita HTTPS.
- **TV:** con el control remoto, las flechas mueven el foco y OK elige. En la ronda: `→` acertó, `←` pasar, OK pausa.
  Necesita un navegador con Chromium 105 o más (en Samsung, modelos de 2024 en adelante).

## Ajustes

El botón **Ajustes** reúne la música de fondo, los efectos de sonido, el narrador con voz (cada uno con su interruptor, encendidos por defecto) y el tema.

## Temas

**Ajustes** elige el tema entre imanes en la nevera (por defecto), cartel de béisbol, dominó en el patio,
arte cinético y Navidad en Caracas. Se recuerda en el navegador; cambiarlo a mitad de ronda la pausa.

- Datos de cada tema: `src/app/theme/themes.ts`. Colores, letras y animaciones: `src/themes/<tema>.scss`.
- Reacciones comunes (bomba, racha, tomar la punta, ruleta): `src/themes/reacciones.scss`.
- Sonidos: `src/assets/sounds/<tema>`. Son originales y se fabrican con `python tools/sonidos.py [tema]` (numpy, scipy y ffmpeg).
- `e2e/temas.spec.ts` revisa en cada tema sus animaciones, que las frases largas quepan y una partida completa.
  Un tema nuevo se agrega también a su lista `TEMAS`.

Las palabras viven en `src/assets/words/*.json`; la lista de categorías, en `src/app/words.service.ts`.

## Desarrollo

```bash
npm install
npm start          # http://localhost:4200 (otro puerto en cada worktree)
npm run build
```

### Varias ramas a la vez

```bash
npm run wt:new -- mi-rama   # crea ../charades-chirrins-app-wt/mi-rama desde master e instala dependencias
npm run wt:list             # puerto, rama y carpeta de cada worktree
```

Cada worktree reserva su puerto (4215, 4225…) y lo usan `npm start` y las e2e. También vale para los creados con
`git worktree add` o por un agente. Para quitar uno: detén su servidor y `git worktree remove <carpeta>`.

Guía para agentes de IA (Claude, Codex, Antigravity, Gemini, Cursor…): [AGENTS.md](AGENTS.md).

### Ver el juego en otro dispositivo

```bash
npm run ver -- movil    # ventana emulada: movil, movil-horizontal, tablet o tv (con npm start corriendo)
npm run movil           # sirve por HTTPS en la red local, para abrirlo en un teléfono de la misma wifi
```

El certificado de `npm run movil` es propio: el teléfono avisa la primera vez y hay que aceptar. Usa el mismo puerto que
`npm start`, así que corre uno a la vez.

## Pruebas

```bash
npm test -- --watch=false --browsers=ChromeHeadless   # unitarias (Karma + Jasmine)
npm run e2e                                           # partidas completas (Playwright)
```

- Las e2e usan el Microsoft Edge instalado (`channel: 'msedge'`) y levantan `ng serve` si no está corriendo.
- Si no hay Chrome, Karma puede usar Edge:
  `CHROME_BIN="/c/Program Files (x86)/Microsoft/Edge/Application/msedge.exe" npm test -- --watch=false --browsers=ChromeHeadless`
- Las reglas de puntaje están en `src/app/game/game-rules.ts` como funciones puras, con su propio spec.

## Despliegue

El juego se publica en GitHub Pages: https://armandoperdomo.github.io/charades-chirrins-app/

- **Antes de subir:** `npm run precheck` corre unitarias, build de producción y partidas e2e. El hook `pre-push` lo ejecuta solo al subir a `master` (se activa con `npm install`).
- **Al subir a `master`:** el workflow CI/CD corre los checks rápidos (unitarias + build) y despliega. Las partidas e2e corren en paralelo como red de seguridad.
- En pull requests corren los mismos checks, sin desplegar.

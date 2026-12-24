# Chirrins · Charadas

Juego de charadas por parejas, pensado para jugarse en una laptop proyectada en un televisor.

1. **Parejas:** se registran una a una (Jugador 1 & Jugador 2), con nombre de equipo opcional y sugerencias.
2. **Reglas:** tiempo por ronda, vueltas, categoría fija o por turno, y reglas de puntaje opcionales
   (rachas, palabra bomba, robo, ventaja al último, límite o penalización de pases). Se recuerdan entre partidas.
3. **Categoría** y a jugar: `C` acertó, `S` pasar, `M` activa o silencia el sonido.

Con la regla de **robo**, las palabras que un equipo pasa le salen primero al siguiente equipo.
Los efectos de sonido se sintetizan con Web Audio (`src/app/sound.service.ts`), sin archivos de audio.

Las palabras viven en `src/assets/words/*.json`; la lista de categorías, en `src/app/words.service.ts`.

## Desarrollo

```bash
npm install
npm start          # http://localhost:4200
npm run build
```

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

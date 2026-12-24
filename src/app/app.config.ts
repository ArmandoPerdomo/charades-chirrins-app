import { ApplicationConfig, isDevMode, provideZoneChangeDetection } from '@angular/core';
import { provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';

import { routes } from './app.routes';
import { provideServiceWorker } from '@angular/service-worker';

export const appConfig: ApplicationConfig = {
  providers: [
    // Desde Angular 21 lo nuevo es sin zone.js; el juego sigue con zone.js (timers y teclado ya funcionan así)
    provideZoneChangeDetection(),
    provideRouter(routes),
    provideHttpClient(),
    // Juego disponible sin internet (solo en producción)
    provideServiceWorker('ngsw-worker.js', {
      enabled: !isDevMode(),
      registrationStrategy: 'registerWhenStable:30000'
    })
  ]
};

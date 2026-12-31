import { inject, Injectable, isDevMode, NgZone } from '@angular/core';
import { Answer, TiltReader, upVector } from './controls';

const TILT_KEY = 'chirrins-tilt';
type OrientationLock = ScreenOrientation & { lock?: (to: string) => Promise<void> };
type OrientationPermission = typeof DeviceOrientationEvent & { requestPermission?: () => Promise<string> };

/** Lo propio de un teléfono o un TV: orientación, pantalla encendida y sensor de inclinación. Todo es opcional: si el navegador no lo tiene, el juego sigue. */
@Injectable({ providedIn: 'root' })
export class DeviceService {
  private zone = inject(NgZone);
  private wakeLock?: WakeLockSentinel;
  private fullscreen = false;
  private stopTilt?: () => void;

  readonly touch = matchMedia('(pointer: coarse)').matches;
  /** El sensor solo existe con HTTPS (o localhost). */
  readonly canTilt = this.touch && isSecureContext && 'DeviceOrientationEvent' in window;
  /** Misma página con HTTPS, si es lo único que falta para poder inclinar. Solo al desarrollar: publicado siempre hay HTTPS. */
  readonly secureUrl = isDevMode() && this.touch && !isSecureContext ? location.href.replace(/^http:/, 'https:') : null;
  tilt = localStorage.getItem(TILT_KEY) !== 'off';

  /** Teléfono, no tablet: cabe en la frente de quien adivina. */
  readonly phone = this.touch && Math.min(screen.width, screen.height) <= 600;

  /** Teléfono en vertical: ahí no se juega la ronda. Las tablets sí caben. */
  get phonePortrait(): boolean {
    return matchMedia('(pointer: coarse) and (orientation: portrait) and (max-width: 600px)').matches;
  }

  setTilt(on: boolean): void {
    this.tilt = on;
    localStorage.setItem(TILT_KEY, on ? 'on' : 'off');
  }

  /** Al pulsar Continuar o Comenzar (los permisos piden un toque): pantalla encendida y, en teléfonos, completa y horizontal. */
  enterRound(): void {
    navigator.wakeLock?.request('screen').then(lock => {
      this.wakeLock?.release();
      this.wakeLock = lock;
    }).catch(() => {});
    if (this.canTilt && this.tilt) {
      (DeviceOrientationEvent as OrientationPermission).requestPermission?.().catch(() => {}); // iPhone
    }
    if (this.phone && !document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().then(() => {
        this.fullscreen = true;
        return (screen.orientation as OrientationLock).lock?.('landscape');
      }).catch(() => {}); // sin bloqueo, el aviso de girar hace el trabajo
    }
  }

  /** Fin de la partida: la configuración vuelve a la orientación que quiera cada quien. */
  leaveGame(): void {
    this.watchTilt(null);
    this.wakeLock?.release();
    this.wakeLock = undefined;
    if (this.fullscreen && document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    }
    this.fullscreen = false;
  }

  /** Escucha la inclinación hasta la próxima llamada; `null` deja de escuchar. */
  watchTilt(answer: ((a: Answer) => void) | null): void {
    this.stopTilt?.();
    this.stopTilt = undefined;
    if (!answer || !this.canTilt || !this.tilt) return;
    const reader = new TiltReader();
    const listener = (e: DeviceOrientationEvent) => {
      if (e.beta === null || e.gamma === null) return;
      const found = reader.read(upVector(e.beta, e.gamma), Date.now());
      if (found) this.zone.run(() => answer(found));
    };
    // Fuera de Angular: llegan unos 60 por segundo
    this.zone.runOutsideAngular(() => addEventListener('deviceorientation', listener));
    this.stopTilt = () => removeEventListener('deviceorientation', listener);
  }
}

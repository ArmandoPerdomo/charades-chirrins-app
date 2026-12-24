import { DOCUMENT, inject, Injectable } from '@angular/core';
import { SoundService } from '../sound.service';
import { findTheme, loadTheme, saveTheme, teamColor, Theme, ThemeId } from './themes';

/** Tema visual activo. Los estilos cuelgan de `<html data-theme>` (ver src/themes). */
@Injectable({ providedIn: 'root' })
export class ThemeService {
  private document = inject(DOCUMENT);
  private sound = inject(SoundService);
  current: Theme = loadTheme();

  constructor() {
    void this.apply();
    // Deja en caché las letras de todos los temas, para cambiar de tema sin conexión
    for (const font of ['Baloo 2', 'Graduate', 'Paytone One', 'Unbounded', 'Caprasimo']) {
      this.document.fonts?.load(`800 1em '${font}'`).catch(() => {});
    }
  }

  set(id: ThemeId): void {
    this.current = findTheme(id);
    saveTheme(this.current.id);
    // Muestra de cómo suena, si al terminar de cargar sigue siendo el tema elegido
    void this.apply().then(() => {
      if (this.current.id === id) this.sound.play('reveal');
    });
  }

  teamColor(color: string): string {
    return teamColor(color, this.current);
  }

  private apply(): Promise<void> {
    this.document.documentElement.dataset['theme'] = this.current.id;
    this.document.querySelector('meta[name="theme-color"]')?.setAttribute('content', this.current.bar);
    return this.sound.useTheme(this.current.id);
  }
}

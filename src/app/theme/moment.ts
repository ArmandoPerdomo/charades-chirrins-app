/** Algo más que pasó con ese acierto o pase, para contarlo con una animación corta. */
export interface Note {
  kind: 'lead' | 'streak' | 'steal' | 'lost';
  text: string;
}

/** Último acierto o pase del turno: dispara las animaciones. `points` es lo que cambió el puntaje. */
export interface Moment {
  id: number;
  kind: 'hit' | 'pass';
  points: number;
  /** La palabra era bomba: se desactiva (acierto) o explota (pase). */
  bomb?: boolean;
  note?: Note;
}

/** Page structure: one section per pipeline stage. */
export const STAGES = [
  { n: 0, title: 'Profiling', teaser: 'Erst messen, dann putzen' },
  { n: 1, title: 'Syntaktische Bereinigung', teaser: 'Unsichtbare Zeichen' },
  { n: 2, title: 'Format & Datentyp', teaser: 'Zahlen, die wie Zahlen aussehen' },
  { n: 3, title: 'Werte-Standardisierung', teaser: 'Ein Wert, eine Schreibweise' },
  { n: 4, title: 'Attribut-Extraktion', teaser: 'Versteckte Informationen' },
  { n: 5, title: 'Beziehungen & Dubletten', teaser: 'Wer gehört zu wem' },
  { n: 6, title: 'Anreicherung', teaser: 'Leere Felder füllen' },
  { n: 7, title: 'Validierung', teaser: 'Was ein Mensch sehen muss' },
] as const;

export const anchor = (n: number) => `stufe-${n}`;

/** Page structure: one section per pipeline stage. */
export const STAGES = [
  { n: 0, icon: 'lucide:scan-search', title: 'Profiling', teaser: 'Erst messen, dann putzen' },
  { n: 1, icon: 'lucide:eraser', title: 'Syntaktische Bereinigung', teaser: 'Unsichtbare Zeichen' },
  { n: 2, icon: 'lucide:braces', title: 'Format & Datentyp', teaser: 'Zahlen, die wie Zahlen aussehen' },
  { n: 3, icon: 'lucide:list-restart', title: 'Werte-Standardisierung', teaser: 'Ein Wert, eine Schreibweise' },
  { n: 4, icon: 'lucide:tags', title: 'Attribut-Extraktion', teaser: 'Versteckte Informationen' },
  { n: 5, icon: 'lucide:git-merge', title: 'Beziehungen & Dubletten', teaser: 'Wer gehört zu wem' },
  { n: 6, icon: 'lucide:sparkles', title: 'Anreicherung', teaser: 'Leere Felder füllen' },
  { n: 7, icon: 'lucide:badge-check', title: 'Validierung', teaser: 'Was ein Mensch sehen muss' },
] as const;

export const anchor = (n: number) => `stufe-${n}`;

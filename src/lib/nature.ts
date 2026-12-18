// Nature d'une séance : une couleur et un libellé par type d'effort (endurance, seuil, fractionné, sortie longue…),
// pour reconnaître une séance d'un coup d'œil, partout dans l'appli.
import type { SessionType } from '../db/types';

export type Nature = 'endurance' | 'longue' | 'qualite' | 'intense' | 'rando' | 'velo' | 'renfo' | 'course' | 'repos';

export const NATURE: Record<Nature, { label: string; couleur: string }> = {
  endurance: { label: 'Endurance', couleur: '#6f9a7b' },
  longue: { label: 'Sortie longue', couleur: '#2f6650' },
  qualite: { label: 'Seuil · côtes', couleur: '#c48a45' },
  intense: { label: 'Fractionné', couleur: '#b8573f' },
  rando: { label: 'Rando', couleur: '#9a8460' },
  velo: { label: 'Vélo', couleur: '#5b809e' },
  renfo: { label: 'Renfo', couleur: '#8277b0' },
  course: { label: 'Jour de course', couleur: '#2b3640' },
  repos: { label: 'Repos', couleur: '#a9a8a0' },
};

interface SeanceLike {
  type: SessionType;
  title?: string;
  intensity?: string;
  distanceKm?: number;
  durationMin?: number;
}

export function natureDe(s: SeanceLike): Nature {
  switch (s.type) {
    case 'Course':
      return 'course';
    case 'Rando':
      return 'rando';
    case 'Vélo':
      return 'velo';
    case 'Renfo':
      return 'renfo';
    case 'Repos':
      return 'repos';
  }
  const t = `${s.title ?? ''} ${s.intensity ?? ''}`.toLowerCase();
  if (/vma|fraction|30\/30|\bz5\b|pyramide/.test(t)) return 'intense';
  // « EF + lignes droites » reste de l'endurance : les lignes droites sont de courtes accélérations
  if (/seuil|tempo|côte|cote|\bz[34]\b|allure|spécifique|specifique/.test(t)) return 'qualite';
  if ((s.distanceKm ?? 0) >= 18 || (s.durationMin ?? 0) >= 120 || /longue|\bsl\b/.test(t)) return 'longue';
  return 'endurance';
}

export const couleurDe = (s: SeanceLike) => NATURE[natureDe(s)].couleur;

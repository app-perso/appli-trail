// Mode guidé : transforme une séance résolue en suite d'étapes (travail, repos) à dérouler une par une.
// Fonctions pures, sans accès au DOM.
import type { ExoResolu, PhaseResolue, SeanceResolue } from './moteur';
import { valeurHaute, texteFourchette } from './moteur';

export const REPOS_SERIE_DEFAUT = 60;
export const REPOS_EXO_DEFAUT = 45;
/** Durée d'une répétition, pour estimer la durée d'un circuit (en secondes) */
const SECONDES_PAR_REP = 3;
const TRANSITION_S = 5;
const LIBRE_ESTIME_S = 120;
/** Garde-fou : un circuit réduit à une ou deux étapes ne se répète pas des dizaines de fois */
const TOURS_MAX_ESTIMES = 8;

export type Mode = 'duree' | 'reps' | 'libre';

export interface Etape {
  id: number;
  genre: 'travail' | 'repos';
  /** « Échauffement », « Circuit descente », « Retour au calme »… */
  section: string;
  exo?: ExoResolu;
  nom: string;
  /** duree : chrono ; reps : l'utilisateur valide « Fait » ; libre : chrono qui compte en avant + « Fait » */
  mode: Mode;
  /** Chrono (travail en durée ou repos), en secondes */
  duree_s?: number;
  /** Répétitions à faire, texte (« 15 », « 10 à 15 ») */
  reps?: string;
  cote?: 'droite' | 'gauche';
  serie?: number;
  series?: number;
  /** Circuit */
  tour?: number;
  tours?: number;
  toursEstimes?: boolean;
  /** Consigne de la séance pour cette étape (affichée en évidence) */
  note?: string;
  tempo?: string;
}

export interface Plan {
  etapes: Etape[];
  /** Durée estimée de toute la séance, en minutes */
  duree_min: number;
}

const coteLabel = (c?: 'droite' | 'gauche') => (c === 'droite' ? 'jambe droite' : c === 'gauche' ? 'jambe gauche' : '');
export const libelleCote = coteLabel;

/** Durée estimée d'un exercice (une série), en secondes. */
function dureeExo(e: ExoResolu): number {
  const cotes = e.params.unilateral ? 2 : 1;
  const d = valeurHaute(e.params.duree_s);
  if (d !== undefined) return d * cotes + (cotes - 1) * TRANSITION_S;
  const r = valeurHaute(e.params.reps);
  if (r !== undefined) return r * SECONDES_PAR_REP * cotes + (cotes - 1) * TRANSITION_S + TRANSITION_S;
  return LIBRE_ESTIME_S;
}

export function construireEtapes(r: SeanceResolue): Plan {
  const etapes: Etape[] = [];
  let id = 0;
  const push = (e: Omit<Etape, 'id'>) => etapes.push({ ...e, id: id++ });

  /** Les étapes d'un exercice : une série (ou deux, droite et gauche) */
  const travail = (e: ExoResolu, section: string, ctx: { serie?: number; series?: number; tour?: number; tours?: number; toursEstimes?: boolean }) => {
    const nom = e.exercice?.nom ?? e.libre?.nom ?? '';
    const d = valeurHaute(e.params.duree_s);
    const reps = valeurHaute(e.params.reps) !== undefined ? texteFourchette(e.params.reps) : undefined;
    const mode: Mode = d !== undefined ? 'duree' : reps !== undefined ? 'reps' : 'libre';
    const cotes: ('droite' | 'gauche' | undefined)[] = e.params.unilateral ? ['droite', 'gauche'] : [undefined];
    for (const cote of cotes) {
      push({ genre: 'travail', section, exo: e, nom, mode, duree_s: d, reps, cote, note: e.params.note, tempo: e.params.tempo, ...ctx });
    }
  };
  const repos = (s: number | undefined, section: string, ctx: Partial<Etape> = {}) => {
    if (s && s > 0) push({ genre: 'repos', section, nom: 'Repos', mode: 'duree', duree_s: s, ...ctx });
  };
  const phase = (titre: string, p?: PhaseResolue) => {
    if (!p) return;
    p.etapes.forEach((e, i) => {
      const n = e.params.series ?? 1;
      for (let s = 1; s <= n; s++) {
        travail(e, titre, n > 1 ? { serie: s, series: n } : {});
        if (s < n) repos(e.params.repos_s ?? REPOS_SERIE_DEFAUT, titre);
      }
      void i;
    });
  };

  phase('Échauffement', r.echauffement);

  for (const b of r.blocs) {
    if (b.type === 'series') {
      b.exercices.forEach((e, i) => {
        const n = e.params.series ?? 1;
        for (let s = 1; s <= n; s++) {
          travail(e, b.titre, n > 1 ? { serie: s, series: n } : {});
          if (s < n) repos(e.params.repos_s ?? REPOS_SERIE_DEFAUT, b.titre);
        }
        if (i < b.exercices.length - 1) repos(b.repos_entre_exos_s ?? REPOS_EXO_DEFAUT, b.titre);
      });
    } else {
      const entreExos = b.repos_entre_exos_s ?? 0;
      const reposTour = b.repos_tour_s ?? 0;
      let tours = b.tours ?? 1;
      let estime = false;
      if (b.tours === undefined && b.duree_min) {
        const tour = b.exercices.reduce((t, e) => t + dureeExo(e), 0) + entreExos * (b.exercices.length - 1) + reposTour;
        tours = Math.min(TOURS_MAX_ESTIMES, Math.max(1, Math.round((b.duree_min * 60) / tour)));
        estime = true;
      }
      for (let t = 1; t <= tours; t++) {
        b.exercices.forEach((e, i) => {
          travail(e, b.titre, { tour: t, tours, toursEstimes: estime });
          if (i < b.exercices.length - 1) repos(entreExos, b.titre, { tour: t, tours, toursEstimes: estime });
        });
        if (t < tours) repos(reposTour, b.titre, { tour: t, tours, toursEstimes: estime });
      }
    }
  }

  phase('Retour au calme', r.retour_calme);

  // Durée estimée : chrono des étapes chronométrées + estimation des autres
  const total = etapes.reduce((t, e) => {
    if (e.duree_s) return t + e.duree_s;
    if (e.reps) return t + (valeurHaute(e.reps) ?? 10) * SECONDES_PAR_REP + TRANSITION_S;
    return t + LIBRE_ESTIME_S;
  }, 0);
  return { etapes, duree_min: Math.max(1, Math.round(total / 60)) };
}

/** Le texte « ce qu'il faut faire » d'une étape de travail : « 15 répétitions », « 45 s », « à ton rythme ». */
export function consigneTravail(e: Etape): string {
  if (e.mode === 'duree') return `${e.duree_s} s`;
  if (e.mode === 'reps') return `${e.reps} répétition${e.reps && e.reps !== '1' ? 's' : ''}`;
  return 'À ton rythme';
}

/** Étape suivante qui est du travail (pour l'aperçu), à partir d'un index. */
export function prochainTravail(etapes: Etape[], idx: number): Etape | undefined {
  for (let i = idx + 1; i < etapes.length; i++) if (etapes[i].genre === 'travail') return etapes[i];
  return undefined;
}

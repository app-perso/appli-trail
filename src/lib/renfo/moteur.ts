// Moteur du module Renfo : choisit la version d'une séance selon le lieu et le niveau, et remplace les exercices
// qui ne se font pas dans ce lieu par des équivalents. Fonctions pures (aucun accès à la base ni au DOM).
import type { Bloc, Exercice, ItemExercice, Niveau, OptionNiveau, ParamsExercice, Phase, Seance, VersionSeance } from './types';

/** Un exercice de la séance, une fois résolu pour un lieu et un niveau. */
export interface ExoResolu {
  ref: string;
  /** Exercice de la bibliothèque réellement utilisé (peut être un remplaçant) */
  exercice?: Exercice;
  /** Étape sans exercice de la bibliothèque */
  libre?: { nom: string; description?: string };
  /** Paramètres finaux : séance + niveau + variante choisie */
  params: ParamsExercice;
  /** Exercice d'origine remplacé, et pourquoi */
  substitue?: { de: Exercice; raison: 'equivalence' | 'mouvement'; note?: string };
  /** Précision propre au lieu (ex. « pied arrière sur une chaise ») */
  noteLieu?: string;
}

export interface OmisResolu {
  ref: string;
  nom: string;
  raison: string;
}

export interface PhaseResolue {
  duree_min?: number;
  consigne?: string;
  etapes: ExoResolu[];
}

export type BlocResolu =
  | { type: 'series'; id: string; titre: string; consigne?: string; repos_entre_exos_s?: number; exercices: ExoResolu[] }
  | { type: 'circuit'; id: string; titre: string; consigne?: string; tours?: number; duree_min?: number; repos_entre_exos_s?: number; repos_tour_s?: number; exercices: ExoResolu[] };

export interface SeanceResolue {
  seance: Seance;
  lieu: string;
  niveau: number;
  niveauInfo?: Niveau;
  option?: OptionNiveau;
  /** Lieu dont la version a servi de base */
  versionDe: string;
  /** Pas de version pour ce lieu : exercices remplacés automatiquement */
  adaptee: boolean;
  echauffement?: PhaseResolue;
  blocs: BlocResolu[];
  retour_calme?: PhaseResolue;
  /** Étapes retirées faute d'équivalent dans ce lieu */
  omis: OmisResolu[];
  /** Exercices remplacés (pour l'affichage « adapté pour ce lieu ») */
  remplaces: { de: Exercice; par: Exercice; raison: 'equivalence' | 'mouvement'; note?: string }[];
}

const ORDRE_ALERTE = { undefined: 0, vigilance: 1, forte: 2 } as const;
const gravite = (e: Exercice) => ORDRE_ALERTE[String(e.alerte_genou?.niveau) as keyof typeof ORDRE_ALERTE] ?? 0;

export type Remplacement =
  | { ok: true; exercice: Exercice; substitue?: { de: Exercice; raison: 'equivalence' | 'mouvement'; note?: string } }
  | { ok: false; raison: string };

/** L'exercice dans ce lieu : lui-même, son équivalent déclaré, un exercice du même mouvement, ou rien. */
export function exerciceDansLieu(exercices: Exercice[], id: string, lieu: string): Remplacement {
  const ex = exercices.find((e) => e.id === id);
  if (!ex) return { ok: false, raison: `exercice « ${id} » introuvable` };
  if (ex.lieux[lieu]) return { ok: true, exercice: ex };
  const eq = ex.equivalences?.[lieu];
  const cible = eq && exercices.find((e) => e.id === eq.exercice && e.lieux[lieu]);
  if (cible) return { ok: true, exercice: cible, substitue: { de: ex, raison: 'equivalence', note: eq.note } };
  if (ex.mouvement) {
    // Même mouvement faisable ici ; on préfère le moins chargeant pour la rotule
    const candidats = exercices.filter((e) => e.id !== ex.id && e.mouvement === ex.mouvement && e.lieux[lieu]).sort((a, b) => gravite(a) - gravite(b) || a.id.localeCompare(b.id));
    if (candidats[0]) return { ok: true, exercice: candidats[0], substitue: { de: ex, raison: 'mouvement' } };
  }
  return { ok: false, raison: ex.sans_equivalent ? 'propre à un autre lieu' : 'pas d\'équivalent avec le matériel de ce lieu' };
}

/** Niveau utilisable (1 si la séance n'a pas de niveaux) */
export const niveauxDe = (s: Seance): Niveau[] => s.niveaux ?? [];
export const bornerNiveau = (s: Seance, n: number): number => {
  const max = niveauxDe(s).length;
  return max ? Math.min(Math.max(1, Math.round(n || 1)), max) : 1;
};

export function resoudreSeance(exercices: Exercice[], seance: Seance, lieu: string, niveau: number, optionId?: string): SeanceResolue {
  const n = bornerNiveau(seance, niveau);
  const niveauInfo = niveauxDe(seance).find((x) => x.niveau === n);
  const option = niveauInfo?.option_unique?.options.find((o) => o.id === optionId);
  const versionDe = seance.versions[lieu] ? lieu : seance.version_reference && seance.versions[seance.version_reference] ? seance.version_reference : Object.keys(seance.versions)[0];
  const version: VersionSeance = seance.versions[versionDe];
  const adaptee = versionDe !== lieu;
  const omis: OmisResolu[] = [];
  const remplaces: SeanceResolue['remplaces'] = [];

  const item = (it: ItemExercice): ExoResolu | undefined => {
    const { ref, exercice: idExo, libre, ...base } = it;
    const params: ParamsExercice = { ...base, ...(niveauInfo?.surcharges?.[ref] ?? {}), ...(option?.surcharges?.[ref] ?? {}) };
    if (!idExo) return { ref, libre, params };
    const r = exerciceDansLieu(exercices, idExo, lieu);
    if (!r.ok) {
      omis.push({ ref, nom: exercices.find((e) => e.id === idExo)?.nom ?? idExo, raison: r.raison });
      return undefined;
    }
    if (r.substitue) {
      remplaces.push({ de: r.substitue.de, par: r.exercice, raison: r.substitue.raison, note: r.substitue.note });
      // tempo et charge de l'exercice d'origine ne valent pas pour son remplaçant
      delete params.tempo;
      delete params.charge;
    }
    if (params.unilateral === undefined && r.exercice.unilateral) params.unilateral = true;
    return { ref, exercice: r.exercice, params, substitue: r.substitue, noteLieu: r.exercice.lieux[lieu]?.note };
  };
  const phase = (p?: Phase): PhaseResolue | undefined => (p ? { duree_min: p.duree_min, consigne: p.consigne, etapes: p.etapes.map(item).filter((x): x is ExoResolu => !!x) } : undefined);
  const bloc = (b: Bloc): BlocResolu => {
    const exercicesRes = b.exercices.map(item).filter((x): x is ExoResolu => !!x);
    if (b.type === 'series') return { type: 'series', id: b.id, titre: b.titre, consigne: b.consigne, repos_entre_exos_s: b.repos_entre_exos_s, exercices: exercicesRes };
    const sur = niveauInfo?.blocs?.[b.id];
    const dureeNiveau = sur?.duree_min;
    const toursNiveau = sur?.tours;
    return {
      type: 'circuit',
      id: b.id,
      titre: b.titre,
      consigne: b.consigne,
      // un niveau qui impose une durée remplace un nombre de tours, et inversement
      tours: toursNiveau ?? (dureeNiveau !== undefined ? undefined : b.tours),
      duree_min: dureeNiveau ?? (toursNiveau !== undefined ? undefined : b.duree_min),
      repos_entre_exos_s: b.repos_entre_exos_s,
      repos_tour_s: b.repos_tour_s,
      exercices: exercicesRes,
    };
  };

  return {
    seance,
    lieu,
    niveau: n,
    niveauInfo,
    option,
    versionDe,
    adaptee,
    echauffement: phase(version.echauffement),
    blocs: version.blocs.map(bloc).filter((b) => b.exercices.length > 0),
    retour_calme: phase(version.retour_calme),
    omis,
    remplaces,
  };
}

// ---------------------------------------------------------------------------
// Petits utilitaires d'affichage et de chronométrage
// ---------------------------------------------------------------------------

/** « 30-45 » → 45 ; 12 → 12 (valeur haute : celle du chrono) */
export function valeurHaute(v: number | string | undefined): number | undefined {
  if (v === undefined) return undefined;
  if (typeof v === 'number') return v;
  const m = /^(\d+)(?:-(\d+))?$/.exec(v);
  return m ? Number(m[2] ?? m[1]) : undefined;
}

/** « 10-15 » → « 10 à 15 » */
export function texteFourchette(v: number | string | undefined): string {
  if (v === undefined) return '';
  return typeof v === 'number' ? String(v) : v.replace('-', ' à ');
}

/** « 45 s », « 1 min 30 », « 30 à 45 s » */
export function texteDuree(v: number | string | undefined): string {
  if (v === undefined) return '';
  if (typeof v === 'string') return `${texteFourchette(v)} s`;
  if (v < 90) return `${v} s`;
  const m = Math.floor(v / 60);
  const s = v % 60;
  return s ? `${m} min ${s}` : `${m} min`;
}

export const texteMinutes = (v: number | string | undefined): string => (v === undefined ? '' : typeof v === 'number' ? `${v} min` : `${texteFourchette(v)} min`);

/** « 3 × 10 rép. par côté · tempo 3-0-1-1 » : résumé des paramètres d'un exercice dans la séance. */
export function resumeParams(p: ParamsExercice): string {
  const parts: string[] = [];
  const fois = p.series && p.series > 1 ? `${p.series} × ` : '';
  const cote = p.unilateral ? ' par côté' : '';
  if (p.reps !== undefined) parts.push(`${fois}${texteFourchette(p.reps)} rép.${cote}`);
  else if (p.duree_s !== undefined) parts.push(`${fois}${texteDuree(p.duree_s)}${cote}`);
  if (p.tempo) parts.push(`tempo ${p.tempo}`);
  if (p.charge) parts.push(p.charge);
  if (p.repos_s) parts.push(`repos ${texteDuree(p.repos_s)}`);
  return parts.join(' · ');
}

/** Instant de la boucle (0 à 1) montré en image fixe : la position « arrivée » de l'animation. */
export function instantArrivee(a: { poses: { t: number }[]; arrivee?: number }): number {
  return a.poses[Math.min(a.arrivee ?? 1, a.poses.length - 1)].t;
}

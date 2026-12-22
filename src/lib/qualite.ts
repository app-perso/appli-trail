// Séances de qualité (intervalles) : associe les tours de la montre à la séance prévue
// (échauffement, efforts, récups, retour au calme), puis calcule les indicateurs par répétition.
// Fonctions pures, sans accès à la base.
import type { RoleTour, Tour } from '../db/types.ts';
import { deroule, type SeanceADerouler } from './deroule.ts';

export interface EffortPrevu {
  effortS: number;
  recupS: number;
  cote: boolean;
}

/** Les efforts attendus, d'après la consigne du plan (« 10 × 45" côte / 1' » → 10 efforts de 45 s, récup 60 s). */
export function effortsPrevus(s?: SeanceADerouler): EffortPrevu[] {
  if (!s?.instructions) return [];
  const d = deroule(s);
  if (!d) return [];
  const out: EffortPrevu[] = [];
  for (const e of d.etapes) {
    if (!e.serie) continue;
    const cote = /c[oô]te|mont[ée]e/i.test(`${e.titre} ${e.terrain ?? ''}`);
    for (let k = 0; k < e.serie.n; k++) out.push({ effortS: e.serie.effort, recupS: e.serie.recup, cote });
  }
  return out;
}

export interface Association {
  roles: RoleTour[];
  /** ok = le découpage colle au plan ; partiel = efforts trouvés mais pas tous ; aucun = rien reconnu */
  confiance: 'ok' | 'partiel' | 'aucun';
  message: string;
}

const ecart = (reel: number, prevu: number) => Math.abs(reel - prevu) / Math.max(prevu, 1);

/** Découpage automatique des tours selon le plan. */
export function associer(tours: Tour[], prevus: EffortPrevu[]): Association {
  const m = prevus.length;
  const autre = (): RoleTour[] => tours.map(() => 'autre');
  if (!tours.length) return { roles: [], confiance: 'aucun', message: 'Pas de tours dans ce fichier.' };
  if (!m) return { roles: autre(), confiance: 'aucun', message: 'La séance prévue n’a pas de répétitions : tours affichés sans découpage.' };

  // A. Alignement : efforts et récups qui se suivent, au bon rythme
  let meilleur: { roles: RoleTour[]; score: number } | undefined;
  for (let i = 0; i < tours.length; i++) {
    const roles = autre();
    let j = i;
    let score = 0;
    let ok = true;
    for (let k = 0; k < m && ok; k++) {
      const p = prevus[k];
      if (j >= tours.length) ok = false;
      else {
        score += ecart(tours[j].dureeS, p.effortS);
        roles[j++] = 'effort';
        const derniere = k === m - 1;
        if (p.recupS > 0 && j < tours.length && (!derniere || ecart(tours[j].dureeS, p.recupS) < 0.5)) {
          score += 0.5 * ecart(tours[j].dureeS, p.recupS);
          roles[j++] = 'recup';
        }
      }
    }
    if (!ok) break;
    score /= m;
    for (let x = 0; x < i; x++) roles[x] = 'echauffement';
    for (let x = j; x < tours.length; x++) roles[x] = 'calme';
    if (!meilleur || score < meilleur.score) meilleur = { roles, score };
  }
  if (meilleur && meilleur.score < 0.35) return { roles: meilleur.roles, confiance: 'ok', message: `Découpage reconnu : ${m} efforts sur ${m} prévus.` };

  // B. Repli : les tours de la durée d'un effort, plus intenses que la moyenne
  const effortS = prevus[0].effortS;
  const fcs = tours.map((t) => t.fcMoy ?? 0).sort((a, b) => a - b);
  const mediane = fcs[Math.floor(fcs.length / 2)];
  const efforts = tours.map((t) => ecart(t.dureeS, effortS) < 0.25 && (t.fcMoy === undefined || t.fcMoy >= mediane));
  const idx = efforts.flatMap((e, i) => (e ? [i] : []));
  if (!idx.length) return { roles: autre(), confiance: 'aucun', message: `Aucun tour ne ressemble aux efforts prévus (${m} × ${effortS} s). Indique-les en touchant les tours.` };
  const roles = tours.map((_, i): RoleTour => (i < idx[0] ? 'echauffement' : i > idx[idx.length - 1] ? 'calme' : efforts[i] ? 'effort' : 'recup'));
  return { roles, confiance: 'partiel', message: `${idx.length} efforts trouvés sur ${m} prévus : vérifie le découpage.` };
}

/** Rôle suivant, pour corriger d'un geste (on touche le tour). */
export const ROLES: RoleTour[] = ['echauffement', 'effort', 'recup', 'calme', 'autre'];
export const roleSuivant = (r: RoleTour): RoleTour => ROLES[(ROLES.indexOf(r) + 1) % ROLES.length];
export const NOM_ROLE: Record<RoleTour, string> = { echauffement: 'Échauf.', effort: 'Effort', recup: 'Récup', calme: 'Calme', autre: '—' };

// ---------------------------------------------------------------- Indicateurs

export interface Repetition {
  n: number;
  prevuS?: number;
  dureeS: number;
  distanceM: number;
  dplus: number;
  /** Valeur suivie : m/h (côte) ou km/h (plat) */
  valeur?: number;
  allureSKm?: number;
  fcMoy?: number;
  fcMax?: number;
  cadence?: number;
  recupS?: number;
  /** FC en fin de récup, et baisse depuis le max de l'effort */
  recupFcFin?: number;
  recupBaisse?: number;
}

export interface Analyse {
  mesure: 'vam' | 'vitesse';
  unite: string;
  reps: Repetition[];
  /** Écart entre la meilleure et la moins bonne répétition, en % */
  regularitePct?: number;
  regulariteMot?: string;
  /** Dérive : FC et valeur, de la 1re à la dernière répétition */
  deriveFc?: number;
  deriveValeurPct?: number;
  /** FC moyenne en fin de récup, et baisse moyenne */
  recupFcFin?: number;
  recupBaisse?: number;
  /** Moyennes sur les efforts */
  valeurMoy?: number;
  fcMoy?: number;
  /** Valeur par battement (efficience) : sert aux comparaisons */
  efficience?: number;
  comparaison?: Comparaison;
}

export interface Comparaison {
  date: string;
  titre?: string;
  /** Écart d'efficience (valeur à FC égale), en % */
  ecartPct: number;
  phrase: string;
}

const moy = (xs: (number | undefined)[]) => {
  const v = xs.filter((x): x is number => typeof x === 'number' && Number.isFinite(x));
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : undefined;
};
const r1 = (x?: number) => (x === undefined ? undefined : Math.round(x * 10) / 10);

/** Indicateurs d'une séance de qualité ; rien s'il n'y a pas au moins 2 efforts. */
export function analyser(tours: Tour[], roles: RoleTour[], prevus: EffortPrevu[] = []): Analyse | undefined {
  const reps: Repetition[] = [];
  tours.forEach((t, i) => {
    if (roles[i] !== 'effort') return;
    const rec = roles[i + 1] === 'recup' ? tours[i + 1] : undefined;
    reps.push({
      n: reps.length + 1,
      prevuS: prevus[reps.length]?.effortS,
      dureeS: t.dureeS,
      distanceM: t.distanceM,
      dplus: t.dplus,
      allureSKm: t.allureSKm,
      fcMoy: t.fcMoy,
      fcMax: t.fcMax,
      cadence: t.cadence,
      recupS: rec?.dureeS,
      recupFcFin: rec?.fcFin,
      recupBaisse: rec?.fcFin !== undefined && t.fcMax !== undefined ? t.fcMax - rec.fcFin : undefined,
    });
  });
  if (reps.length < 2) return undefined;
  const efforts = tours.filter((_, i) => roles[i] === 'effort');
  const cote = prevus.some((p) => p.cote) || (moy(efforts.map((t) => t.vamMH)) ?? 0) >= 400;
  const mesure = cote ? 'vam' : 'vitesse';
  for (const [k, r] of reps.entries()) {
    const t = efforts[k];
    r.valeur = cote ? t.vamMH : t.distanceM > 0 ? Math.round((t.distanceM / t.dureeS) * 3.6 * 10) / 10 : undefined;
  }
  const vals = reps.map((r) => r.valeur).filter((v): v is number => v !== undefined && v > 0);
  const a: Analyse = { mesure, unite: cote ? 'm/h' : 'km/h', reps };
  if (vals.length >= 2) {
    const max = Math.max(...vals);
    a.regularitePct = r1(((max - Math.min(...vals)) / max) * 100);
    a.regulariteMot = a.regularitePct! <= 5 ? 'très régulier' : a.regularitePct! <= 10 ? 'régulier' : 'irrégulier';
  }
  // Dérive : moyenne du premier tiers vs dernier tiers (au moins 1 répétition de chaque côté)
  const k = Math.max(1, Math.floor(reps.length / 3));
  const debut = reps.slice(0, k);
  const fin = reps.slice(-k);
  const fc0 = moy(debut.map((r) => r.fcMoy));
  const fc1 = moy(fin.map((r) => r.fcMoy));
  const v0 = moy(debut.map((r) => r.valeur));
  const v1 = moy(fin.map((r) => r.valeur));
  if (fc0 !== undefined && fc1 !== undefined) a.deriveFc = Math.round(fc1 - fc0);
  if (v0 && v1 !== undefined) a.deriveValeurPct = r1(((v1 - v0) / v0) * 100);
  a.recupFcFin = moy(reps.map((r) => r.recupFcFin)) !== undefined ? Math.round(moy(reps.map((r) => r.recupFcFin))!) : undefined;
  a.recupBaisse = moy(reps.map((r) => r.recupBaisse)) !== undefined ? Math.round(moy(reps.map((r) => r.recupBaisse))!) : undefined;
  a.valeurMoy = r1(moy(reps.map((r) => r.valeur)));
  a.fcMoy = moy(reps.map((r) => r.fcMoy)) !== undefined ? Math.round(moy(reps.map((r) => r.fcMoy))!) : undefined;
  if (a.valeurMoy && a.fcMoy) a.efficience = a.valeurMoy / a.fcMoy;
  return a;
}

export interface Precedente {
  date: string;
  titre?: string;
  analyse: Pick<Analyse, 'mesure' | 'efficience' | 'reps'>;
}

const normTitre = (t = '') =>
  t
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\(.*?\)/g, '')
    .replace(/\s+/g, ' ')
    .trim();

/** Compare à la même séance faite avant (même titre de préférence, sinon même format d'effort). */
export function comparer(a: Analyse, date: string, titre: string | undefined, precedentes: Precedente[]): Comparaison | undefined {
  if (!a.efficience) return undefined;
  const duree = moy(a.reps.map((r) => r.prevuS ?? r.dureeS)) ?? 0;
  const memeFormat = (p: Precedente) => {
    const d = moy(p.analyse.reps.map((r) => r.prevuS ?? r.dureeS)) ?? 0;
    return p.analyse.mesure === a.mesure && p.analyse.efficience && ecart(d, duree) < 0.2;
  };
  const avant = precedentes.filter((p) => p.date < date && memeFormat(p)).sort((x, y) => y.date.localeCompare(x.date));
  const p = avant.find((x) => titre && normTitre(x.titre) === normTitre(titre)) ?? avant[0];
  if (!p) return undefined;
  const ecartPct = r1(((a.efficience - p.analyse.efficience!) / p.analyse.efficience!) * 100)!;
  const quoi = a.mesure === 'vam' ? 'vitesse ascensionnelle' : 'vitesse';
  const signe = ecartPct > 0 ? '+' : ecartPct < 0 ? '−' : '±';
  return {
    date: p.date,
    titre: p.titre,
    ecartPct,
    phrase: `${signe}${String(Math.abs(ecartPct)).replace('.', ',')} % de ${quoi} pour la même FC`,
  };
}

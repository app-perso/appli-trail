// Squelette 2D réutilisable : des positions clés (angles) → articulations à un instant donné.
// Un nouvel exercice se décrit avec ses positions clés (voir types.ts), sans dessiner d'animation.
//
// Conventions : tous les segments sont des angles en degrés mesurés depuis la VERTICALE vers le bas, positifs vers l'avant
// (le sens du regard, vers la droite de l'écran). Le tronc se mesure depuis la verticale vers le HAUT.
// Monde : x vers la droite, y vers le haut, sol à y = 0.
import type { Animation, Joint, JambeAngles, BrasAngles, Pose } from './types';

export interface Pt {
  x: number;
  y: number;
}
export type Articulations = Record<Joint, Pt>;

/** Longueurs des segments, en unités de la scène (la silhouette debout mesure environ 170). */
export const L = { cuisse: 42, tibia: 42, pied: 17, tronc: 58, cou: 14, haut: 28, avant: 26, tete: 10, semelle: 4, largeurHanche: 7, largeurEpaule: 15 } as const;

interface PoseComplete {
  tronc: number;
  tete?: number;
  av: Required<JambeAngles>;
  ar: Required<JambeAngles>;
  bras: Required<BrasAngles>;
  brasAr: Required<BrasAngles>;
}

const DEBOUT: PoseComplete = {
  tronc: 0,
  av: { cuisse: 0, tibia: 0, pied: 90 },
  ar: { cuisse: 0, tibia: 0, pied: 90 },
  bras: { haut: 0, avant: 0 },
  brasAr: { haut: 0, avant: 0 },
};

interface Cle {
  t: number;
  pose: PoseComplete;
}

/** Complète chaque position clé avec la précédente (seuls les champs qui changent sont écrits dans les données). */
export function resoudreCles(poses: Pose[]): Cle[] {
  let cur: PoseComplete = structuredClone(DEBOUT);
  const cles: Cle[] = poses.map((p) => {
    const n: PoseComplete = structuredClone(cur);
    if (p.tronc !== undefined) n.tronc = p.tronc;
    if (p.tete !== undefined) n.tete = p.tete;
    if (p.jambes) {
      Object.assign(n.av, p.jambes);
      Object.assign(n.ar, p.jambes);
    }
    if (p.jambe_av) Object.assign(n.av, p.jambe_av);
    if (p.jambe_ar) Object.assign(n.ar, p.jambe_ar);
    if (p.bras) Object.assign(n.bras, p.bras);
    if (p.bras_ar) Object.assign(n.brasAr, p.bras_ar);
    cur = n;
    return { t: p.t, pose: n };
  });
  // Boucle fermée : on revient à la première position à t = 1
  const last = cles[cles.length - 1];
  if (last && last.t < 1) cles.push({ t: 1, pose: structuredClone(cles[0].pose) });
  return cles;
}

const facile = (x: number) => (1 - Math.cos(Math.PI * x)) / 2;
const mix = (a: number, b: number, k: number) => a + (b - a) * k;

function melanger(a: PoseComplete, b: PoseComplete, k: number): PoseComplete {
  const jambe = (x: Required<JambeAngles>, y: Required<JambeAngles>) => ({ cuisse: mix(x.cuisse, y.cuisse, k), tibia: mix(x.tibia, y.tibia, k), pied: mix(x.pied, y.pied, k) });
  const bras = (x: Required<BrasAngles>, y: Required<BrasAngles>) => ({ haut: mix(x.haut, y.haut, k), avant: mix(x.avant, y.avant, k) });
  return {
    tronc: mix(a.tronc, b.tronc, k),
    tete: a.tete !== undefined || b.tete !== undefined ? mix(a.tete ?? a.tronc, b.tete ?? b.tronc, k) : undefined,
    av: jambe(a.av, b.av),
    ar: jambe(a.ar, b.ar),
    bras: bras(a.bras, b.bras),
    brasAr: bras(a.brasAr, b.brasAr),
  };
}

/** Pose à un instant u de la boucle (0 ≤ u < 1), avec un mouvement doux entre deux positions clés. */
export function poseA(cles: Cle[], u: number): PoseComplete {
  const t = ((u % 1) + 1) % 1;
  for (let i = 0; i < cles.length - 1; i++) {
    const a = cles[i];
    const b = cles[i + 1];
    if (t >= a.t && t <= b.t) return melanger(a.pose, b.pose, b.t === a.t ? 1 : facile((t - a.t) / (b.t - a.t)));
  }
  return cles[cles.length - 1].pose;
}

const rad = (d: number) => (d * Math.PI) / 180;
/** Point au bout d'un segment qui descend depuis p, d'angle a (0 = vers le bas, + = vers l'avant). */
const bout = (p: Pt, longueur: number, angle: number): Pt => ({ x: p.x + longueur * Math.sin(rad(angle)), y: p.y - longueur * Math.cos(rad(angle)) });

/** Articulations d'une pose, avant mise en place (bassin à l'origine). */
function cinematique(p: PoseComplete, vue: 'profil' | 'face'): Articulations {
  const face = vue === 'face';
  // Profil : les deux hanches / épaules sont au même endroit. Face : écartées de chaque côté (av à droite, ar à gauche).
  const hancheAv: Pt = { x: face ? L.largeurHanche : 0, y: 0 };
  const hancheAr: Pt = { x: face ? -L.largeurHanche : 0, y: 0 };
  const hanche: Pt = { x: 0, y: 0 };
  const epaule: Pt = { x: L.tronc * Math.sin(rad(p.tronc)), y: L.tronc * Math.cos(rad(p.tronc)) };
  const epauleAv: Pt = { x: epaule.x + (face ? L.largeurEpaule : 0), y: epaule.y };
  const tete = { x: epaule.x + L.cou * Math.sin(rad(p.tete ?? p.tronc)), y: epaule.y + L.cou * Math.cos(rad(p.tete ?? p.tronc)) };

  const genouAv = bout(hancheAv, L.cuisse, p.av.cuisse);
  const chevilleAv = bout(genouAv, L.tibia, p.av.tibia);
  const orteilAv = bout(chevilleAv, L.pied, p.av.pied);
  const genouAr = bout(hancheAr, L.cuisse, p.ar.cuisse);
  const chevilleAr = bout(genouAr, L.tibia, p.ar.tibia);
  const orteilAr = bout(chevilleAr, L.pied, p.ar.pied);
  const coude = bout(epauleAv, L.haut, p.bras.haut);
  const poignet = bout(coude, L.avant, p.bras.avant);

  return { hanche, epaule: epauleAv, tete, coude, poignet, genou_av: genouAv, cheville_av: chevilleAv, orteil_av: orteilAv, genou_ar: genouAr, cheville_ar: chevilleAr, orteil_ar: orteilAr };
}

/** Points secondaires (membres éloignés, hanche / épaule de l'autre côté) utiles au dessin. */
export interface Scene {
  j: Articulations;
  /** Hanche et épaule de chaque côté (profil : confondues) */
  hancheAv: Pt;
  hancheAr: Pt;
  epauleAr: Pt;
  coudeAr: Pt;
  poignetAr: Pt;
  tronc: number;
}

export function calculerScene(anim: Animation, cles: Cle[], u: number): Scene {
  const vue = anim.vue ?? 'profil';
  const pose = poseA(cles, u);
  const j = cinematique(pose, vue);
  const face = vue === 'face';
  const hancheAv: Pt = { x: face ? L.largeurHanche : 0, y: 0 };
  const hancheAr: Pt = { x: face ? -L.largeurHanche : 0, y: 0 };
  const epauleAr: Pt = { x: j.epaule.x - (face ? 2 * L.largeurEpaule : 0), y: j.epaule.y };
  const coudeAr = bout(epauleAr, L.haut, pose.brasAr.haut);
  const poignetAr = bout(coudeAr, L.avant, pose.brasAr.avant);

  // Mise en place : l'articulation d'ancrage reste fixe ; sans hauteur imposée, le point le plus bas touche le sol.
  const ancre = anim.ancrage ?? { joint: 'cheville_av' as Joint };
  const tous: Pt[] = [...Object.values(j), epauleAr, coudeAr, poignetAr, hancheAv, hancheAr];
  const dx = (ancre.x ?? 0) - j[ancre.joint].x;
  const dy = ancre.y !== undefined ? ancre.y - j[ancre.joint].y : L.semelle - Math.min(...tous.map((p) => p.y));
  const dep = (p: Pt): Pt => ({ x: p.x + dx, y: p.y + dy });
  const jj = Object.fromEntries(Object.entries(j).map(([k, p]) => [k, dep(p)])) as Articulations;
  return { j: jj, hancheAv: dep(hancheAv), hancheAr: dep(hancheAr), epauleAr: dep(epauleAr), coudeAr: dep(coudeAr), poignetAr: dep(poignetAr), tronc: pose.tronc };
}

/** Cadrage fixe d'une animation : on échantillonne la boucle pour que tout reste dans l'image. */
export interface Cadre {
  /** Échelle (≤ 1) et décalage horizontal à appliquer au monde */
  echelle: number;
  cx: number;
}

export const LARGEUR = 200;
export const HAUTEUR = 190;
export const SOL = 180;

export function calculerCadre(anim: Animation, cles: Cle[]): Cadre {
  let xmin = Infinity;
  let xmax = -Infinity;
  let ymax = 0;
  for (let i = 0; i < 40; i++) {
    const s = calculerScene(anim, cles, i / 40);
    for (const p of [...Object.values(s.j), s.epauleAr, s.coudeAr, s.poignetAr]) {
      xmin = Math.min(xmin, p.x - 12);
      xmax = Math.max(xmax, p.x + 12);
      ymax = Math.max(ymax, p.y + 12);
    }
  }
  for (const d of anim.decor ?? []) {
    if (d.type === 'marche' || d.type === 'banc') {
      xmin = Math.min(xmin, d.x);
      xmax = Math.max(xmax, d.x + d.largeur);
    } else if (d.type === 'mur') {
      xmin = Math.min(xmin, d.x - 4);
      xmax = Math.max(xmax, d.x + 8);
    } else if (d.type === 'siege') {
      xmin = Math.min(xmin, d.x - 16);
      xmax = Math.max(xmax, d.x + 40);
    }
  }
  const w = Math.max(60, xmax - xmin);
  const echelle = Math.min(1, (LARGEUR - 24) / w, (SOL - 8) / Math.max(60, ymax));
  return { echelle, cx: LARGEUR / 2 - (echelle * (xmin + xmax)) / 2 };
}

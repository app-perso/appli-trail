// Conversion du plan Excel (onglets « Séances », « Semaines », « Renfo », « Historique des ajustements »)
// en plan JSON pour l'appli (format appli-trail-plan, voir PLAN_FORMAT.md et FORMAT_EXCEL.md).
// Les colonnes sont retrouvées par leur titre (l'ordre peut changer).
import { serieVersIso, type Classeur, type Feuille, type Valeur } from './xlsx.ts';

export interface ExerciceRenfo {
  nom: string;
  id?: string;
  series?: string;
  tempo?: string;
  charge?: string;
  repos?: string;
  consigne?: string;
  alerte?: string;
}
export interface FicheRenfo {
  nom: string;
  lieu?: string;
  duree?: string;
  exercices: ExerciceRenfo[];
  regle?: string;
}
export interface SeancePlan {
  jour: string;
  type: string;
  titre: string;
  description?: string;
  duree_min?: number;
  km?: number;
  dplus?: number;
  dmoins?: number;
  intensite?: string;
  cle?: boolean;
  priorite?: string;
  lieu?: string;
  ref: string;
  renfo?: { fiche: string; lieu?: string; seance?: string; niveau?: number; exercices: ExerciceRenfo[]; regle?: string };
}
export interface SemainePlan {
  debut: string;
  nom: string;
  phase?: string;
  objectif_km?: number;
  objectif_dplus?: number;
  note?: string;
  seances: SeancePlan[];
}
export interface PlanJson {
  format: 'appli-trail-plan';
  version: string;
  date: string;
  resume: string;
  source: string;
  semaines: SemainePlan[];
  decisions: { date: string; texte: string; categorie?: string }[];
  changements?: string[];
}

export const norm = (s: unknown) =>
  String(s ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9+−-]+/g, ' ')
    .trim();

const isoUTC = (d: Date) => d.toISOString().slice(0, 10);
const lundiDe = (dateIso: string) => {
  const d = new Date(dateIso + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return isoUTC(d);
};
/** Date d'une cellule : nombre Excel, « AAAA-MM-JJ » ou « JJ/MM/AAAA ». */
export function dateDe(v: Valeur): string | undefined {
  if (typeof v === 'number' && v > 30000 && v < 80000) return serieVersIso(v);
  if (typeof v === 'string') {
    if (/^\d{4}-\d{2}-\d{2}/.test(v)) return v.slice(0, 10);
    const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(v.trim());
    if (m) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  }
  return undefined;
}

const texte = (x: unknown) => {
  if (x === undefined || x === null) return undefined;
  const t = String(x).trim();
  return t && t !== '—' ? t : undefined;
};
const nombre = (x: unknown) => {
  if (typeof x === 'number' && Number.isFinite(x)) return x;
  if (typeof x === 'string' && /^\d+([.,]\d+)?$/.test(x.trim())) return Number(x.replace(',', '.'));
  return undefined;
};

/** Repère la ligne d'en-têtes et la colonne de chaque titre attendu. */
export function colonnes(ws: Feuille, attendus: Record<string, RegExp>, maxLigne = 10) {
  for (let r = 1; r <= maxLigne; r++) {
    const cols: Record<string, number> = {};
    for (let n = 1; n <= 40; n++) {
      const t = norm(ws.val(n, r));
      if (!t) continue;
      for (const [k, re] of Object.entries(attendus)) if (cols[k] === undefined && re.test(t)) cols[k] = n;
    }
    if (Object.keys(cols).length >= Math.min(4, Object.keys(attendus).length)) return { ligne: r, cols };
  }
  return null;
}

export const COLONNES_SEANCES = {
  sem: /^sem/,
  date: /^date$/,
  type: /^type$/,
  priorite: /^priorite/,
  seance: /^seance$/,
  contenu: /^contenu/,
  duree: /^duree/,
  km: /^km$/,
  dplus: /^d\+/,
  dmoins: /^d(−|-)/,
  intensite: /^intensite/,
  lieu: /^lieu/,
  fait: /^fait/,
  sensations: /^sensations/,
  rotule: /^rotule/,
  note: /^note/,
};

const TYPES: Record<string, string> = {
  endurance: 'course',
  qualite: 'course',
  'sortie longue': 'trail',
  renfo: 'renfo',
  repos: 'repos',
  course: 'competition',
  competition: 'competition',
  velo: 'velo',
  rando: 'rando',
  trail: 'trail',
};
const INTENSITES: Record<string, string> = {
  ef: 'Z1-Z2 (EF)',
  vma: 'Z5 (VMA)',
  modere: 'Z2-Z3 (modéré)',
  seuil: 'Z3-Z4 (seuil)',
  allure: 'Z3 (allure course)',
  course: 'Z2-Z4 (course)',
};

/** Exercices du plan reconnus dans le module Renfo (fiches animées). */
const EXERCICES_MODULE: [RegExp, string][] = [
  [/presse/, 'presse-unilaterale'],
  [/leg ext/, 'leg-extension-excentrique'],
  [/bulgare/, 'squat-bulgare'],
  [/step ?-?down/, 'step-down'],
  [/chaise/, 'chaise-mur'],
  [/fentes? arr/, 'fente-arriere'],
  [/gainage lat|planche \+ lat/, 'gainage-lateral'],
  [/planche/, 'planche'],
  [/mollets/, 'montee-pointes-marche'],
  [/descente engagee/, 'descente-engagee'],
  [/montee en marchant/, 'marche-montee'],
  [/pont fessier/, 'pont-fessier-unipodal'],
  [/marche laterale/, 'marche-laterale-miniband'],
  [/eversion|inversion/, 'eversion-inversion-elastique'],
  [/unipodal/, 'unipodal-coussin'],
  [/souleve.*jambe tendue|jambe tendue/, 'souleve-jambe-tendue-unilateral'],
];
export const idExercice = (nom: string) => EXERCICES_MODULE.find(([re]) => re.test(norm(nom)))?.[1];

/** Onglet Renfo : les fiches (blocs « Nom · lieu · durée » puis tableau Exercice…) et la progression par semaine. */
export function lireRenfo(ws: Feuille | undefined) {
  const fiches = new Map<string, FicheRenfo>();
  const progression = new Map<string, Record<string, string>>();
  if (!ws) return { fiches, progression };
  let fiche: FicheRenfo | undefined;
  let entetesProg: Record<number, string> | undefined;
  for (let r = 1; r <= ws.nbLignes; r++) {
    const c = (n: number) => texte(ws.val(n, r));
    const a = c(1);
    if (!a) {
      fiche = undefined;
      continue;
    }
    const na = norm(a);
    if (na === 'sem' || na.startsWith('sem ')) {
      entetesProg = {};
      for (let n = 1; n <= 30; n++) {
        const t = c(n);
        if (t) entetesProg[n] = t;
      }
      continue;
    }
    if (entetesProg && /^[a-z]{0,3}\d+$/.test(na)) {
      const p: Record<string, string> = {};
      for (const [n, titre] of Object.entries(entetesProg)) {
        const brut = String(ws.val(Number(n), r) ?? '').trim();
        const v = brut === '—' ? '—' : c(Number(n));
        if (v && Number(n) > 1) p[titre] = v;
      }
      progression.set(a.toUpperCase(), p);
      continue;
    }
    if (a.includes('·') && !/^(exercice|→|↑)/i.test(a) && a.split('·').length >= 2 && !c(2)) {
      const [nom, lieu, duree] = a.split('·').map((x) => x.trim());
      fiche = { nom, lieu, duree, exercices: [] };
      fiches.set(norm(nom), fiche);
      entetesProg = undefined;
      continue;
    }
    if (!fiche || na === 'exercice' || a.startsWith('↑') || a.startsWith('→')) continue;
    if (/^regle/.test(na)) {
      fiche.regle = c(6) ?? c(2);
      continue;
    }
    const nom = a.replace(/^[①-⑳]\s*/, '');
    fiche.exercices.push({ nom, id: idExercice(nom), series: c(2), tempo: c(3), charge: c(4), repos: c(5), consigne: c(6), alerte: c(7) });
  }
  return { fiches, progression };
}

/** Applique la progression de la semaine (ex. « 3×8 · 8 kg ») aux exercices de la fiche. */
function avecProgression(ex: ExerciceRenfo[], prog?: Record<string, string>): ExerciceRenfo[] {
  if (!prog) return ex;
  const regles: [RegExp, RegExp][] = [
    [/presse/, /presse/],
    [/leg ext/, /leg ext/],
    [/bulgare/, /bulgare/],
    [/mollets/, /mollets/],
    [/chaise/, /chaise/],
    [/gainage/, /^planche/],
  ];
  const out: ExerciceRenfo[] = [];
  for (const e of ex) {
    out.push(regle(e));
  }
  return out.filter((e) => e.series !== '—');
  function regle(e: ExerciceRenfo): ExerciceRenfo {
    for (const [col, exo] of regles) {
      if (!exo.test(norm(e.nom))) continue;
      const titre = Object.keys(prog!).find((t) => col.test(norm(t)) && !/reel/.test(norm(t)));
      const v = titre ? prog![titre] : undefined;
      if (!v) continue;
      // « — » : exercice retiré cette semaine
      if (v === '—') return { ...e, series: '—' };
      // « A léger : 2×8 · gilet 4 kg » → « 2×8 » ; « Planche lestée 3×45 s » → « 3×45 s »
      const nettoye = v.replace(/^[^:]*:\s*/, '').replace(/^[A-Za-zÀ-ÿ' ]+?(?=\d)/, '').trim();
      const [serie, ...reste] = nettoye.split('·').map((x) => x.trim());
      const pdc = /^pdc\s*/i.test(serie);
      return { ...e, series: pdc ? serie.replace(/^pdc\s*/i, '') : serie, charge: pdc ? 'Poids du corps' : maj(reste.join(' · ')) || e.charge };
    }
    return e;
  }
}
const maj = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

function lireDecisions(ws: Feuille | undefined) {
  const out: PlanJson['decisions'] = [];
  if (!ws) return out;
  for (let r = 2; r <= ws.nbLignes; r++) {
    const quoi = texte(ws.val(3, r));
    const date = dateDe(ws.val(1, r));
    if (!quoi || !date) continue;
    const sem = texte(ws.val(2, r));
    const pourquoi = texte(ws.val(4, r));
    out.push({ date, texte: `${sem ? `[${sem}] ` : ''}${quoi}${pourquoi ? ` — ${pourquoi}` : ''}`, categorie: 'plan' });
  }
  return out;
}

function feuille(wb: Classeur, re: RegExp) {
  return wb.feuilles.find((w) => re.test(norm(w.nom)));
}

export function convertirPlan(wb: Classeur, opts: { version: string; date: string; source: string }): { plan: PlanJson; avertissements: string[] } {
  const avertissements: string[] = [];
  const ws = feuille(wb, /^seances/);
  if (!ws) throw new Error('Onglet « Séances » introuvable dans le fichier Excel.');
  const ent = colonnes(ws, COLONNES_SEANCES);
  if (!ent || ent.cols.date === undefined || ent.cols.type === undefined || ent.cols.seance === undefined)
    throw new Error('Onglet « Séances » : colonnes « Date », « Type » et « Séance » introuvables (voir FORMAT_EXCEL.md).');
  const { fiches, progression } = lireRenfo(feuille(wb, /^renfo/));

  // Phases et types de semaine (onglet Semaines)
  const infosSemaines = new Map<string, { phase?: string; note?: string }>();
  const wsS = feuille(wb, /^semaines/);
  if (wsS) {
    const e = colonnes(wsS, { sem: /^sem/, phase: /^phase/, semaine: /^semaine$/, commentaire: /^commentaire/ }, 5);
    if (e)
      for (let r = e.ligne + 1; r <= wsS.nbLignes; r++) {
        const nom = texte(wsS.val(e.cols.sem ?? 1, r));
        if (!nom || !/^[a-z]{0,3}\d+$/i.test(nom)) continue;
        const sem = e.cols.semaine ? texte(wsS.val(e.cols.semaine, r)) : undefined;
        const com = e.cols.commentaire ? texte(wsS.val(e.cols.commentaire, r)) : undefined;
        infosSemaines.set(nom.toUpperCase(), { phase: e.cols.phase ? texte(wsS.val(e.cols.phase, r)) : undefined, note: [sem && `Semaine ${sem.toLowerCase()}`, com].filter(Boolean).join(' · ') || undefined });
      }
  }

  const semaines = new Map<string, SemainePlan>();
  const refs = new Set<string>();
  for (let r = ent.ligne + 1; r <= ws.nbLignes; r++) {
    const get = (k: keyof typeof COLONNES_SEANCES) => (ent.cols[k] ? ws.val(ent.cols[k], r) : undefined);
    const date = dateDe(get('date'));
    if (!date) continue;
    const typeXl = texte(get('type'));
    const titre = texte(get('seance')) ?? typeXl;
    if (!typeXl || !titre) continue;
    // « 1re sortie vélo » rangée en Endurance : c'est du vélo (mais pas « Footing ou vélo »)
    const type = /\bvelo\b/.test(norm(titre)) && !/\bou velo\b/.test(norm(titre)) && norm(typeXl) !== 'renfo' ? 'velo' : TYPES[norm(typeXl)];
    if (!type) {
      avertissements.push(`Ligne ${r} : type « ${typeXl} » inconnu, séance ignorée.`);
      continue;
    }
    const nomSem = (texte(get('sem')) ?? '').toUpperCase();
    const lundi = lundiDe(date);
    if (!semaines.has(lundi)) {
      const info = infosSemaines.get(nomSem);
      semaines.set(lundi, { debut: lundi, nom: nomSem || lundi, phase: info?.phase, note: info?.note, seances: [] });
    }
    const priorite = texte(get('priorite'));
    let ref = `${date}|${titre}`;
    for (let k = 2; refs.has(ref); k++) ref = `${date}|${titre}#${k}`;
    refs.add(ref);
    const intensiteXl = texte(get('intensite'));
    const s: SeancePlan = {
      jour: date,
      type,
      titre,
      description: texte(get('contenu')),
      duree_min: nombre(get('duree')),
      km: nombre(get('km')),
      dplus: nombre(get('dplus')),
      dmoins: nombre(get('dmoins')),
      intensite: intensiteXl && type !== 'renfo' ? (INTENSITES[norm(intensiteXl)] ?? intensiteXl) : undefined,
      priorite,
      cle: priorite ? /indispensable/i.test(priorite) && /qualite|sortie longue|course/.test(norm(typeXl)) : undefined,
      lieu: texte(get('lieu')),
      ref,
    };
    if (type === 'renfo') {
      const f = fiches.get(norm(titre)) ?? [...fiches.values()].find((x) => norm(titre).startsWith(norm(x.nom)));
      const niv = /descente niveau (\d)/.exec(norm(titre));
      s.renfo = {
        fiche: f?.nom ?? titre,
        lieu: f?.lieu,
        seance: niv ? 'qualite-descente' : undefined,
        niveau: niv ? Number(niv[1]) : undefined,
        exercices: avecProgression(f?.exercices ?? [], progression.get(nomSem)),
        regle: f?.regle,
      };
      if (!f) avertissements.push(`${date} : fiche renfo « ${titre} » introuvable dans l'onglet Renfo.`);
    }
    semaines.get(lundi)!.seances.push(s);
  }

  const pied = (t: string) => ['course', 'trail', 'rando', 'competition'].includes(t);
  const liste = [...semaines.values()].sort((a, b) => a.debut.localeCompare(b.debut));
  for (const w of liste) {
    w.objectif_km = Math.round(w.seances.filter((s) => pied(s.type)).reduce((t, s) => t + (s.km ?? 0), 0) * 10) / 10 || undefined;
    w.objectif_dplus = w.seances.filter((s) => pied(s.type)).reduce((t, s) => t + (s.dplus ?? 0), 0) || undefined;
  }
  if (!liste.length) throw new Error('Aucune séance datée trouvée dans l’onglet « Séances ».');

  // Résumé : les premières lignes de la « Vue d'ensemble », sinon un texte simple
  const vue = feuille(wb, /^vue/);
  const lignesVue = vue
    ? [1, 2, 3].map((r) => texte(vue.val(1, r))).filter(Boolean)
    : [];
  const resume = lignesVue.join(' · ') || `Plan du ${liste[0].debut} au ${liste[liste.length - 1].debut}.`;

  return {
    plan: { format: 'appli-trail-plan', version: opts.version, date: opts.date, resume, source: opts.source, semaines: liste, decisions: lireDecisions(feuille(wb, /^historique/)) },
    avertissements,
  };
}

const JOURS = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'];
const quand = (d: string) => {
  const x = new Date(d + 'T12:00:00Z');
  return `${JOURS[x.getUTCDay()]} ${x.getUTCDate()}/${String(x.getUTCMonth() + 1).padStart(2, '0')}`;
};

/** Changements entre deux versions du plan, en phrases courtes (affichées dans le badge de l'appli). */
export function differences(avant: PlanJson | null, apres: PlanJson): string[] {
  if (!avant) return [`Premier plan : ${apres.semaines.length} semaines, ${apres.semaines.reduce((t, w) => t + w.seances.length, 0)} séances.`];
  const index = (p: PlanJson) => new Map(p.semaines.flatMap((w) => w.seances.map((s) => [s.ref, { s, w }] as const)));
  const a = index(avant);
  const b = index(apres);
  const out: string[] = [];
  const champs: [keyof SeancePlan, string, string][] = [
    ['duree_min', 'durée', ' min'],
    ['km', 'km', ' km'],
    ['dplus', 'D+', ' m'],
    ['dmoins', 'D−', ' m'],
    ['priorite', 'priorité', ''],
    ['lieu', 'lieu', ''],
    ['description', 'contenu', ''],
    ['intensite', 'intensité', ''],
  ];
  for (const [ref, { s, w }] of b) {
    const old = a.get(ref);
    if (!old) {
      out.push(`${w.nom} · ${quand(s.jour)} : ajout « ${s.titre} »`);
      continue;
    }
    const diffs = champs
      .filter(([k]) => JSON.stringify(old.s[k]) !== JSON.stringify(s[k]))
      .map(([k, nom, u]) => (k === 'description' ? `${nom} : ${s.description ?? '—'}` : `${nom} ${old.s[k] ?? '—'}${old.s[k] !== undefined ? u : ''} → ${s[k] ?? '—'}${s[k] !== undefined ? u : ''}`));
    const renfo = JSON.stringify(old.s.renfo) !== JSON.stringify(s.renfo) ? ['renfo modifié'] : [];
    if (diffs.length || renfo.length) out.push(`${w.nom} · ${quand(s.jour)} « ${s.titre} » : ${[...diffs, ...renfo].join(' ; ')}`);
  }
  for (const [ref, { s, w }] of a) if (!b.has(ref)) out.push(`${w.nom} · ${quand(s.jour)} : retrait « ${s.titre} »`);
  const nouvelles = apres.decisions.filter((d) => !avant.decisions.some((x) => x.texte === d.texte));
  for (const d of nouvelles) out.push(`Ajustement : ${d.texte.length > 140 ? d.texte.slice(0, 137) + '…' : d.texte}`);
  return out.length ? out : ['Aucun changement de séance.'];
}

// « récupère ma semaine » : récupère et déchiffre le réalisé de la semaine (débriefs, check-ins, renfo, résumés .fit),
// écrit « Semaine_AAAA-MM-JJ.csv » dans le dossier du plan, et remplit « Fait ? », « Sensations », « Rotule »
// dans l'Excel du plan (copie de sauvegarde avant, rien d'autre n'est modifié).
// Option : --semaine AAAA-MM-JJ (n'importe quel jour de la semaine voulue)
import { copyFileSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { CHEMINS, type Coffre } from '../../src/lib/prive/coffre.ts';
import { DOSSIER, aujourdhui, dernierExcel, horodatage, lancer, ouvrirCoffre, titre } from './commun.ts';
import { COLONNES_SEANCES, colonnes, dateDe, norm, type PlanJson } from './excel-plan.ts';
import { Classeur, numVersCol } from './xlsx.ts';

interface SeanceRecue {
  id: string;
  date: string;
  type: string;
  prevu?: { ref?: string; titre?: string; type?: string; priorite?: string; duree_min?: number; km?: number; dplus?: number };
  fait: boolean;
  realise?: { sport?: string; duree_min?: number; km?: number; dplus?: number; dmoins?: number; fc_moy?: number; fc_max?: number; minutes_par_zone?: number[] };
  ressentis?: { plaisir?: number; fatigue?: number; flemme?: number; moral?: number; rpe?: number; sensations?: number };
  rotule?: number;
  renfo?: { nom: string; reps?: string; chargeKg?: number }[];
  note?: string;
}
interface CheckinRecu {
  date: string;
  sommeil?: { coucher?: string; lever?: string; qualite?: number };
  forme?: number;
  rotule?: number;
}

const jourIso = (d: string, n: number) => new Date(Date.parse(d + 'T12:00:00Z') + n * 86400000).toISOString().slice(0, 10);
const lundiDe = (d: string) => jourIso(d, -((new Date(d + 'T12:00:00Z').getUTCDay() + 6) % 7));
const JOURS = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'];
const nomJour = (d: string) => JOURS[new Date(d + 'T12:00:00Z').getUTCDay()];

/** Semaine visée : par défaut celle d'hier (lancé un lundi → la semaine qui vient de finir ; un dimanche → la semaine en cours). */
export function semaineVisee(args = process.argv.slice(2)): string {
  const i = args.indexOf('--semaine');
  const jour = i >= 0 && /^\d{4}-\d{2}-\d{2}$/.test(args[i + 1] ?? '') ? args[i + 1] : jourIso(aujourdhui(), -1);
  return lundiDe(jour);
}

export interface BilanSemaine {
  lundi: string;
  prevues: number;
  faites: number;
  sautees: number;
  km: number;
  dplus: number;
  sensations?: number;
  rotuleMax?: number;
  sommeil?: number;
  alertes: string[];
  csv: string;
  excel?: string;
  sauvegarde?: string;
  cellules: number;
}

const csvCellule = (v: unknown) => {
  if (v === undefined || v === null) return '';
  const s = typeof v === 'number' ? String(Math.round(v * 10) / 10).replace('.', ',') : String(v);
  return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const moyenne = (xs: (number | undefined)[]) => {
  const v = xs.filter((x): x is number => typeof x === 'number');
  return v.length ? Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 10) / 10 : undefined;
};

export async function recupererSemaine(coffre?: Coffre, lundi = semaineVisee()): Promise<BilanSemaine> {
  const dimanche = jourIso(lundi, 6);
  titre(`Récupère ma semaine (du ${lundi} au ${dimanche})`);
  const c = coffre ?? (await ouvrirCoffre());

  const dansLaSemaine = (nom: string) => nom.slice(0, 10) >= lundi && nom.slice(0, 10) <= dimanche;
  const seances: SeanceRecue[] = [];
  for (const e of (await c.depot.lister(CHEMINS.seances)).filter((e) => dansLaSemaine(e.name))) {
    const s = await c.lire<SeanceRecue>(e.path);
    if (s) seances.push(s);
  }
  const checkins = new Map<string, CheckinRecu>();
  for (const e of (await c.depot.lister(CHEMINS.checkins)).filter((e) => dansLaSemaine(e.name))) {
    const x = await c.lire<CheckinRecu>(e.path);
    if (x) checkins.set(x.date, x);
  }
  console.log(`${seances.length} séance(s) et ${checkins.size} check-in(s) reçus de l'appli.`);

  // Prévu : séances du plan sur la semaine (le dernier plan envoyé)
  const plan = await c.lire<PlanJson>(CHEMINS.plan);
  const prevues = (plan?.semaines ?? []).flatMap((w) => w.seances).filter((s) => s.jour >= lundi && s.jour <= dimanche && s.type !== 'repos');
  const parRef = new Map(seances.filter((s) => s.prevu?.ref).map((s) => [s.prevu!.ref!, s]));
  const lignes: { date: string; prevu?: (typeof prevues)[number]; recu?: SeanceRecue }[] = prevues.map((p) => ({ date: p.jour, prevu: p, recu: parRef.get(p.ref) }));
  for (const s of seances) if (!s.prevu?.ref || !prevues.some((p) => p.ref === s.prevu!.ref)) lignes.push({ date: s.date, recu: s });
  lignes.sort((a, b) => a.date.localeCompare(b.date));

  // ---------- CSV ----------
  const entetes = ['Date', 'Jour', 'Séance prévue', 'Type', 'Priorité', 'Durée prévue (min)', 'km prévus', 'D+ prévu (m)', 'Fait ?', 'Durée réelle (min)', 'km réels', 'D+ réel (m)', 'D− réel (m)', 'FC moy.', 'FC max', 'Sensations (1–5)', 'Plaisir (0–10)', 'Fatigue (0–10)', 'Flemme (0–10)', 'Moral (0–10)', 'RPE (1–10)', 'Rotule (0–10)', 'Renfo (charges)', 'Coucher', 'Lever', 'Sommeil (1–5)', 'Note'];
  const rows = lignes.map(({ date, prevu, recu }) => {
    const ci = checkins.get(date);
    return [
      date,
      nomJour(date),
      prevu?.titre ?? recu?.prevu?.titre ?? '(hors plan)',
      prevu?.type ?? recu?.type,
      prevu?.priorite,
      prevu?.duree_min,
      prevu?.km,
      prevu?.dplus,
      recu ? (recu.fait ? 'Oui' : 'Non') : '',
      recu?.realise?.duree_min,
      recu?.realise?.km,
      recu?.realise?.dplus,
      recu?.realise?.dmoins,
      recu?.realise?.fc_moy,
      recu?.realise?.fc_max,
      recu?.ressentis?.sensations,
      recu?.ressentis?.plaisir,
      recu?.ressentis?.fatigue,
      recu?.ressentis?.flemme,
      recu?.ressentis?.moral,
      recu?.ressentis?.rpe,
      recu?.rotule ?? ci?.rotule,
      recu?.renfo?.map((r) => `${r.nom} ${r.reps ?? ''}${r.chargeKg !== undefined ? ` @ ${String(r.chargeKg).replace('.', ',')} kg` : ''}`.trim()).join(' | '),
      ci?.sommeil?.coucher,
      ci?.sommeil?.lever,
      ci?.sommeil?.qualite,
      recu?.note,
    ].map(csvCellule);
  });
  // jours avec check-in mais sans séance : une ligne pour garder le sommeil
  for (const [date, ci] of checkins)
    if (!lignes.some((l) => l.date === date)) rows.push([date, nomJour(date), '(repos)', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', ci.rotule, '', ci.sommeil?.coucher, ci.sommeil?.lever, ci.sommeil?.qualite, ''].map(csvCellule));
  rows.sort((a, b) => a[0].localeCompare(b[0]));
  const csv = join(DOSSIER, `Semaine_${lundi}.csv`);
  writeFileSync(csv, '﻿' + [entetes.map(csvCellule), ...rows].map((r) => r.join(';')).join('\r\n') + '\r\n');
  console.log(`✓ ${basename(csv)} écrit dans le dossier du plan.`);

  // ---------- Excel : Fait ? / Sensations / Rotule ----------
  let excel: string | undefined;
  let sauvegarde: string | undefined;
  let cellules = 0;
  try {
    excel = dernierExcel();
    const wb = await Classeur.ouvrir(readFileSync(excel));
    const ws = wb.feuille(/^seances/);
    const ent = ws && colonnes(ws, COLONNES_SEANCES);
    if (!ws || !ent?.cols.date || !ent.cols.seance) throw new Error('onglet « Séances » ou colonnes Date / Séance introuvables');
    const valeurs: Record<string, string | number> = {};
    const deja = new Set<number>();
    for (const { prevu, recu } of lignes) {
      if (!recu) continue;
      const ref = prevu?.ref ?? recu.prevu?.ref;
      const [d, titreRef] = (ref ?? `${recu.date}|${recu.prevu?.titre ?? ''}`).split('|');
      const titreSans = (titreRef ?? '').replace(/#\d+$/, '');
      let ligne: number | undefined;
      for (let r = ent.ligne + 1; r <= ws.nbLignes && !ligne; r++)
        if (!deja.has(r) && dateDe(ws.val(ent.cols.date, r)) === d && norm(ws.val(ent.cols.seance, r)) === norm(titreSans)) ligne = r;
      if (!ligne) {
        console.log(`  ⚠ ${recu.date} « ${titreSans || recu.type} » : pas de ligne correspondante dans l'Excel (non rempli).`);
        continue;
      }
      deja.add(ligne);
      const cell = (k: 'fait' | 'sensations' | 'rotule') => (ent.cols[k] ? `${numVersCol(ent.cols[k])}${ligne}` : undefined);
      const set = (k: 'fait' | 'sensations' | 'rotule', v: string | number | undefined) => {
        const ref = cell(k);
        if (ref && v !== undefined) valeurs[ref] = v;
      };
      set('fait', recu.fait ? 'Oui' : 'Non');
      if (recu.fait) set('sensations', recu.ressentis?.sensations);
      set('rotule', recu.rotule);
    }
    cellules = Object.keys(valeurs).length;
    if (cellules) {
      sauvegarde = excel.replace(/\.xlsx$/i, ` sauvegarde ${horodatage().replace(/[: ]/g, '-')}.xlsx`);
      copyFileSync(excel, sauvegarde);
      await wb.ecrire(ws, valeurs);
      writeFileSync(excel, await wb.enregistrer());
      console.log(`✓ ${basename(excel)} : ${cellules} cellule(s) remplie(s) (Fait ? / Sensations / Rotule). Sauvegarde : ${basename(sauvegarde)}`);
    } else console.log('Rien à remplir dans l’Excel.');
  } catch (e) {
    console.log(`⚠ Excel non rempli : ${e instanceof Error ? e.message : e}`);
  }

  // ---------- Bilan ----------
  const faites = seances.filter((s) => s.fait);
  const pied = (t?: string) => /running|rando|course/i.test(t ?? '');
  const rot = [...seances.map((s) => s.rotule), ...[...checkins.values()].map((c) => c.rotule)].filter((x): x is number => typeof x === 'number');
  const bilan: BilanSemaine = {
    lundi,
    prevues: prevues.length,
    faites: faites.length,
    sautees: seances.filter((s) => !s.fait).length,
    km: Math.round(faites.filter((s) => pied(s.type)).reduce((t, s) => t + (s.realise?.km ?? 0), 0) * 10) / 10,
    dplus: faites.filter((s) => pied(s.type)).reduce((t, s) => t + (s.realise?.dplus ?? 0), 0),
    sensations: moyenne(faites.map((s) => s.ressentis?.sensations)),
    rotuleMax: rot.length ? Math.max(...rot) : undefined,
    sommeil: moyenne([...checkins.values()].map((c) => c.sommeil?.qualite)),
    alertes: [],
    csv,
    excel,
    sauvegarde,
    cellules,
  };
  if ((bilan.rotuleMax ?? 0) >= 3) bilan.alertes.push(`Rotule à ${bilan.rotuleMax}/10 (seuil d'alerte : 3)`);
  if ((bilan.sensations ?? 5) <= 2) bilan.alertes.push(`Sensations basses (${bilan.sensations}/5)`);
  if ((bilan.sommeil ?? 5) <= 2) bilan.alertes.push(`Sommeil faible (${bilan.sommeil}/5)`);
  afficherBilan(bilan);
  return bilan;
}

export function afficherBilan(b: BilanSemaine) {
  console.log(`\nSemaine du ${b.lundi} : ${b.faites} séance(s) faite(s) sur ${b.prevues} prévue(s)${b.sautees ? `, ${b.sautees} sautée(s)` : ''}.`);
  console.log(`À pied : ${String(b.km).replace('.', ',')} km, ${b.dplus} m D+.`);
  console.log(`Sensations moyennes : ${b.sensations ?? '—'}/5 · rotule max : ${b.rotuleMax ?? '—'}/10 · sommeil moyen : ${b.sommeil ?? '—'}/5.`);
  console.log(b.alertes.length ? `Signal : ALERTE — ${b.alertes.join(' ; ')}` : 'Signal : OK');
}

if (import.meta.url === `file://${process.argv[1]}`) await lancer(async () => void (await recupererSemaine()));

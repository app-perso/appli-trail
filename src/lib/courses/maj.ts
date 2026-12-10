// Mise à jour de « mes courses » à partir d'un fichier privé (format appli-trail-courses) : ajout, modification,
// suppression, résultats et objectifs. Le fichier reste sur le téléphone (il contient des données personnelles).
// Format documenté dans COURSES_FORMAT.md.
import { db, newId } from '../../db/db';
import type { Race } from '../../db/types';
import { normaliser } from './fiches';

export const FORMAT_COURSES = 'appli-trail-courses';

export interface LigneCourse {
  nom: string;
  /** Nom actuel dans l'appli, si la course change de nom */
  ancien_nom?: string;
  court?: string;
  date?: string;
  date_texte?: string;
  distance_km?: number;
  dplus?: number;
  dmoins?: number;
  statut?: 'faite' | 'a-venir';
  resultat?: string;
  objectif?: string;
  principale?: boolean;
  fiche?: string;
  notes?: string;
  supprimer?: boolean;
}

export type OpCourse =
  | { kind: 'ajout'; apres: Race }
  | { kind: 'modif'; avant: Race; apres: Race; changements: string[] }
  | { kind: 'suppr'; avant: Race };

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const HM = /^\d{1,2}[:h]\d{2}$/;
const hm = (v: string) => v.replace('h', ':');

/** Lit le fichier et calcule ce qui changerait (rien n'est écrit). */
export async function lireMiseAJour(texte: string): Promise<{ ops: OpCourse[]; erreurs: string[] }> {
  let raw: Record<string, unknown>;
  try {
    raw = JSON.parse(texte);
  } catch (e) {
    return { ops: [], erreurs: [`Ce fichier n'est pas un JSON valide (${(e as Error).message}).`] };
  }
  const erreurs: string[] = [];
  if (raw.format !== FORMAT_COURSES) erreurs.push(`« format » doit valoir "${FORMAT_COURSES}".`);
  if (!Array.isArray(raw.courses)) return { ops: [], erreurs: [...erreurs, '« courses » doit être une liste.'] };

  const existantes = await db.races.toArray();
  const trouver = (nom: string) => existantes.find((r) => [r.name, r.shortName].map(normaliser).includes(normaliser(nom)));
  const ops: OpCourse[] = [];

  (raw.courses as LigneCourse[]).forEach((l, i) => {
    const ou = `courses[${i}]`;
    if (!l || typeof l.nom !== 'string' || !l.nom.trim()) return void erreurs.push(`${ou} : « nom » est obligatoire.`);
    if (l.date !== undefined && !ISO.test(l.date)) return void erreurs.push(`${ou} (${l.nom}) : « date » au format AAAA-MM-JJ.`);
    for (const k of ['resultat', 'objectif'] as const) if (l[k] !== undefined && !HM.test(String(l[k]))) return void erreurs.push(`${ou} (${l.nom}) : « ${k} » au format h:mm (ex. 8:30).`);
    for (const k of ['distance_km', 'dplus', 'dmoins'] as const) if (l[k] !== undefined && !(typeof l[k] === 'number' && (l[k] as number) >= 0)) return void erreurs.push(`${ou} (${l.nom}) : « ${k} » doit être un nombre positif.`);
    if (l.statut !== undefined && l.statut !== 'faite' && l.statut !== 'a-venir') return void erreurs.push(`${ou} (${l.nom}) : « statut » vaut "faite" ou "a-venir".`);

    const avant = trouver(l.ancien_nom ?? l.nom) ?? (l.ancien_nom ? trouver(l.nom) : undefined);
    if (l.supprimer) {
      if (!avant) return void erreurs.push(`${ou} : « ${l.nom} » à supprimer, mais elle n'existe pas dans l'appli.`);
      return void ops.push({ kind: 'suppr', avant });
    }
    const patch: Partial<Race> = {};
    if (l.ancien_nom || !avant) patch.name = l.nom.trim();
    if (l.court) patch.shortName = l.court;
    if (l.date) patch.date = l.date;
    if (l.date_texte !== undefined) patch.dateTexte = l.date_texte || undefined;
    if (l.distance_km !== undefined) patch.distanceKm = l.distance_km;
    if (l.dplus !== undefined) patch.elevationGain = l.dplus;
    if (l.dmoins !== undefined) patch.elevationLoss = l.dmoins;
    if (l.statut) patch.status = l.statut === 'faite' ? 'done' : 'planned';
    if (l.resultat) patch.resultTime = hm(l.resultat);
    if (l.objectif) patch.goalTime = hm(l.objectif);
    if (l.principale !== undefined) patch.isMain = l.principale;
    if (l.fiche) patch.fiche = l.fiche;
    if (l.notes !== undefined) patch.notes = l.notes || undefined;

    if (!avant) {
      if (!l.date) return void erreurs.push(`${ou} (${l.nom}) : nouvelle course, la « date » est obligatoire (même approximative, avec date_texte).`);
      const apres: Race = {
        id: newId(),
        name: l.nom.trim(),
        shortName: l.court ?? l.nom.split(/[·–(-]/)[0].trim(),
        date: l.date,
        distanceKm: l.distance_km ?? 0,
        elevationGain: l.dplus ?? 0,
        status: 'planned',
        ...patch,
      };
      return void ops.push({ kind: 'ajout', apres });
    }
    const apres: Race = { ...avant, ...patch };
    const changements: string[] = [];
    const diff = (label: string, a: unknown, b: unknown) => {
      if (a !== b) changements.push(`${label} : ${a === undefined || a === '' ? '—' : String(a)} → ${b === undefined || b === '' ? '—' : String(b)}`);
    };
    diff('Nom', avant.name, apres.name);
    diff('Date', avant.dateTexte ?? avant.date, apres.dateTexte ?? apres.date);
    diff('Distance (km)', avant.distanceKm, apres.distanceKm);
    diff('D+ (m)', avant.elevationGain, apres.elevationGain);
    diff('Statut', avant.status === 'done' ? 'faite' : 'à venir', apres.status === 'done' ? 'faite' : 'à venir');
    diff('Résultat', avant.resultTime, apres.resultTime);
    diff('Objectif', avant.goalTime, apres.goalTime);
    diff('Objectif principal', avant.isMain ? 'oui' : 'non', apres.isMain ? 'oui' : 'non');
    if (changements.length) ops.push({ kind: 'modif', avant, apres, changements });
  });

  // Un seul objectif principal : celui du fichier remplace l'ancien
  const principale = ops.find((o) => o.kind !== 'suppr' && o.apres.isMain && (o.kind === 'ajout' || !o.avant.isMain));
  if (principale && principale.kind !== 'suppr') {
    for (const r of existantes.filter((x) => x.isMain && x.id !== principale.apres.id)) {
      const op = ops.find((o) => o.kind !== 'ajout' && o.avant.id === r.id);
      if (op?.kind === 'suppr') continue;
      if (op?.kind === 'modif') {
        if (op.apres.isMain) {
          op.apres.isMain = false;
          op.changements = [...op.changements.filter((c) => !c.startsWith('Objectif principal')), 'Objectif principal : oui → non'];
        }
      } else ops.push({ kind: 'modif', avant: r, apres: { ...r, isMain: false }, changements: ['Objectif principal : oui → non'] });
    }
  }
  return { ops, erreurs };
}

export async function appliquerMiseAJour(ops: OpCourse[]): Promise<void> {
  await db.transaction('rw', db.races, async () => {
    for (const o of ops) {
      if (o.kind === 'suppr') await db.races.delete(o.avant.id);
      else await db.races.put(o.apres);
    }
  });
}

// Analyse d'une séance de qualité avec la base : rôles des tours, indicateurs et comparaison
// avec les séances analysées avant (même titre de préférence, sinon même format d'effort).
import { db } from '../db/db';
import type { Activity, PlannedSession } from '../db/types';
import { analyser, associer, comparer, effortsPrevus, type Analyse, type Association, type Precedente } from './qualite';

/** Séances déjà analysées avant cette date. */
export async function precedentes(avant: string): Promise<Precedente[]> {
  const acts = (await db.activities.where('date').below(avant).toArray()).filter((x) => x.tours?.length && x.roles?.length);
  const out: Precedente[] = [];
  for (const x of acts) {
    const s = x.plannedSessionId ? await db.plannedSessions.get(x.plannedSessionId) : undefined;
    const an = analyser(x.tours!, x.roles!, effortsPrevus(s));
    if (an) out.push({ date: x.date, titre: s?.title, analyse: an });
  }
  return out;
}

/** Rôles (corrigés à la main, sinon automatiques) et analyse, sans comparaison. */
export function analyseDe(a: Activity, s?: PlannedSession): { asso: Association; roles: Activity['roles']; analyse?: Analyse } | undefined {
  if (!a.tours?.length) return undefined;
  const prevus = effortsPrevus(s);
  const asso = associer(a.tours, prevus);
  const roles = a.roles?.length === a.tours.length ? a.roles : asso.roles;
  return { asso, roles, analyse: analyser(a.tours, roles, prevus) };
}

/** Analyse complète (avec comparaison), pour l'export. */
export async function analyseComplete(a: Activity, s?: PlannedSession) {
  const r = analyseDe(a, s);
  if (r?.analyse) r.analyse.comparaison = comparer(r.analyse, a.date, s?.title, await precedentes(a.date));
  return r;
}

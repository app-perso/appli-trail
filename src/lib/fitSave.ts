// Enregistrement d'une séance importée (.fit ou historique Suunto) : seulement le résumé de la séance.
import { db, newId } from '../db/db';
import type { Activity, Feelings, PainEntry, PlannedSession, Source } from '../db/types';
import type { FitSummary } from './fit';
import { addDays, mondayOf } from './dates';
import { associer, effortsPrevus } from './qualite';

/** Séance déjà importée avec la même date et heure de départ (à 2 min près). */
export async function findDuplicate(s: Pick<FitSummary, 'date' | 'time' | 'startAt'>): Promise<Activity | undefined> {
  const sameDay = await db.activities.where('date').equals(s.date).toArray();
  const t = new Date(s.startAt).getTime();
  return sameDay.find((a) => (a.startAt && Math.abs(new Date(a.startAt).getTime() - t) <= 120_000) || (a.startTime && a.startTime === s.time));
}

/** Séances prévues ce jour-là auxquelles rattacher l'import (hors repos). */
export async function candidateSessions(date: string): Promise<{ session: PlannedSession; activity?: Activity }[]> {
  const sessions = (await db.plannedSessions.where('date').equals(date).toArray()).filter((s) => s.type !== 'Repos');
  const acts = await db.activities.where('date').equals(date).toArray();
  return sessions.map((session) => ({ session, activity: acts.find((a) => a.plannedSessionId === session.id) }));
}

/** Séances pas encore faites des jours proches (même semaine, ±6 jours) : « j'ai fait la séance de demain aujourd'hui ». */
export async function otherCandidates(date: string): Promise<PlannedSession[]> {
  const from = addDays(date, -6);
  const to = addDays(date, 6);
  const mon = mondayOf(date);
  const sun = addDays(mon, 6);
  const sessions = (await db.plannedSessions.where('date').between(from, to, true, true).toArray()).filter(
    (s) => s.type !== 'Repos' && s.date !== date && ((s.date >= mon && s.date <= sun) || (s.date > date && s.date <= addDays(date, 2))),
  );
  const acts = await db.activities.where('date').between(from, to, true, true).toArray();
  const done = new Set(acts.map((a) => a.plannedSessionId));
  return sessions.filter((s) => !done.has(s.id)).sort((a, b) => Math.abs(+new Date(a.date) - +new Date(date)) - Math.abs(+new Date(b.date) - +new Date(date)) || a.date.localeCompare(b.date));
}

export interface Debrief {
  feelings: Partial<Feelings>;
  rpe?: number;
  pains: PainEntry[];
  note?: string;
}

/**
 * sessionId : séance prévue à laquelle rattacher (null = séance non prévue → créée dans le plan).
 * replaceId : séance réalisée existante à remplacer (doublon ou débrief déjà fait).
 */
export async function saveImported(s: FitSummary, sessionId: string | null, debrief: Debrief, replaceId?: string, source: Source = 'fit'): Promise<{ activityId: string; sessionId: string }> {
  return db.transaction('rw', db.plannedSessions, db.activities, db.tracks, async () => {
    let sid = sessionId;
    if (!sid) {
      sid = newId();
      await db.plannedSessions.add({
        id: sid,
        date: s.date,
        week: '',
        phase: '',
        type: s.type,
        isKey: false,
        title: `${s.kindLabel} ${String(Math.round(s.distanceKm * 10) / 10).replace('.', ',')} km (non prévue)`,
        durationMin: Math.round(s.durationMin),
        distanceKm: s.distanceKm,
        elevationGain: s.elevationGain,
        source,
      });
    }
    // Une seule réalisation par séance prévue : on remplace celle qui existe
    const existing = replaceId ? await db.activities.get(replaceId) : await db.activities.where('plannedSessionId').equals(sid).first();
    const id = existing?.id ?? newId();
    if (existing && existing.plannedSessionId !== sid) {
      // doublon rattaché à une autre séance : on le retire de là-bas
      await db.activities.delete(existing.id);
    }
    // En cas de mise à jour, une valeur absente du nouveau fichier ne doit pas effacer l'ancienne
    const keep = <T,>(v: T | undefined, k: keyof Activity) => (v !== undefined ? v : (existing?.[k] as T | undefined));
    const a: Activity = {
      id,
      plannedSessionId: sid,
      date: s.date,
      type: s.type,
      durationMin: s.durationMin,
      elapsedMin: keep(s.elapsedMin, 'elapsedMin'),
      distanceKm: s.distanceKm,
      elevationGain: s.elevationGain,
      elevationLoss: s.elevationLoss,
      hrAvg: keep(s.hrAvg, 'hrAvg'),
      hrMax: keep(s.hrMax, 'hrMax'),
      zones: keep(s.zones, 'zones'),
      feelings: debrief.feelings,
      pains: debrief.pains,
      rpe: debrief.rpe,
      note: debrief.note,
      source,
      startAt: s.startAt,
      startTime: s.time,
      subSport: s.subSport ?? s.kindLabel.toLowerCase(),
      vo2max: keep(s.vo2max, 'vo2max'),
      recoveryHours: keep(s.recoveryHours, 'recoveryHours'),
      trainingEffect: keep(s.trainingEffect, 'trainingEffect'),
      vamUp: keep(s.vamUp, 'vamUp'),
      vamDown: keep(s.vamDown, 'vamDown'),
      tours: s.tours ? (s.tours.length ? s.tours : undefined) : existing?.tours,
      sansTours: s.tours ? !s.tours.length || undefined : existing?.sansTours,
      roles: s.tours ? undefined : existing?.roles,
      rolesManuels: s.tours ? undefined : existing?.rolesManuels,
    };
    // Tours : découpage automatique selon la séance prévue (échauffement, efforts, récups, calme)
    if (a.tours?.length && !a.rolesManuels) {
      const prevue = await db.plannedSessions.get(sid);
      a.roles = associer(a.tours, effortsPrevus(prevue)).roles;
    }
    await db.activities.put(a);
    // Confidentialité : du .fit on ne garde QUE le résumé et les tours (chiffres), jamais de trace ni de position GPS
    return { activityId: id, sessionId: sid };
  });
}

// Base de données locale (IndexedDB via Dexie). Rien ne quitte le téléphone.
import Dexie, { type EntityTable } from 'dexie';
import type { PriveEnvoi, PriveEnregistrement } from '../lib/prive/types';
import type { Activity, CheckIn, CoachDecision, JournalEntry, PlannedSession, PlanVersion, Race, Route, Settings, Sleep, Track } from './types';
import { seedRaces, seedRoutes } from './seed';
import { karvonenZones } from '../lib/calc';

export const db = new Dexie('appli-trail') as Dexie & {
  races: EntityTable<Race, 'id'>;
  plannedSessions: EntityTable<PlannedSession, 'id'>;
  activities: EntityTable<Activity, 'id'>;
  checkIns: EntityTable<CheckIn, 'id'>;
  routes: EntityTable<Route, 'id'>;
  settings: EntityTable<Settings, 'id'>;
  coachDecisions: EntityTable<CoachDecision, 'id'>;
  tracks: EntityTable<Track, 'id'>;
  sleeps: EntityTable<Sleep, 'id'>;
  planVersions: EntityTable<PlanVersion, 'id'>;
  journal: EntityTable<JournalEntry, 'id'>;
  prive: EntityTable<PriveEnregistrement, 'id'>;
  envois: EntityTable<PriveEnvoi, 'id'>;
};

db.version(1).stores({
  races: 'id, date, status',
  plannedSessions: 'id, date, week, type',
  activities: 'id, date, plannedSessionId, type',
  checkIns: 'id, &date',
  routes: 'id, location',
  settings: 'id',
});
// Version 2 : mémoire du coach (décisions sur les adaptations proposées)
db.version(2).stores({
  coachDecisions: 'id, decidedAt',
});
// Version 3 : traces des séances importées (.fit) et nuits de sommeil (historique Suunto)
db.version(3).stores({
  tracks: 'id',
  sleeps: 'id, date',
});
// Version 4 : plan piloté par fichier (versions importées) et journal du coach
db.version(4).stores({
  planVersions: 'id, importedAt',
  journal: 'id, date',
});

// Version 5 : synchronisation chiffrée avec le dépôt privé (configuration + file d'attente des envois)
db.version(5).stores({
  prive: 'id',
  envois: 'id, ajouteLe',
});

export const DEFAULT_SETTINGS: Settings = {
  id: 'main',
  hrRest: 65,
  hrMax: 198,
  zones: karvonenZones(65, 198),
  theme: 'auto',
};

// Au tout premier lancement : on remplit les courses, les parcours et les réglages par défaut.
db.on('populate', async (tx) => {
  await tx.table('races').bulkAdd(seedRaces());
  await tx.table('routes').bulkAdd(seedRoutes());
  await tx.table('settings').add(DEFAULT_SETTINGS);
});

export async function getSettings(): Promise<Settings> {
  return (await db.settings.get('main')) ?? DEFAULT_SETTINGS;
}

export async function updateSettings(patch: Partial<Omit<Settings, 'id'>>): Promise<void> {
  const current = await getSettings();
  await db.settings.put({ ...current, ...patch, id: 'main' });
}

export const newId = () => crypto.randomUUID();

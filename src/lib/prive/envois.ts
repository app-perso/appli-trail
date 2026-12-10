// Réalisé et ressentis : appli → dépôt privé. Chaque débrief, check-in, renfo ou résumé .fit enregistré
// sur le téléphone est mis en file d'attente, puis envoyé chiffré (un fichier par séance / par jour).
// Hors connexion, la file attend et part à la prochaine synchro (ouverture, retour du réseau).
import { db } from '../../db/db';
import type { Activity, CheckIn, PlannedSession } from '../../db/types';
import { addDays, todayISO } from '../dates';
import { lireEtat, surSynchro, synchroniser } from './appli';
import { CHEMINS, type Coffre } from './coffre';
import type { PriveEnvoi } from './types';

/** On n'envoie que le récent : un import d'historique ne déclenche pas des centaines d'envois. */
const JOURS_MAX = 21;
const recent = (date?: string) => !!date && date >= addDays(todayISO(), -JOURS_MAX);

let enAttente: PriveEnvoi[] = [];
let minuterie: ReturnType<typeof setTimeout> | undefined;
function planifier(type: PriveEnvoi['type'], ref: string) {
  enAttente.push({ id: `${type}:${ref}`, type, ref, ajouteLe: new Date().toISOString() });
  clearTimeout(minuterie);
  // hors de la transaction en cours, et regroupé
  minuterie = setTimeout(async () => {
    const lot = enAttente;
    enAttente = [];
    await db.envois.bulkPut(lot);
    if (!(await db.prive.get('config'))) return;
    // si une synchro tournait déjà, on relance une fois à la fin pour ces nouveaux envois
    await synchroniser();
    if ((await db.envois.count()) && !(await lireEtat()).erreur) void synchroniser();
  }, 1500);
}

db.activities.hook('creating', (_pk, a) => void (recent(a.date) && planifier('seance', a.id)));
db.activities.hook('updating', (mods, pk, a) => void (recent((mods as Partial<Activity>).date ?? a.date) && planifier('seance', String(pk))));
db.activities.hook('deleting', (pk, a) => void (recent(a?.date) && planifier('seance', `${String(pk)}@${a.date}`)));
db.checkIns.hook('creating', (_pk, c) => void (recent(c.date) && planifier('checkin', c.date)));
db.checkIns.hook('updating', (mods, _pk, c) => void (recent((mods as Partial<CheckIn>).date ?? c.date) && planifier('checkin', (mods as Partial<CheckIn>).date ?? c.date)));

const maxGenou = (pains: { zone: string; score: number }[] = []) => {
  const g = pains.filter((p) => /genou/i.test(p.zone)).map((p) => p.score);
  return g.length ? Math.max(...g) : undefined;
};

/** Contenu envoyé pour une séance : prévu vs réalisé, ressentis. Jamais de GPS, de trace ni de capture d'écran. */
export function resumeSeance(a: Activity, s?: PlannedSession) {
  const zonesMin = a.zones && a.durationMin ? a.zones.map((z) => Math.round(z * a.durationMin * 10) / 10) : undefined;
  return {
    format: 'appli-trail-seance',
    id: a.id,
    date: a.date,
    type: a.type,
    prevu: s ? { ref: s.ref, titre: s.title, type: s.type, priorite: s.priority, duree_min: s.durationMin, km: s.distanceKm, dplus: s.elevationGain, dmoins: s.elevationLoss } : undefined,
    fait: !a.skipped,
    realise: a.skipped
      ? undefined
      : {
          sport: a.subSport,
          duree_min: a.durationMin || undefined,
          km: a.distanceKm || undefined,
          dplus: a.elevationGain || undefined,
          dmoins: a.elevationLoss || undefined,
          fc_moy: a.hrAvg,
          fc_max: a.hrMax,
          minutes_par_zone: zonesMin,
          source: a.source,
        },
    ressentis: { ...a.feelings, rpe: a.rpe, sensations: a.sensations },
    rotule: a.rotule ?? maxGenou(a.pains),
    douleurs: a.pains,
    renfo: a.renfo,
    note: a.note,
    envoyeLe: new Date().toISOString(),
  };
}

export function resumeCheckin(c: CheckIn) {
  return {
    format: 'appli-trail-checkin',
    date: c.date,
    sommeil: { coucher: c.bedTime, lever: c.wakeTime, qualite: c.sleepQuality },
    forme: c.forme,
    moral: c.moral,
    rotule: maxGenou(c.pains),
    douleurs: c.pains,
    envoyeLe: new Date().toISOString(),
  };
}

async function envoyer(coffre: Coffre, e: PriveEnvoi) {
  if (e.type === 'checkin') {
    const c = await db.checkIns.where('date').equals(e.ref).first();
    if (c) await coffre.ecrire(CHEMINS.checkin(c.date), resumeCheckin(c), `Check-in du ${c.date}`);
    return;
  }
  if (e.ref.includes('@')) {
    const [id, date] = e.ref.split('@');
    if (!(await db.activities.get(id))) await coffre.depot.supprimer(CHEMINS.seance(date, id), `Séance supprimée (${date})`);
    return;
  }
  const a = await db.activities.get(e.ref);
  if (!a) return;
  const s = a.plannedSessionId ? await db.plannedSessions.get(a.plannedSessionId) : undefined;
  await coffre.ecrire(CHEMINS.seance(a.date, a.id), resumeSeance(a, s), `Séance du ${a.date}${s ? ` : ${s.title}` : ''}`);
}

// Première étape de chaque synchro : vider la file (dans l'ordre). Une erreur stoppe et garde le reste.
surSynchro(async (coffre) => {
  for (const e of await db.envois.orderBy('ajouteLe').toArray()) {
    await envoyer(coffre, e);
    await db.envois.delete(e.id);
  }
});

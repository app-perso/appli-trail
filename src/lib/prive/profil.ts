// Profil personnel reçu du dépôt privé (profil/profil.json.enc) : courses avec objectifs et chronos,
// lieux de vie, noms des lieux de renfo, parcours, fréquences cardiaques, ravito testé.
// Rien de tout ça n'est dans le dépôt public : l'appli l'applique à chaque nouvelle version.
import { db, getSettings, updateSettings } from '../../db/db';
import type { Race, Route, RouteTag } from '../../db/types';
import { karvonenZones } from '../calc';
import { appliquerMiseAJour, lireMiseAJour, type LigneCourse } from '../courses/maj';
import { lireEtat, majEtat, surSynchro } from './appli';
import { CHEMINS } from './coffre';
import { appliquerNomsLieux } from './profilLocal';
import type { PriveFiche, PriveProfil } from './types';

export const FORMAT_PROFIL = 'appli-trail-profil';

export interface ParcoursPrive {
  id?: string;
  ville: string;
  nom: string;
  tag: RouteTag;
  distance_km: number;
  dplus: number;
  acces?: string;
  note?: string;
}

export interface ProfilFichier {
  format: typeof FORMAT_PROFIL;
  version: string;
  courses?: LigneCourse[];
  villes?: string[];
  lieuxRenfo?: PriveProfil['lieuxRenfo'];
  parcours?: ParcoursPrive[];
  fc?: { repos: number; max: number };
  nutrition?: string;
}

const PREFIXE_PARCOURS = 'profil:';
const slug = (t: string) =>
  t
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

/** Applique un profil déjà déchiffré. Exporté pour les tests. */
export async function appliquerProfil(p: ProfilFichier, gpx: (fiche: string) => Promise<string | null> = async () => null): Promise<string[]> {
  if (p.format !== FORMAT_PROFIL) throw new Error(`Profil : « format » doit valoir "${FORMAT_PROFIL}".`);
  const notes: string[] = [];

  if (p.courses?.length) {
    const { ops, erreurs } = await lireMiseAJour(JSON.stringify({ format: 'appli-trail-courses', courses: p.courses }));
    if (erreurs.length) notes.push(...erreurs);
    await appliquerMiseAJour(ops);
    // Tracés GPX des courses (chiffrés à part, car volumineux)
    for (const race of await db.races.toArray()) {
      if (!race.fiche || race.gpx) continue;
      const t = await gpx(race.fiche).catch(() => null);
      if (t) await db.races.update(race.id, { gpx: t } as Partial<Race>);
    }
  }

  if (p.parcours) {
    const nouveaux: Route[] = p.parcours.map((r) => ({
      id: PREFIXE_PARCOURS + (r.id ?? slug(`${r.ville}-${r.nom}`)),
      location: r.ville,
      name: r.nom,
      tag: r.tag,
      distanceKm: r.distance_km,
      elevationGain: r.dplus,
      access: r.acces,
      note: r.note,
    }));
    await db.transaction('rw', db.routes, async () => {
      // Parcours déjà venus du profil, ou mêmes parcours créés avant (même lieu et même nom)
      const meme = (a: Route, n: Route) => a.id === n.id || (a.location === n.location && a.name === n.name);
      const anciens = (await db.routes.toArray()).filter((a) => a.id.startsWith(PREFIXE_PARCOURS) || nouveaux.some((n) => meme(a, n)));
      // On garde un tracé GPX ajouté sur le téléphone
      for (const n of nouveaux) n.gpx = anciens.find((a) => meme(a, n) && a.gpx)?.gpx;
      await db.routes.bulkDelete(anciens.map((a) => a.id));
      await db.routes.bulkPut(nouveaux);
    });
  }

  if (p.fc && p.fc.repos > 20 && p.fc.max > p.fc.repos) {
    const s = await getSettings();
    if (s.hrRest !== p.fc.repos || s.hrMax !== p.fc.max) await updateSettings({ hrRest: p.fc.repos, hrMax: p.fc.max, zones: karvonenZones(p.fc.repos, p.fc.max) });
  }

  const local: PriveProfil = { id: 'profil', version: p.version, villes: p.villes, lieuxRenfo: p.lieuxRenfo, nutrition: p.nutrition };
  await db.prive.put(local);
  appliquerNomsLieux(local);
  return notes;
}

export interface FichesIndex {
  version: string;
  ids: string[];
}
export interface FicheFichier {
  fiche: PriveFiche['fiche'];
  images?: Record<string, string>;
}

/** Fiches officielles des courses (privées car elles disent quelles courses tu prépares). */
surSynchro(async (coffre) => {
  const index = await coffre.lire<FichesIndex>(CHEMINS.fichesIndex);
  if (!index) return;
  const etat = await lireEtat();
  if (etat.fichesVersion === index.version) return;
  const recues: PriveFiche[] = [];
  for (const id of index.ids) {
    const f = await coffre.lire<FicheFichier>(CHEMINS.fiche(id));
    if (f?.fiche?.id) recues.push({ id: `fiche:${f.fiche.id}`, fiche: f.fiche, images: f.images ?? {} });
  }
  await db.transaction('rw', db.prive, async () => {
    const anciennes = (await db.prive.where('id').startsWith('fiche:').primaryKeys()) as PriveFiche['id'][];
    await db.prive.bulkDelete(anciennes);
    await db.prive.bulkPut(recues);
  });
  await majEtat({ fichesVersion: index.version });
});

surSynchro(async (coffre) => {
  const p = await coffre.lire<ProfilFichier>(CHEMINS.profil);
  if (!p) return;
  const etat = await lireEtat();
  if (etat.profilVersion === p.version) return;
  const notes = await appliquerProfil(p, async (fiche) => (await coffre.lire<{ gpx: string }>(CHEMINS.gpx(fiche)))?.gpx ?? null);
  if (notes.length) console.warn('Profil :', notes);
  await majEtat({ profilVersion: p.version });
});

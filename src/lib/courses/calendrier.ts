// Calendrier des courses (src/data/courses/calendrier.json) : appliqué tout seul à l'ouverture de l'appli,
// une seule fois par version. Pour changer les courses, on modifie ce fichier et on change « version ».
import calendrier from '../../data/courses/calendrier.json';
import { getSettings, updateSettings } from '../../db/db';
import { appliquerMiseAJour, lireMiseAJour } from './maj';

let enCours: Promise<void> | undefined;

export function synchroniserCalendrier(): Promise<void> {
  enCours ??= (async () => {
    const s = await getSettings();
    if (s.coursesVersion === calendrier.version) return;
    const { ops, erreurs } = await lireMiseAJour(JSON.stringify(calendrier));
    if (erreurs.length) return console.warn('Calendrier des courses :', erreurs);
    await appliquerMiseAJour(ops);
    await updateSettings({ coursesVersion: calendrier.version });
  })();
  return enCours;
}

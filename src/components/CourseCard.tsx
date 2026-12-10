import { db } from '../db/db';
import { daysUntil, formatLongDate, todayISO } from '../lib/dates';
import { formatNumber } from '../lib/format';
import { computePrep } from '../lib/prep';
import { href } from '../lib/router';
import { useLive } from '../lib/useLive';
import { Montagnes } from './Decor';

/** Compte à rebours vers la course visée, avec l'avancée de la prépa figurée comme une montée vers le sommet. */
export function CourseCard() {
  const today = todayISO();
  const data = useLive(async () => {
    const [sessions, activities, races] = await Promise.all([db.plannedSessions.toArray(), db.activities.toArray(), db.races.toArray()]);
    const prep = computePrep(sessions, activities, races, today);
    const prochaine = races.filter((r) => r.status !== 'done' && r.date >= today).sort((a, b) => a.date.localeCompare(b.date))[0];
    return { prep, prochaine };
  }, [today]);
  if (!data) return null;
  const { prep, prochaine } = data;
  const cible = prep.target ?? prochaine;
  if (!cible) return null;
  const j = daysUntil(cible.date);
  const avance = prep.current >= 0 && prep.weeks.length ? (prep.current + 0.5) / prep.weeks.length : undefined;

  return (
    <a className="course-card" href={href('course', cible.id)} aria-label={`${cible.name} dans ${j} jours`}>
      <div className="cc-texte">
        <span className="cc-label">{prep.target ? 'Objectif de la prépa' : 'Prochaine course'}</span>
        <span className="cc-nom">{cible.name}</span>
        <span className="cc-info">
          {cible.dateTexte ?? formatLongDate(cible.date)}
          {cible.distanceKm ? ` · ${formatNumber(cible.distanceKm)} km` : ''}
          {cible.elevationGain ? ` · ${formatNumber(cible.elevationGain, 0)} m D+` : ''}
        </span>
        {prep.current >= 0 && (
          <span className="cc-prepa">
            Semaine {prep.current + 1} sur {prep.weeks.length}
            {prep.weeks[prep.current]?.phase ? ` · ${prep.weeks[prep.current].phase}` : ''}
          </span>
        )}
      </div>
      <div className="cc-j">
        <b>{j <= 0 ? 'Jour J' : j}</b>
        {j > 0 && <span>{j > 1 ? 'jours' : 'jour'}</span>}
      </div>
      <Montagnes progres={avance} hauteur={92} className="cc-montagnes" />
    </a>
  );
}

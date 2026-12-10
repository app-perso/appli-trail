import { db } from '../db/db';
import type { Activity, PlannedSession } from '../db/types';
import { addDays, todayISO, weekDays } from '../lib/dates';
import { couleurDe } from '../lib/nature';
import { href } from '../lib/router';
import { useLive } from '../lib/useLive';
import { IconCheck } from './Icons';

const LETTRES = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];

/**
 * Bande de la semaine (lundi → dimanche) : chaque jour, la couleur de sa séance, coché si elle est faite.
 * Toucher un jour ouvre sa séance.
 */
export function WeekStrip({ monday }: { monday: string }) {
  const today = todayISO();
  const data = useLive(async () => {
    const fin = addDays(monday, 6);
    const [sessions, acts] = await Promise.all([db.plannedSessions.where('date').between(monday, fin, true, true).toArray(), db.activities.where('date').between(monday, fin, true, true).toArray()]);
    return { sessions, acts };
  }, [monday]);
  if (!data) return <div className="week-strip" style={{ height: 74 }} />;

  return (
    <nav className="week-strip" aria-label="Séances de la semaine">
      {weekDays(monday).map((d, i) => {
        const jour = data.sessions.filter((s) => s.date === d && s.type !== 'Repos');
        const s: PlannedSession | undefined = jour[0];
        const a: Activity | undefined = s && data.acts.find((x) => x.plannedSessionId === s.id);
        const fait = !!a && !a.skipped;
        const saute = !!a?.skipped;
        const couleur = s ? couleurDe(s) : undefined;
        const num = Number(d.slice(8));
        const contenu = (
          <>
            <span className="ws-lettre">{LETTRES[i]}</span>
            <span className={`ws-jour${d === today ? ' auj' : ''}`}>{num}</span>
            <span
              className={`ws-marque${fait ? ' fait' : ''}${saute ? ' saute' : ''}${!s ? ' vide' : ''}`}
              style={couleur ? ({ ['--c' as string]: couleur } as React.CSSProperties) : undefined}
              aria-hidden="true"
            >
              {fait && <IconCheck size={10} />}
            </span>
          </>
        );
        const label = `${LETTRES[i]} ${num}${s ? ` : ${s.title}${fait ? ', faite' : saute ? ', sautée' : ''}` : ' : repos'}`;
        return s ? (
          <a key={d} className="ws-col" href={href('seance', s.id)} aria-label={label}>
            {contenu}
          </a>
        ) : (
          <span key={d} className="ws-col" aria-label={label}>
            {contenu}
          </span>
        );
      })}
    </nav>
  );
}

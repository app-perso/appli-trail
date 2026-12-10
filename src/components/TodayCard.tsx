import { useState } from 'react';
import { db } from '../db/db';
import type { PlannedSession } from '../db/types';
import { useLive } from '../lib/useLive';
import { addDays, formatDayShort, todayISO } from '../lib/dates';
import { formatDuration, formatNumber } from '../lib/format';
import { NATURE, natureDe } from '../lib/nature';
import { href } from '../lib/router';
import { useProposals } from '../lib/useProposals';
import { SESSION_LOOK } from './SessionIcon';
import { CoachTip } from './CoachTip';
import { MoveSheet } from './MoveSheet';
import { Topo } from './Decor';
import { JaugeZones } from './Intensite';

/**
 * La séance du jour en grand, dans la couleur de sa nature, avec UNE action principale.
 * Une fois faite (ou un jour de repos) : la prochaine séance.
 */
export function TodayCard() {
  const today = todayISO();
  const tips = useProposals();
  const [decaler, setDecaler] = useState<PlannedSession | null>(null);
  const data = useLive(async () => {
    const sessions = await db.plannedSessions.where('date').between(today, addDays(today, 60), true, true).sortBy('date');
    const acts = new Set((await db.activities.where('date').between(today, addDays(today, 60), true, true).toArray()).map((a) => a.plannedSessionId));
    const duJour = sessions.filter((s) => s.date === today);
    const todo = duJour.filter((s) => s.type !== 'Repos' && !acts.has(s.id));
    const next = sessions.find((s) => s.date > today && s.type !== 'Repos' && !acts.has(s.id));
    return { todo, next, repos: duJour.length > 0 && duJour.every((s) => s.type === 'Repos') };
  }, [today]);
  if (!data) return <section className="hero-seance squelette" />;
  const { todo, next, repos } = data;

  const s = todo[0] ?? next;
  if (!s)
    return (
      <section className="card today-card">
        <span className="today-label">Aujourd’hui</span>
        <span className="today-title">Rien de prévu</span>
        <a className="link-btn" href={href('semaine')} style={{ alignSelf: 'flex-start', textDecoration: 'none' }}>
          Ouvrir mon plan
        </a>
      </section>
    );

  const estDuJour = s.date === today;
  const nature = natureDe(s);
  const { couleur, label: natureLabel } = NATURE[nature];
  const { dow, day } = formatDayShort(s.date);
  const quand = estDuJour ? (todo.length > 1 ? `Séance 1 sur ${todo.length}` : 'Séance du jour') : s.date === addDays(today, 1) ? 'Demain' : `${dow} ${day}`;
  const chips = [s.durationMin ? formatDuration(s.durationMin) : null, s.distanceKm ? `${formatNumber(s.distanceKm)} km` : null, s.elevationGain ? `${formatNumber(s.elevationGain, 0)} m D+` : null].filter(Boolean) as string[];
  const tip = tips?.bySession.get(s.id);

  return (
    <>
      {repos && !estDuJour && (
        <div className="repos-du-jour">
          <b>Repos aujourd’hui</b>
          <span className="small muted">La récupération fait partie de l’entraînement.</span>
        </div>
      )}
      <section className="hero-seance" style={{ ['--nature' as string]: couleur }} aria-label={`${quand} : ${s.title}`}>
        <Topo graine={Number(s.date.slice(8))} />
        <div className="hs-haut">
          <span className="hs-quand">{quand}</span>
          <span className="hs-nature">
            {SESSION_LOOK[s.type].label === 'Course à pied' ? natureLabel : SESSION_LOOK[s.type].label}
            {s.isKey ? ' · ★ clé' : ''}
          </span>
        </div>
        <a className="hs-titre" href={href('seance', s.id)}>
          {s.title}
        </a>
        {chips.length > 0 && (
          <div className="hs-chips">
            {chips.map((c) => (
              <span key={c}>{c}</span>
            ))}
          </div>
        )}
        <JaugeZones intensite={s.intensity} clair />
        {estDuJour ? (
          <a className="hs-bouton" href={href('import', s.id)}>
            J’ai fait ma séance
          </a>
        ) : (
          <a className="hs-bouton" href={href('seance', s.id)}>
            Voir la séance
          </a>
        )}
        <div className="hs-liens">
          <a href={href('seance', s.id)}>Détail et consignes</a>
          <button type="button" onClick={() => setDecaler(s)}>
            Décaler
          </button>
        </div>
      </section>
      {tip && tips && <CoachTip p={tip} sessions={tips.sessions} />}
      {decaler && <MoveSheet session={decaler} onClose={() => setDecaler(null)} />}
    </>
  );
}

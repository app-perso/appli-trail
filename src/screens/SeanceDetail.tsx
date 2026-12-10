import { useState } from 'react';
import { RenfoPrevuCarte } from '../components/RenfoPrevuCarte';
import { NATURE, natureDe } from '../lib/nature';
import { Topo } from '../components/Decor';
import { JaugeZones, zonesCibles } from '../components/Intensite';
import { db, newId } from '../db/db';
import { toast } from '../lib/toast';
import type { Feelings } from '../db/types';
import { formatLongDate } from '../lib/dates';
import { formatDuration, formatNumber } from '../lib/format';
import { kmEffort } from '../lib/calc';
import { go, href } from '../lib/router';
import { useLive } from '../lib/useLive';
import { SESSION_LOOK } from '../components/SessionIcon';
import { SessionEditSheet } from '../components/SessionEditSheet';
import { MoveSheet } from '../components/MoveSheet';
import { CoachTip } from '../components/CoachTip';
import { useProposals } from '../lib/useProposals';
import { undoDecision } from '../lib/adaptApply';
import { ZonesBar } from '../components/ZonesBar';
import { IconBack } from '../components/Icons';

const FEEL: [keyof Feelings, string][] = [
  ['plaisir', 'Plaisir'],
  ['fatigue', 'Fatigue après'],
  ['flemme', 'Flemme avant'],
  ['moral', 'Moral après'],
  ['estomac', 'Estomac'],
];

/** Détail d'une séance : prévu, consignes, réalisé et ressentis. */
export function SeanceDetail({ id }: { id: string }) {
  const data = useLive(async () => {
    const s = await db.plannedSessions.get(id);
    const a = s ? await db.activities.where('plannedSessionId').equals(id).first() : undefined;
    // Adaptation du coach encore en place sur cette séance (annulable)
    const adapted = (await db.coachDecisions.toArray()).filter((d) => d.decision === 'accepted' && !d.undone && d.before?.some((b) => b.id === id)).pop();
    return { s, a, adapted };
  }, [id]);
  const [editing, setEditing] = useState(false);
  const [moving, setMoving] = useState(false);
  const tips = useProposals();
  if (!data) return <main className="screen" />;
  const { s, a, adapted } = data;
  const tip = !a && s ? tips?.bySession.get(s.id) : undefined;
  if (!s)
    return (
      <main className="screen">
        <div className="screen-head">
          <a className="icon-btn" href={href('semaine')} aria-label="Retour">
            <IconBack />
          </a>
          <h1 className="screen-title">Séance introuvable</h1>
        </div>
      </main>
    );
  const done = a && !a.skipped;
  async function skip() {
    await db.activities.add({ id: newId(), plannedSessionId: s!.id, date: s!.date, type: s!.type, durationMin: 0, distanceKm: 0, elevationGain: 0, feelings: {}, pains: [], skipped: true, source: 'appli' });
    toast('Séance marquée comme sautée');
  }
  async function unskip() {
    await db.activities.delete(a!.id);
    toast('Séance remise à faire');
  }
  const stat = (label: string, value: string) => (
    <div className="plan-stat">
      <span className="small muted">{label}</span>
      <b className="display" style={{ fontSize: 20 }}>
        {value}
      </b>
    </div>
  );

  return (
    <main className="screen">
      <div className="screen-head">
        <a className="icon-btn" href="#/semaine" onClick={(e) => (e.preventDefault(), history.length > 1 ? history.back() : go('semaine'))} aria-label="Retour">
          <IconBack />
        </a>
        <span className="small muted" style={{ fontWeight: 600 }}>
          {capitalize(formatLongDate(s.date))}
          {s.week ? ` · ${s.week}` : ''}
          {s.phase ? ` · ${s.phase}` : ''}
        </span>
      </div>

      <section className="hero-seance" style={{ ['--nature' as string]: NATURE[natureDe(s)].couleur }}>
        <Topo graine={Number(s.date.slice(8))} />
        <div className="hs-haut">
          <span className="hs-quand">{done ? '✓ Faite' : a?.skipped ? 'Pas faite' : 'À faire'}</span>
          <span className="hs-nature">
            {s.type === 'Running' ? NATURE[natureDe(s)].label : SESSION_LOOK[s.type].label}
            {s.isKey ? ' · ★ clé' : ''}
            {s.priority ? ` · ${s.priority}` : ''}
          </span>
        </div>
        <h1 className="hs-titre" style={{ margin: 0 }}>
          {s.title}
        </h1>
        {(s.durationMin || s.distanceKm || s.elevationGain || s.intensity) && (
          <div className="hs-chips">
            {s.durationMin ? <span>{formatDuration(s.durationMin)}</span> : null}
            {s.distanceKm ? <span>{formatNumber(s.distanceKm)} km</span> : null}
            {s.elevationGain ? <span>{formatNumber(s.elevationGain, 0)} m D+</span> : null}
            {s.elevationLoss ? <span>{formatNumber(s.elevationLoss, 0)} m D−</span> : null}
            {s.intensity && !zonesCibles(s.intensity) ? <span>{s.intensity}</span> : null}
          </div>
        )}
        <JaugeZones intensite={s.intensity} clair />
      </section>

      {tip && tips && <CoachTip p={tip} sessions={tips.sessions} />}
      {adapted && !a && (
        <div className="card-row" style={{ padding: '0 8px' }}>
          <span className="small muted">Adaptée par le coach</span>
          <button type="button" className="link-btn" onClick={() => void undoDecision(adapted.id).then(() => toast('Séance remise comme avant'))}>
            Annuler
          </button>
        </div>
      )}


      {s.location && (
        <div className="list">
          <div className="row">
            <span className="row-main">
              <span className="row-sub">Où</span>
              <span className="row-title">{s.location}</span>
            </span>
          </div>
        </div>
      )}

      {s.renfo && <RenfoPrevuCarte r={s.renfo} />}

      {(s.instructions || s.note) && (
        <section className="card" style={{ gap: 8 }}>
          <span className="eyebrow">Consignes</span>
          {s.instructions && <span style={{ fontSize: 15, lineHeight: 1.5, whiteSpace: 'pre-wrap' }}>{s.instructions}</span>}
          {s.note && <span className="small muted">Note : {s.note}</span>}
        </section>
      )}

      {done && (
        <section className="card">
          <span className="eyebrow">Réalisé</span>
          <div className="plan-stats" style={{ gridTemplateColumns: 'repeat(3, minmax(0, 1fr))' }}>
            {stat('Durée', a.durationMin ? formatDuration(a.durationMin) : '—')}
            {stat('Distance', a.distanceKm ? `${formatNumber(a.distanceKm)} km` : '—')}
            {stat('D+ / D−', `${formatNumber(a.elevationGain, 0)}${a.elevationLoss !== undefined ? ` / ${formatNumber(a.elevationLoss, 0)}` : ''}`)}
            {a.hrAvg !== undefined && stat('FC moy / max', `${a.hrAvg}${a.hrMax ? ` / ${a.hrMax}` : ''}`)}
            {a.distanceKm > 0 && stat('km-effort', formatNumber(kmEffort(a.distanceKm, a.elevationGain), 0))}
            {a.rpe !== undefined && stat('RPE', `${a.rpe}/10`)}
            {a.vamUp !== undefined && stat('Montée', `${formatNumber(a.vamUp, 0)} m/h`)}
            {a.vamDown !== undefined && stat('Descente', `${formatNumber(a.vamDown, 0)} m/h`)}
            {a.vo2max !== undefined && stat('VO2max', formatNumber(a.vo2max, 1))}
            {a.recoveryHours !== undefined && stat('Récup', `${a.recoveryHours} h`)}
            {a.startTime && stat('Départ', a.startTime.replace(':', 'h'))}
          </div>
          {a.zones && <ZonesBar zones={a.zones} />}
          {FEEL.some(([k]) => a.feelings[k] !== undefined) && (
            <div className="pills">
              {FEEL.filter(([k]) => a.feelings[k] !== undefined).map(([k, l]) => (
                <span key={k} className="pill" style={{ background: 'var(--soft)' }}>
                  {l} {a.feelings[k]}/10
                </span>
              ))}
            </div>
          )}
          {a.pains.some((p) => p.score > 0) && <span className="small">Douleurs : {a.pains.filter((p) => p.score > 0).map((p) => `${p.zone} ${p.score}/10`).join(' · ')}</span>}
          {a.note && <span style={{ fontSize: 14, lineHeight: 1.45 }}>« {a.note} »</span>}
        </section>
      )}
      {a?.skipped && a.note && (
        <section className="card">
          <span className="eyebrow">Pas faite</span>
          <span style={{ fontSize: 14 }}>« {a.note} »</span>
        </section>
      )}

      {s.type !== 'Repos' && (
        <a className="btn btn-primary" href={href('import', s.id)}>
          {a?.startAt ? 'Réimporter le .fit' : 'J’ai fait ma séance'}
        </a>
      )}
      <div className="list">
        {s.type !== 'Repos' && (
          <a className="row" href={href('debrief', s.id)}>
            <span className="row-main">
              <span className="row-title">{a ? 'Modifier le débrief' : 'Débrief sans fichier'}</span>
            </span>
            <span className="row-chev" aria-hidden="true" />
          </a>
        )}
        {!a && (
          <button type="button" className="row" onClick={() => setMoving(true)}>
            <span className="row-main">
              <span className="row-title">Décaler à un autre jour</span>
            </span>
            <span className="row-chev" aria-hidden="true" />
          </button>
        )}
        <button type="button" className="row" onClick={() => setEditing(true)}>
          <span className="row-main">
            <span className="row-title">Modifier la séance</span>
            <span className="row-sub">Durée, distance, D+, consignes</span>
          </span>
          <span className="row-chev" aria-hidden="true" />
        </button>
        {s.type !== 'Repos' && !a && (
          <button type="button" className="row" onClick={() => void skip()}>
            <span className="row-main">
              <span className="row-title" style={{ color: '#ff3b30' }}>
                Je saute cette séance
              </span>
            </span>
          </button>
        )}
        {a?.skipped && (
          <button type="button" className="row" onClick={() => void unskip()}>
            <span className="row-main">
              <span className="row-title" style={{ color: 'var(--accent)' }}>
                Finalement, je ne l’ai pas sautée
              </span>
            </span>
          </button>
        )}
      </div>

      {moving && <MoveSheet session={s} onClose={() => setMoving(false)} />}
      {editing && <SessionEditSheet session={s} hasActivity={!!a} onClose={() => setEditing(false)} />}
    </main>
  );
}

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

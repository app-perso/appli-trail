import type { PlannedSession } from '../db/types';
import { deroule } from '../lib/deroule';

/** Carte « Déroulé » : la séance étape par étape (durée, terrain, intensité, FC), puis la consigne d'origine. */
export function Deroule({ s, zones }: { s: PlannedSession; zones?: number[] }) {
  const d = s.type === 'Renfo' || s.type === 'Repos' ? undefined : deroule({ title: s.title, type: s.type, instructions: s.instructions, durationMin: s.durationMin, distanceKm: s.distanceKm, elevationGain: s.elevationGain, intensity: s.intensity }, zones);
  if (!d)
    return (
      <section className="card" style={{ gap: 8 }}>
        <span className="eyebrow">Consignes</span>
        {s.instructions && <span style={{ fontSize: 15, lineHeight: 1.5, whiteSpace: 'pre-wrap' }}>{s.instructions}</span>}
        {s.note && <span className="small muted">Note : {s.note}</span>}
      </section>
    );
  return (
    <section className="card deroule" aria-label="Déroulé de la séance">
      <span className="eyebrow">Déroulé, étape par étape</span>
      <ol className="dr-etapes">
        {d.etapes.map((e, i) => (
          <li key={i} className={`dr-etape ${e.genre}`}>
            <span className="dr-num" aria-hidden="true">
              {i + 1}
            </span>
            <div className="dr-corps">
              <div className="dr-tete">
                <b>{e.titre}</b>
                {e.duree && <span className="dr-duree">{e.duree}</span>}
              </div>
              <p className="dr-quoi">{e.quoi}</p>
              <dl className="dr-infos">
                {e.terrain && (
                  <>
                    <dt>Où</dt>
                    <dd>{e.terrain}</dd>
                  </>
                )}
                {e.zones && (
                  <>
                    <dt>Intensité</dt>
                    <dd>
                      Z{e.zones[0] === e.zones[1] ? e.zones[0] : `${e.zones[0]}–Z${e.zones[1]}`}
                      {e.fc ? ` · ${e.fc}` : ''}
                    </dd>
                  </>
                )}
                {e.recup && (
                  <>
                    <dt>Récup</dt>
                    <dd>{e.recup}</dd>
                  </>
                )}
              </dl>
              {e.repere && <p className="dr-repere">{e.repere}</p>}
            </div>
          </li>
        ))}
      </ol>
      {d.notes.length > 0 && (
        <ul className="dr-notes">
          {d.notes.map((n) => (
            <li key={n}>{n}</li>
          ))}
        </ul>
      )}
      {!zones?.length && <span className="small muted">Renseigne ta FC repos et max dans les réglages pour voir tes fréquences cardiaques cibles.</span>}
      <span className="small muted">Dans le plan : {s.instructions}</span>
      {s.note && <span className="small muted">Note : {s.note}</span>}
    </section>
  );
}

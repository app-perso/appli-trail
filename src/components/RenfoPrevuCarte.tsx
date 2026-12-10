// Détail d'une séance de renfo venue du plan : exercices, séries, charges, consignes, liens vers le module Renfo.
import type { RenfoPrevu } from '../db/types';
import { href } from '../lib/router';

export function RenfoPrevuCarte({ r }: { r: RenfoPrevu }) {
  return (
    <section className="card" style={{ gap: 10 }}>
      <div className="card-row">
        <span className="eyebrow">Renfo · {r.fiche}</span>
        {r.lieu && <span className="small muted">{r.lieu}</span>}
      </div>
      {r.seance && (
        <a className="btn btn-primary" href={href('renfo', 'seance', r.seance)}>
          Ouvrir la séance guidée{r.niveau ? ` · niveau ${r.niveau}` : ''}
        </a>
      )}
      <table className="renfo-prevu">
        <tbody>
          {r.exercices.map((e, i) => (
            <tr key={i}>
              <td>
                {e.id ? (
                  <a className="ex" href={href('renfo', 'exercice', e.id)}>
                    {e.nom} ›
                  </a>
                ) : (
                  <span className="ex">{e.nom}</span>
                )}
                {(e.consigne || e.tempo) && <div className="small muted">{[e.tempo && e.tempo !== '—' ? `tempo ${e.tempo}` : '', e.consigne].filter(Boolean).join(' · ')}</div>}
                {e.alerte && <div className="small alerte">{e.alerte}</div>}
              </td>
              <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                <div style={{ fontWeight: 600 }}>{e.series && e.series !== '—' ? e.series : ''}</div>
                <div className="small muted">{[e.charge, e.repos && e.repos !== '—' ? `repos ${e.repos}` : ''].filter((x) => x && x !== '—').join(' · ')}</div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {r.regle && <span className="small muted">{r.regle}</span>}
    </section>
  );
}

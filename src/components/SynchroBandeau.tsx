// Accueil : badge « Plan mis à jour » (liste des changements) et message clair si la synchro privée échoue.
import { useState } from 'react';
import { useLive } from '../lib/useLive';
import { lireEtat, majEtat } from '../lib/prive/appli';
import { db } from '../db/db';
import { href } from '../lib/router';

const jour = (d: string) => new Date(d + (d.length === 10 ? 'T12:00' : '')).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });

export function SynchroBandeau() {
  const etat = useLive(lireEtat);
  const configure = useLive(async () => !!(await db.prive.get('config')));
  const [ouvert, setOuvert] = useState(false);
  if (!etat || !configure) return null;
  const grave = etat.erreur && etat.erreur.code !== 'reseau';
  return (
    <>
      {grave && (
        <a className="card synchro-erreur" href={href('reglages')}>
          <span className="eyebrow">Synchro privée en pause</span>
          <span className="small">{etat.erreur!.message}</span>
          <span className="small" style={{ fontWeight: 600 }}>
            Ouvrir les Réglages →
          </span>
        </a>
      )}
      {etat.plan && !etat.plan.vu && (
        <section className="card plan-maj">
          <button type="button" className="plan-maj-tete" onClick={() => setOuvert(!ouvert)} aria-expanded={ouvert}>
            <span className="badge-maj">Plan mis à jour</span>
            <span className="small muted">version du {jour(etat.plan.date)}</span>
          </button>
          <ul className="plan-maj-liste">
            {(ouvert ? etat.plan.changements : etat.plan.changements.slice(0, 3)).map((c, i) => (
              <li key={i}>{c}</li>
            ))}
          </ul>
          {etat.plan.changements.length > 3 && !ouvert && (
            <button type="button" className="link-btn" onClick={() => setOuvert(true)}>
              Voir les {etat.plan.changements.length} changements
            </button>
          )}
          <button type="button" className="btn btn-small" onClick={() => void majEtat({ plan: { ...etat.plan!, vu: true } })}>
            OK, vu
          </button>
        </section>
      )}
    </>
  );
}

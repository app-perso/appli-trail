import type { ReactNode } from 'react';
import type { Exercice } from '../../lib/renfo/types';
import { instantArrivee } from '../../lib/renfo/moteur';
import { go } from '../../lib/router';
import { IconBack } from '../../components/Icons';
import { Silhouette } from '../../components/renfo/Silhouette';

/** Bouton retour : revient où l'on était, sinon à l'accueil du Renfo. */
export function Retour({ vers = 'renfo' }: { vers?: string }) {
  return (
    <a
      className="icon-btn"
      href={`#/${vers}`}
      aria-label="Retour"
      onClick={(e) => {
        e.preventDefault();
        if (history.length > 1) history.back();
        else go('renfo');
      }}
    >
      <IconBack />
    </a>
  );
}

/** Titre de section et son contenu. */
export function Section({ titre, children, liste }: { titre: string; children: ReactNode; liste?: boolean }) {
  return (
    <>
      <h2 className="list-title">{titre}</h2>
      {liste ? <div className="list">{children}</div> : <section className="card">{children}</section>}
    </>
  );
}

/** Petite image fixe d'un exercice (position d'arrivée). */
export function Vignette({ exercice, taille = 56 }: { exercice: Exercice; taille?: number }) {
  return (
    <span className="thumb" style={{ width: taille, height: taille * 0.95 }} aria-hidden="true">
      <Silhouette animation={exercice.animation} t={instantArrivee(exercice.animation)} accentJambe={exercice.unilateral} anime={false} />
    </span>
  );
}

/** Alerte rotule d'un exercice (rien s'il n'y en a pas). */
export function AlerteGenou({ exercice, compact }: { exercice: Exercice; compact?: boolean }) {
  const a = exercice.alerte_genou;
  if (!a) return null;
  return (
    <div className={`renfo-alerte ${a.niveau}`} role="note">
      <b>{a.niveau === 'forte' ? 'Attention rotule : exercice exigeant' : 'Vigilance rotule'}</b>
      {!compact && <span>{a.texte}</span>}
    </div>
  );
}

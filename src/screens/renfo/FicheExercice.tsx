import { bibliotheque, categorieParId, exerciceParId, materielParId } from '../../lib/renfo/data';
import { useRenfoPrefs } from '../../lib/renfo/prefs';
import { href } from '../../lib/router';
import { SilhouetteAnimee } from '../../components/renfo/Silhouette';
import { AlerteGenou, Retour, Section } from './commun';

/** Fiche d'un exercice : animation, description précise, consignes, erreurs, alerte rotule, variantes, équivalences par lieu. */
export function FicheExercice({ id }: { id: string }) {
  const e = exerciceParId(id);
  const prefs = useRenfoPrefs();
  if (!e)
    return (
      <main className="screen">
        <div className="screen-head">
          <Retour />
        </div>
        <h1 className="screen-title">Exercice introuvable</h1>
      </main>
    );

  return (
    <main className="screen">
      <div className="screen-head">
        <Retour />
      </div>
      <header className="large-head" style={{ marginTop: -12 }}>
        <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
          <span className="head-date">
            {categorieParId(e.categorie)?.nom ?? e.categorie}
            {e.unilateral ? ' · une jambe à la fois' : ''}
          </span>
          <h1 className="screen-title" style={{ fontSize: 30 }}>
            {e.nom}
          </h1>
        </div>
      </header>

      <section className="card" style={{ alignItems: 'center' }}>
        <div style={{ width: '100%', maxWidth: 300 }}>
          <SilhouetteAnimee animation={e.animation} nom={e.nom} accentJambe={e.unilateral} />
        </div>
        <span className="small muted" style={{ textAlign: 'center' }}>
          Muscles : {e.muscles.join(', ')}
        </span>
      </section>

      <AlerteGenou exercice={e} />

      <Section titre="Position de départ">
        <span className="renfo-texte">{e.description.depart}</span>
      </Section>

      <Section titre="Exécution">
        <ol className="renfo-etapes">
          {e.description.execution.map((t, i) => (
            <li key={i}>{t}</li>
          ))}
        </ol>
      </Section>

      <div className="list">
        <div className="row">
          <span className="row-main">
            <span className="row-sub">Respiration</span>
            <span className="row-title" style={{ whiteSpace: 'normal' }}>
              {e.description.respiration}
            </span>
          </span>
        </div>
        <div className="row">
          <span className="row-main">
            <span className="row-sub">Tempo (descente · pause bas · montée · pause haut)</span>
            <span className="row-title">{e.description.tempo}</span>
          </span>
        </div>
      </div>

      <Section titre="À retenir">
        <ul className="renfo-puces">
          {e.consignes.map((t, i) => (
            <li key={i}>{t}</li>
          ))}
        </ul>
      </Section>

      <Section titre="Erreurs fréquentes">
        <ul className="renfo-puces erreurs">
          {e.erreurs.map((t, i) => (
            <li key={i}>{t}</li>
          ))}
        </ul>
      </Section>

      {(e.variantes?.faciles?.length || e.variantes?.difficiles?.length) && (
        <Section titre="Variantes" liste>
          {(['faciles', 'difficiles'] as const).flatMap((sens) =>
            (e.variantes?.[sens] ?? []).map((v) => (
              <div key={`${sens}-${v.nom}`} className="row">
                <span className="row-main">
                  <span className="row-title" style={{ whiteSpace: 'normal' }}>
                    {v.nom}
                  </span>
                  {v.note && (
                    <span className="row-sub" style={{ whiteSpace: 'normal' }}>
                      {v.note}
                    </span>
                  )}
                </span>
                <span className={`badge-niveau ${sens}`}>{sens === 'faciles' ? 'Plus facile' : 'Plus dur'}</span>
              </div>
            )),
          )}
        </Section>
      )}

      <Section titre="Où la faire" liste>
        {bibliotheque.lieux.map((l) => {
          const ici = e.lieux[l.id];
          const eq = e.equivalences?.[l.id];
          const cible = eq && exerciceParId(eq.exercice);
          const courant = l.id === prefs.lieu;
          const contenu = (
            <span className="row-main">
              <span className="row-title">
                {l.nom}
                {courant && <span className="badge-niveau faciles" style={{ marginLeft: 8 }}>Mon lieu</span>}
              </span>
              {ici ? (
                <span className="row-sub" style={{ whiteSpace: 'normal' }}>
                  {ici.materiel.map((m) => materielParId(m)?.nom ?? m).join(' + ')}
                  {ici.note ? ` — ${ici.note}` : ''}
                </span>
              ) : cible ? (
                <span className="row-sub" style={{ whiteSpace: 'normal' }}>
                  À la place : <b style={{ color: 'var(--ink)' }}>{cible.nom}</b>
                  {eq?.note ? ` — ${eq.note}` : ''}
                </span>
              ) : (
                <span className="row-sub">{e.sans_equivalent ? 'Propre à ce lieu' : 'Pas d\'équivalent prévu'}</span>
              )}
            </span>
          );
          return cible && !ici ? (
            <a key={l.id} className="row" href={href('renfo', 'exercice', cible.id)}>
              {contenu}
              <span className="row-chev" aria-hidden="true" />
            </a>
          ) : (
            <div key={l.id} className="row">
              {contenu}
            </div>
          );
        })}
      </Section>
    </main>
  );
}

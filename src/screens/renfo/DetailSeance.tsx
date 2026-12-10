import { useEffect, useMemo, useState } from 'react';
import { bibliotheque, lieuParId, resoudre, seanceParId } from '../../lib/renfo/data';
import { construireEtapes } from '../../lib/renfo/guide';
import { resumeParams, texteMinutes, type BlocResolu, type ExoResolu, type PhaseResolue } from '../../lib/renfo/moteur';
import { useRenfoPrefs } from '../../lib/renfo/prefs';
import { href } from '../../lib/router';
import { Segmented } from '../../components/Controls';
import { Retour, Section, Vignette } from './commun';

function LigneExo({ e }: { e: ExoResolu }) {
  const corps = (
    <>
      {e.exercice ? <Vignette exercice={e.exercice} taille={52} /> : <span className="thumb libre" aria-hidden="true">•</span>}
      <span className="row-main">
        <span className="row-title" style={{ whiteSpace: 'normal' }}>
          {e.exercice?.nom ?? e.libre?.nom}
        </span>
        {resumeParams(e.params) && <span className="row-sub">{resumeParams(e.params)}</span>}
        {e.substitue && (
          <span className="row-sub" style={{ whiteSpace: 'normal', color: 'var(--accent)' }}>
            Adapté : remplace {e.substitue.de.nom}
          </span>
        )}
        {(e.params.note || e.libre?.description) && (
          <span className="row-sub" style={{ whiteSpace: 'normal' }}>
            {e.params.note ?? e.libre?.description}
          </span>
        )}
        {e.noteLieu && !e.params.note && (
          <span className="row-sub" style={{ whiteSpace: 'normal' }}>
            Ici : {e.noteLieu}
          </span>
        )}
      </span>
      {e.exercice && <span className="row-chev" aria-hidden="true" />}
    </>
  );
  return e.exercice ? (
    <a className="row indent" href={href('renfo', 'exercice', e.exercice.id)}>
      {corps}
    </a>
  ) : (
    <div className="row indent">{corps}</div>
  );
}

function Phase({ titre, p }: { titre: string; p?: PhaseResolue }) {
  if (!p || !p.etapes.length) return null;
  return (
    <>
      <h2 className="list-title">
        {titre}
        {p.duree_min ? <span className="muted" style={{ fontWeight: 500, fontSize: 15 }}> · {p.duree_min} min</span> : null}
      </h2>
      <div className="list">
        {p.consigne && (
          <div className="row">
            <span className="row-sub" style={{ whiteSpace: 'normal' }}>{p.consigne}</span>
          </div>
        )}
        {p.etapes.map((e) => (
          <LigneExo key={e.ref} e={e} />
        ))}
      </div>
    </>
  );
}

function Bloc({ b }: { b: BlocResolu }) {
  const duree = b.type === 'circuit' ? (b.duree_min ? `${b.duree_min} min` : b.tours ? `${b.tours} tours` : '') : '';
  return (
    <>
      <h2 className="list-title">
        {b.titre}
        {b.type === 'circuit' && <span className="muted" style={{ fontWeight: 500, fontSize: 15 }}> · circuit{duree ? ` · ${duree}` : ''}</span>}
      </h2>
      <div className="list">
        {b.consigne && (
          <div className="row">
            <span className="row-sub" style={{ whiteSpace: 'normal' }}>{b.consigne}</span>
          </div>
        )}
        {b.exercices.map((e) => (
          <LigneExo key={e.ref} e={e} />
        ))}
        {b.type === 'circuit' && (
          <div className="row">
            <span className="row-sub">↺ Puis on recommence{b.repos_tour_s ? ` (repos ${b.repos_tour_s} s entre les tours)` : ''}</span>
          </div>
        )}
      </div>
    </>
  );
}

/** Détail d'une séance : sélecteurs de lieu et de niveau, règle de passage, contenu adapté au lieu. */
export function DetailSeance({ id }: { id: string }) {
  const seance = seanceParId(id);
  const prefs = useRenfoPrefs();
  const niveau = seance ? prefs.niveauDe(seance.id) : 1;
  const [optionId, setOptionId] = useState<string | undefined>();
  // Changer de niveau remet à zéro le choix de la variante
  useEffect(() => setOptionId(undefined), [niveau, id]);

  const r = useMemo(() => (seance ? resoudre(seance, prefs.lieu, niveau, optionId) : undefined), [seance, prefs.lieu, niveau, optionId]);
  if (!seance || !r)
    return (
      <main className="screen">
        <div className="screen-head">
          <Retour />
        </div>
        <h1 className="screen-title">Séance introuvable</h1>
      </main>
    );

  const niveaux = seance.niveaux ?? [];
  const info = r.niveauInfo;
  const regle = info?.regle_passage ?? seance.regle_passage;
  const lieu = lieuParId(prefs.lieu);

  return (
    <main className="screen">
      <div className="screen-head">
        <Retour />
      </div>
      <header className="large-head" style={{ marginTop: -12 }}>
        <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
          <span className="head-date">Séance de renfo · {texteMinutes(info?.duree_min ?? seance.duree_min)}</span>
          <h1 className="screen-title" style={{ fontSize: 32 }}>
            {seance.titre}
          </h1>
        </div>
      </header>

      <section className="card">
        <span className="small muted">Objectif</span>
        <span className="renfo-texte">{seance.objectif}</span>
      </section>

      <a className="btn btn-primary" href={href('renfo', 'guide', seance.id, ...(optionId ? [optionId] : []))}>
        Démarrer la séance · ~{construireEtapes(r).duree_min} min
      </a>

      <h2 className="list-title">Où es-tu ?</h2>
      <Segmented label="Lieu" value={prefs.lieu} options={bibliotheque.lieux.map((l) => ({ value: l.id, label: l.court }))} onChange={(v) => void prefs.choisirLieu(v)} />
      <p className="list-foot" style={{ margin: '-8px 4px 0' }}>
        {lieu?.nom} — {lieu?.description}
      </p>

      {niveaux.length > 0 && (
        <>
          <h2 className="list-title">Niveau</h2>
          <Segmented label="Niveau" value={String(r.niveau)} options={niveaux.map((n) => ({ value: String(n.niveau), label: `Niv. ${n.niveau}` }))} onChange={(v) => void prefs.choisirNiveau(seance.id, Number(v))} />
          {info && (
            <section className="card">
              <b style={{ fontSize: 17 }}>
                Niveau {info.niveau} · {info.titre}
              </b>
              <span className="renfo-texte">{info.resume}</span>
              <span className="small muted">
                Durée {texteMinutes(info.duree_min)}
                {info.contexte ? ` · ${info.contexte}` : ''}
              </span>
              {info.option_unique && (
                <>
                  <span className="small" style={{ fontWeight: 600, marginTop: 4 }}>
                    {info.option_unique.libelle}
                  </span>
                  <div className="chip-row wrap">
                    {info.option_unique.options.map((o) => (
                      <button key={o.id} type="button" className={`chip${optionId === o.id ? ' on' : ''}`} aria-pressed={optionId === o.id} onClick={() => setOptionId(optionId === o.id ? undefined : o.id)}>
                        {o.libelle}
                      </button>
                    ))}
                  </div>
                  {r.option?.consigne && <span className="small muted">{r.option.consigne}</span>}
                </>
              )}
            </section>
          )}
        </>
      )}

      {r.adaptee && (
        <section className="card renfo-adapte">
          <b>Adaptée à « {lieu?.court} »</b>
          <span className="small">Cette séance n'a pas de version pour ce lieu : elle part de la version « {lieuParId(r.versionDe)?.court} » et remplace ce qui n'est pas faisable avec le matériel d'ici.</span>
          {r.remplaces.map((x, i) => (
            <span key={i} className="small">
              • {x.de.nom} → <b>{x.par.nom}</b>
              {x.raison === 'mouvement' ? ' (mouvement comparable)' : ''}
            </span>
          ))}
          {r.omis.map((o) => (
            <span key={o.ref} className="small muted">
              • {o.nom} : retiré ({o.raison})
            </span>
          ))}
        </section>
      )}

      <Phase titre="Échauffement" p={r.echauffement} />
      {r.blocs.map((b) => (
        <Bloc key={b.id} b={b} />
      ))}
      <Phase titre="Retour au calme" p={r.retour_calme} />

      {regle && (
        <Section titre={info && info.niveau < niveaux.length ? 'Pour passer au niveau suivant' : 'Règle de passage'}>
          <span className="renfo-texte">{regle}</span>
        </Section>
      )}
    </main>
  );
}

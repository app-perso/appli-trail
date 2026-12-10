import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { db, newId } from '../../db/db';
import { lieuParId, resoudre, seanceParId } from '../../lib/renfo/data';
import { construireEtapes, consigneTravail, libelleCote, prochainTravail, type Etape } from '../../lib/renfo/guide';
import { resumeParams } from '../../lib/renfo/moteur';
import { useRenfoPrefs } from '../../lib/renfo/prefs';
import { creerSignaux, type Signaux } from '../../lib/renfo/signaux';
import { todayISO } from '../../lib/dates';
import { go } from '../../lib/router';
import { toast } from '../../lib/toast';
import { Sheet } from '../../components/Controls';
import { SilhouetteAnimee } from '../../components/renfo/Silhouette';
import { AlerteGenou } from './commun';

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.max(0, s) % 60).padStart(2, '0')}`;
type Statut = 'pret' | 'marche' | 'pause' | 'fini';

/** Le « joueur » : déroule les étapes, gère les chronos, les signaux et la pause. */
function useJoueur(etapes: Etape[], signaux: Signaux) {
  const [statut, setStatut] = useState<Statut>('pret');
  const [idx, setIdx] = useState(0);
  const [, setTic] = useState(0);
  const [flash, setFlash] = useState(0);
  const r = useRef({ fin: null as number | null, debut: 0, restantMs: 0, dernierTic: -1, debutSeance: 0, pauseDepuis: 0, pauseTotal: 0, duree: 0 });

  const entrer = useCallback(
    (i: number, son = true) => {
      const e = etapes[i];
      const k = r.current;
      k.dernierTic = -1;
      k.debut = Date.now();
      k.fin = e.duree_s ? Date.now() + e.duree_s * 1000 : null;
      setIdx(i);
      setFlash((f) => f + 1);
      if (son) {
        signaux.jouer(e.genre === 'travail' ? 'debut' : 'fin');
        signaux.vibrer(e.genre === 'travail' ? [120, 60, 120] : 200);
      }
    },
    [etapes, signaux],
  );

  const terminer = useCallback(() => {
    const k = r.current;
    k.duree = Date.now() - k.debutSeance - k.pauseTotal;
    k.fin = null;
    setStatut('fini');
    signaux.jouer('fin');
    signaux.vibrer([200, 100, 200, 100, 400]);
  }, [signaux]);

  const suivant = useCallback(() => {
    if (idx + 1 < etapes.length) entrer(idx + 1);
    else terminer();
  }, [idx, etapes.length, entrer, terminer]);

  // Battement : met l'affichage à jour, joue les bips de fin et passe à l'étape suivante quand le chrono arrive à zéro
  useEffect(() => {
    if (statut !== 'marche') return;
    const iv = setInterval(() => {
      const k = r.current;
      if (k.fin !== null) {
        const reste = k.fin - Date.now();
        const s = Math.ceil(reste / 1000);
        if (reste <= 0) {
          signaux.jouer('fin');
          signaux.vibrer([200, 100, 200]);
          suivant();
          return;
        }
        if (s <= 3 && s !== k.dernierTic) {
          k.dernierTic = s;
          signaux.jouer('tick');
          signaux.vibrer(30);
        }
      }
      setTic((t) => t + 1);
    }, 200);
    return () => clearInterval(iv);
  }, [statut, suivant, signaux]);

  return {
    statut,
    idx,
    etape: etapes[idx],
    flash,
    /** Secondes restantes (étapes chronométrées) */
    restantS: statut === 'pause' ? Math.ceil(r.current.restantMs / 1000) : r.current.fin !== null ? Math.max(0, Math.ceil((r.current.fin - Date.now()) / 1000)) : null,
    /** Secondes écoulées dans l'étape (chrono libre) */
    ecouleS: statut === 'pause' ? Math.floor(r.current.restantMs / 1000) : Math.floor((Date.now() - r.current.debut) / 1000),
    dureeMs: statut === 'fini' ? r.current.duree : Date.now() - r.current.debutSeance - r.current.pauseTotal,
    async demarrer() {
      await signaux.activer();
      r.current.debutSeance = Date.now();
      r.current.pauseTotal = 0;
      setStatut('marche');
      entrer(0);
    },
    pause() {
      const k = r.current;
      k.pauseDepuis = Date.now();
      k.restantMs = k.fin !== null ? k.fin - Date.now() : Date.now() - k.debut;
      setStatut('pause');
    },
    reprendre() {
      const k = r.current;
      k.pauseTotal += Date.now() - k.pauseDepuis;
      if (k.fin !== null) k.fin = Date.now() + k.restantMs;
      else k.debut = Date.now() - k.restantMs;
      setStatut('marche');
    },
    suivant,
    precedent() {
      // Après quelques secondes dans l'étape : on la recommence ; sinon on revient à la précédente
      const ecoule = Date.now() - r.current.debut;
      if (ecoule > 3000 || idx === 0) entrer(idx, false);
      else entrer(idx - 1, false);
      if (statut === 'pause') setStatut('marche');
    },
    /** Saute tout le reste de la section en cours (ex. fin du circuit) */
    passerSection() {
      const sec = etapes[idx].section;
      const j = etapes.findIndex((e, i) => i > idx && e.section !== sec);
      if (j >= 0) entrer(j);
      else terminer();
    },
    terminer,
  };
}

/** Écran du mode guidé : étape en cours, chrono, repos, aperçu de la suite, signaux, écran allumé. */
export function Guide({ id, optionId }: { id: string; optionId?: string }) {
  const seance = seanceParId(id);
  const prefs = useRenfoPrefs();
  const [son, setSon] = useState(true);
  const [quitter, setQuitter] = useState(false);
  const signaux = useMemo(() => creerSignaux(), []);
  useEffect(() => () => signaux.fermer(), [signaux]);
  useEffect(() => signaux.setSon(son), [son, signaux]);

  const niveau = seance ? prefs.niveauDe(seance.id) : 1;
  const r = useMemo(() => (seance && prefs.pret ? resoudre(seance, prefs.lieu, niveau, optionId) : undefined), [seance, prefs.pret, prefs.lieu, niveau, optionId]);
  const plan = useMemo(() => (r ? construireEtapes(r) : undefined), [r]);
  const etapes = plan?.etapes ?? [];
  const j = useJoueur(etapes, signaux);

  if (!seance) return <main className="screen"><h1 className="screen-title">Séance introuvable</h1></main>;
  if (!r || !plan) return <main className="screen" />;
  const lieu = lieuParId(prefs.lieu);

  async function enregistrer() {
    const aujourdhui = todayISO();
    const prevues = await db.plannedSessions.where('date').equals(aujourdhui).toArray();
    const faites = new Set((await db.activities.where('date').equals(aujourdhui).toArray()).map((a) => a.plannedSessionId));
    const duree = Math.max(1, Math.round(j.dureeMs / 60000));
    let cible = prevues.find((s) => s.type === 'Renfo' && !faites.has(s.id));
    if (!cible) {
      cible = { id: newId(), date: aujourdhui, week: '', phase: '', type: 'Renfo', isKey: false, title: `${seance!.titre} (niveau ${r!.niveau})`, durationMin: duree, source: 'appli' };
      await db.plannedSessions.add(cible);
    }
    toast('Séance ajoutée à ton suivi ✓');
    go('debrief', cible.id);
  }

  // ----- Avant de commencer -----
  if (j.statut === 'pret')
    return (
      <main className="screen">
        <div className="screen-head">
          <a className="icon-btn" href="#/renfo" aria-label="Retour" onClick={(e) => (e.preventDefault(), history.length > 1 ? history.back() : go('renfo'))}>
            ✕
          </a>
        </div>
        <header className="large-head" style={{ marginTop: -12 }}>
          <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
            <span className="head-date">Prêt à démarrer ?</span>
            <h1 className="screen-title" style={{ fontSize: 32 }}>{seance.titre}</h1>
          </div>
        </header>
        <div className="list">
          <div className="row">
            <span className="row-main"><span className="row-sub">Lieu</span><span className="row-title">{lieu?.nom}</span></span>
          </div>
          {seance.niveaux?.length ? (
            <div className="row">
              <span className="row-main">
                <span className="row-sub">Niveau</span>
                <span className="row-title">{r.niveau} · {r.niveauInfo?.titre}{r.option ? ` · ${r.option.libelle}` : ''}</span>
              </span>
            </div>
          ) : null}
          <div className="row">
            <span className="row-main"><span className="row-sub">Durée estimée</span><span className="row-title">{plan.duree_min} min · {etapes.length} étapes</span></span>
          </div>
        </div>
        {r.adaptee && <p className="list-foot" style={{ margin: '0 4px' }}>Séance adaptée à ce lieu ({r.remplaces.length} remplacement{r.remplaces.length > 1 ? 's' : ''}, {r.omis.length} étape{r.omis.length > 1 ? 's' : ''} retirée{r.omis.length > 1 ? 's' : ''}).</p>}
        <p className="list-foot" style={{ margin: '0 4px' }}>
          L'écran reste allumé pendant la séance. Garde le son activé : des bips annoncent la fin de chaque exercice et du repos. Pas de vibration sur iPhone : l'écran clignote à la place.
        </p>
        <button className="btn btn-primary" type="button" onClick={() => void j.demarrer()}>
          Démarrer la séance
        </button>
      </main>
    );

  // ----- Terminée -----
  if (j.statut === 'fini') {
    const regle = r.niveauInfo?.regle_passage ?? seance.regle_passage;
    return (
      <main className="screen">
        <header className="large-head" style={{ marginTop: 8 }}>
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <span className="head-date">{seance.titre} · niveau {r.niveau}</span>
            <h1 className="screen-title">Séance terminée</h1>
          </div>
        </header>
        <section className="card">
          <b style={{ fontSize: 20 }}>{mmss(Math.round(j.dureeMs / 1000))}</b>
          <span className="small muted">Temps total, pauses exclues</span>
        </section>
        {regle && (
          <section className="card">
            <b>Demain matin</b>
            <span className="renfo-texte">{regle}</span>
          </section>
        )}
        <button className="btn btn-primary" type="button" onClick={() => void enregistrer()}>
          Noter ma séance
        </button>
        <a className="btn btn-secondary" href="#/renfo" onClick={(e) => (e.preventDefault(), go('renfo'))}>
          Retour au Renfo
        </a>
      </main>
    );
  }

  // ----- En cours -----
  const e = j.etape;
  const suite = e.genre === 'repos' ? etapes[j.idx + 1] : prochainTravail(etapes, j.idx);
  const enPause = j.statut === 'pause';
  const chrono = e.mode === 'duree' ? j.restantS ?? 0 : j.ecouleS;
  const section = e.tour ? `${e.section} · tour ${e.tour}/${e.toursEstimes ? '~' : ''}${e.tours}` : e.section;
  const fin = j.idx === etapes.length - 1;

  return (
    <main className={`screen guide${e.genre === 'repos' ? ' repos' : ''}`}>
      <div key={j.flash} className="guide-flash" aria-hidden="true" />
      <div className="guide-haut">
        <button type="button" className="icon-btn" aria-label="Quitter la séance" onClick={() => { if (!enPause) j.pause(); setQuitter(true); }}>✕</button>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="guide-progres" role="progressbar" aria-valuemin={0} aria-valuemax={etapes.length} aria-valuenow={j.idx + 1}>
            <span style={{ width: `${((j.idx + 1) / etapes.length) * 100}%` }} />
          </div>
          <span className="small muted">Étape {j.idx + 1} sur {etapes.length}</span>
        </div>
        <button type="button" className="icon-btn" aria-label={son ? 'Couper le son' : 'Activer le son'} aria-pressed={son} onClick={() => setSon(!son)} style={{ fontSize: 16 }}>
          {son ? '🔊' : '🔇'}
        </button>
      </div>

      <span className="guide-section">{section}</span>

      {e.genre === 'repos' ? (
        <>
          <h1 className="guide-titre">Repos</h1>
          <div className="guide-chrono" aria-live="off">{mmss(chrono)}</div>
          {suite && (
            <section className="card guide-suite">
              <span className="small muted">Ensuite</span>
              <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
                {suite.exo?.exercice && <div style={{ width: 96, flexShrink: 0 }}><SilhouetteAnimee animation={suite.exo.exercice.animation} nom={suite.nom} accentJambe={suite.exo.exercice.unilateral} /></div>}
                <div style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
                  <b style={{ fontSize: 18 }}>{suite.nom}{suite.cote ? ` · ${libelleCote(suite.cote)}` : ''}</b>
                  <span className="small muted">{consigneTravail(suite)}{suite.tempo ? ` · tempo ${suite.tempo}` : ''}</span>
                  {suite.note && <span className="small">{suite.note}</span>}
                </div>
              </div>
            </section>
          )}
        </>
      ) : (
        <>
          <h1 className="guide-titre">{e.nom}</h1>
          {e.cote && <span className="guide-cote">{libelleCote(e.cote)}</span>}
          {e.serie && e.series ? <span className="small muted" style={{ textAlign: 'center' }}>Série {e.serie} sur {e.series}</span> : null}
          {e.exo?.exercice && (
            <div className="guide-anim">
              <SilhouetteAnimee animation={e.exo.exercice.animation} nom={e.nom} accentJambe={e.exo.exercice.unilateral} />
            </div>
          )}
          {e.mode === 'reps' ? (
            <div className="guide-reps">
              <span className="guide-chrono">{e.reps}</span>
              <span className="muted">répétitions{e.tempo ? ` · tempo ${e.tempo}` : ''}</span>
            </div>
          ) : (
            <div className="guide-reps">
              <span className="guide-chrono" aria-live="off">{mmss(chrono)}</span>
              <span className="muted">{e.mode === 'duree' ? `${e.duree_s} s de travail` : 'à ton rythme : touche « Fait » quand tu as terminé'}</span>
            </div>
          )}
          {(e.note || e.exo?.libre?.description) && <div className="guide-note">{e.note ?? e.exo?.libre?.description}</div>}
          {e.exo?.exercice && (
            <>
              <AlerteGenou exercice={e.exo.exercice} compact />
              <section className="card" style={{ gap: 6 }}>
                <span className="small muted">À retenir</span>
                <ul className="renfo-puces" style={{ fontSize: 15 }}>
                  {e.exo.exercice.consignes.map((c, i) => <li key={i}>{c}</li>)}
                </ul>
                {resumeParams(e.exo.params) && <span className="small muted">Séance : {resumeParams(e.exo.params)}</span>}
              </section>
            </>
          )}
          {suite && (
            <div className="list">
              <div className="row">
                <span className="row-main">
                  <span className="row-sub">À suivre</span>
                  <span className="row-title">{suite.genre === 'repos' ? `Repos ${suite.duree_s} s` : `${suite.nom}${suite.cote ? ` · ${libelleCote(suite.cote)}` : ''}`}</span>
                </span>
              </div>
            </div>
          )}
        </>
      )}

      <div className="guide-barre">
        {e.genre === 'travail' && e.mode !== 'duree' && !enPause && (
          <button type="button" className="btn btn-primary" onClick={j.suivant}>{fin ? 'Terminer' : 'Fait ✓'}</button>
        )}
        <div className="guide-commandes">
          <button type="button" className="guide-bouton" onClick={j.precedent} aria-label="Étape précédente">⏮<span>Retour</span></button>
          <button type="button" className="guide-bouton principal" onClick={enPause ? j.reprendre : j.pause} aria-label={enPause ? 'Reprendre' : 'Pause'}>
            {enPause ? '▶' : '⏸'}<span>{enPause ? 'Reprendre' : 'Pause'}</span>
          </button>
          <button type="button" className="guide-bouton" onClick={j.suivant} aria-label={e.genre === 'repos' ? 'Passer le repos' : 'Passer l’exercice'}>⏭<span>Passer</span></button>
        </div>
        {e.tour !== undefined && (
          <button type="button" className="link-btn" style={{ alignSelf: 'center' }} onClick={j.passerSection}>Terminer le circuit et passer à la suite</button>
        )}
      </div>

      {enPause && <div className="guide-pause" role="status">En pause</div>}

      {quitter && (
        <Sheet title="Quitter la séance ?" onClose={() => setQuitter(false)}>
          <span className="small muted">La séance en cours ne sera pas enregistrée.</span>
          <button className="btn btn-primary" type="button" onClick={() => setQuitter(false)}>Continuer la séance</button>
          <button className="btn btn-secondary" type="button" onClick={() => go('renfo', 'seance', seance.id)}>Quitter</button>
          <button className="btn btn-secondary btn-small" type="button" onClick={() => { setQuitter(false); j.terminer(); }}>Terminer maintenant</button>
        </Sheet>
      )}
    </main>
  );
}

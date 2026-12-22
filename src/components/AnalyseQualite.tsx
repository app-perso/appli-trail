// Séance de qualité : analyse répétition par répétition à partir des tours de la montre.
// Prévu vs réalisé, graphiques (valeur et FC par répétition), indicateurs, comparaison, correction du découpage.
import { db } from '../db/db';
import type { Activity, PlannedSession, RoleTour, Tour } from '../db/types';
import { useLive } from '../lib/useLive';
import { NOM_ROLE, comparer, effortsPrevus, roleSuivant, type Analyse } from '../lib/qualite';
import { analyseDe, precedentes } from '../lib/qualiteBase';
import { haptic } from '../lib/theme';

const duree = (s: number) => (s < 60 ? `${Math.round(s)} s` : `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`);
const allure = (sKm?: number) => (sKm ? `${Math.floor(sKm / 60)}:${String(Math.round(sKm % 60)).padStart(2, '0')}` : '—');
const virgule = (x: number) => String(x).replace('.', ',');
const signe = (x: number) => (x > 0 ? `+${virgule(x)}` : x < 0 ? `−${virgule(Math.abs(x))}` : '0');

function Graphique({ titre, valeurs, unite, format, inverse }: { titre: string; valeurs: (number | undefined)[]; unite: string; format: (v: number) => string; inverse?: boolean }) {
  const vs = valeurs.filter((v): v is number => v !== undefined);
  if (vs.length < 2) return null;
  const min = Math.min(...vs);
  const max = Math.max(...vs);
  const marge = Math.max((max - min) * 0.4, max * 0.03);
  const bas = min - marge;
  const haut = max + marge * 0.3;
  const W = 300;
  const H = 96;
  const pas = W / valeurs.length;
  const y = (v: number) => H - ((v - bas) / (haut - bas)) * H;
  const moy = vs.reduce((a, b) => a + b, 0) / vs.length;
  return (
    <figure className="aq-graph">
      <figcaption>
        {titre} <span>({unite})</span>
      </figcaption>
      <svg viewBox={`0 0 ${W} ${H + 18}`} role="img" aria-label={`${titre} par répétition : ${vs.map(format).join(', ')}`}>
        <line x1="0" x2={W} y1={y(moy)} y2={y(moy)} className="aq-moy" />
        {valeurs.map((v, i) =>
          v === undefined ? null : (
            <g key={i}>
              <rect x={i * pas + pas * 0.18} width={pas * 0.64} y={y(v)} height={H - y(v)} rx="3" className={i === 0 || i === valeurs.length - 1 ? 'aq-bout' : ''} />
              {(i === 0 || i === valeurs.length - 1 || v === (inverse ? min : max) || v === (inverse ? max : min)) && (
                <text x={i * pas + pas / 2} y={Math.max(y(v) - 4, 9)} textAnchor="middle" className="aq-val">
                  {format(v)}
                </text>
              )}
              <text x={i * pas + pas / 2} y={H + 14} textAnchor="middle" className="aq-num">
                {i + 1}
              </text>
            </g>
          ),
        )}
      </svg>
    </figure>
  );
}

function Indicateurs({ an }: { an: Analyse }) {
  const tuiles: { l: string; v: string; sub: string }[] = [];
  if (an.regularitePct !== undefined) tuiles.push({ l: 'Régularité', v: `${virgule(an.regularitePct)} %`, sub: `${an.regulariteMot} · écart meilleure / moins bonne` });
  if (an.deriveFc !== undefined)
    tuiles.push({
      l: 'Dérive (1re → dernière)',
      v: `${signe(an.deriveFc)} bpm`,
      sub: an.deriveValeurPct !== undefined ? `${an.mesure === 'vam' ? 'm/h' : 'vitesse'} ${signe(an.deriveValeurPct)} %` : 'FC moyenne des efforts',
    });
  if (an.recupFcFin !== undefined) tuiles.push({ l: 'FC en fin de récup', v: `${an.recupFcFin} bpm`, sub: an.recupBaisse !== undefined ? `−${an.recupBaisse} bpm depuis le max de l’effort` : 'moyenne des récups' });
  if (an.comparaison)
    tuiles.push({
      l: `vs ${new Date(an.comparaison.date + 'T12:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })}`,
      v: `${signe(an.comparaison.ecartPct)} %`,
      sub: an.comparaison.phrase.replace(/^[+−±][\d,]+ % de /, ''),
    });
  return (
    <div className="aq-tuiles">
      {tuiles.map((t) => (
        <div key={t.l} className="aq-tuile">
          <span className="aq-l">{t.l}</span>
          <b>{t.v}</b>
          <span className="aq-sub">{t.sub}</span>
        </div>
      ))}
    </div>
  );
}

function ListeTours({ a, tours, roles, message, auto, ouvert }: { a: Activity; tours: Tour[]; roles: RoleTour[]; message: string; auto: RoleTour[]; ouvert: boolean }) {
  const changer = (i: number) => {
    haptic(10);
    const r = [...roles];
    r[i] = roleSuivant(r[i] ?? 'autre');
    void db.activities.update(a.id, { roles: r, rolesManuels: true });
  };
  return (
    <details className="aq-tours" open={ouvert}>
      <summary>{roles.some((r) => r === 'effort') ? `Découpage des ${tours.length} tours` : `Tours de la montre (${tours.length})`}</summary>
      <p className="aq-msg">
        {a.rolesManuels ? 'Découpage corrigé à la main.' : message} Touche l’étiquette d’un tour pour changer son rôle.
      </p>
      <ol>
        {tours.map((t, i) => (
          <li key={t.n} className={`aq-tour r-${roles[i] ?? 'autre'}`}>
            <button type="button" className="aq-role" onClick={() => changer(i)} aria-label={`Tour ${t.n} : ${NOM_ROLE[roles[i] ?? 'autre']}, toucher pour changer`}>
              {NOM_ROLE[roles[i] ?? 'autre']}
            </button>
            <span className="aq-tn">{t.n}</span>
            <span className="aq-td">
              <b>{duree(t.dureeS)}</b> · {t.distanceM ? `${virgule(Math.round(t.distanceM / 10) / 100)} km` : '—'}
              {t.dplus || t.dmoins ? (t.dplus >= t.dmoins ? ` · +${t.dplus} m` : ` · −${t.dmoins} m`) : ''}
            </span>
            <span className="aq-tf">{t.fcMoy ? `${t.fcMoy}${t.fcMax ? `/${t.fcMax}` : ''}` : ''}</span>
          </li>
        ))}
      </ol>
      {a.rolesManuels && (
        <button type="button" className="link-btn" onClick={() => void db.activities.update(a.id, { roles: auto, rolesManuels: false })}>
          Revenir au découpage automatique
        </button>
      )}
    </details>
  );
}

/** Carte d'analyse ; rien pour une séance sans tours (sauf l'avertissement). */
export function AnalyseQualite({ a, s }: { a: Activity; s?: PlannedSession }) {
  const prec = useLive(() => precedentes(a.date), [a.date, a.id]);
  if (a.sansTours)
    return (
      <section className="card aq">
        <span className="eyebrow">Répétitions</span>
        <p className="aq-msg">Ce fichier .fit n’a pas de tours : seul le résumé global est gardé. Pour analyser tes répétitions, appuie sur le bouton « tour » de ta montre à chaque changement (ou lance la séance comme entraînement structuré).</p>
      </section>
    );
  if (!a.tours?.length) return null;
  const { asso, roles = [], analyse: an } = analyseDe(a, s)!;
  if (an && prec) an.comparaison = comparer(an, a.date, s?.title, prec);
  const vam = an?.mesure === 'vam';
  // Footing avec tours automatiques (au km) : pas d'analyse, juste la liste repliée
  if (!an && !effortsPrevus(s).length)
    return (
      <section className="card aq">
        <ListeTours a={a} tours={a.tours} roles={roles} message="Séance sans répétitions prévues : marque les efforts toi-même si c’était du fractionné." auto={asso.roles} ouvert={false} />
      </section>
    );
  return (
    <section className="card aq" aria-label="Analyse des répétitions">
      <div className="aq-haut">
        <span className="eyebrow">Répétitions</span>
        {an && <span className="aq-total">{an.reps.length} efforts</span>}
      </div>
      {an ? (
        <>
          <Indicateurs an={an} />
          <Graphique titre={vam ? 'Vitesse ascensionnelle' : 'Vitesse'} unite={an.unite} valeurs={an.reps.map((r) => r.valeur)} format={(v) => (vam ? String(Math.round(v)) : virgule(v))} />
          <Graphique titre="FC moyenne" unite="bpm" valeurs={an.reps.map((r) => r.fcMoy)} format={(v) => String(Math.round(v))} inverse />
          <div className="aq-table" role="table" aria-label="Prévu et réalisé par répétition">
            <div className="aq-ligne aq-tete" role="row">
              <span>#</span>
              <span>Prévu</span>
              <span>Fait</span>
              <span>{vam ? 'm/h' : 'allure'}</span>
              <span>FC moy/max</span>
              <span>Fin récup</span>
            </div>
            {an.reps.map((r) => (
              <div key={r.n} className="aq-ligne" role="row">
                <span>{r.n}</span>
                <span>{r.prevuS ? duree(r.prevuS) : '—'}</span>
                <span className={r.prevuS && Math.abs(r.dureeS - r.prevuS) / r.prevuS > 0.15 ? 'aq-ecart' : ''}>{duree(r.dureeS)}</span>
                <span>{vam ? (r.valeur ?? '—') : allure(r.allureSKm)}</span>
                <span>{r.fcMoy ? `${r.fcMoy}/${r.fcMax ?? '–'}` : '—'}</span>
                <span>{r.recupFcFin ?? '—'}</span>
              </div>
            ))}
          </div>
        </>
      ) : (
        <p className="aq-msg">Pas assez d’efforts reconnus pour analyser la séance : indique-les dans le découpage ci-dessous.</p>
      )}
      <ListeTours a={a} tours={a.tours} roles={roles} message={asso.message} auto={asso.roles} ouvert={!an || asso.confiance !== 'ok'} />
    </section>
  );
}

// Détail d'une séance de renfo venue du plan : une liste numérotée d'exercices, lisible sur téléphone,
// avec séries, charge, repos, consignes en clair et des pastilles à cocher série par série.
import { useEffect, useState } from 'react';
import type { RenfoExercicePrevu, RenfoPrevu } from '../db/types';
import { href } from '../lib/router';

const vide = (x?: string) => !x || x.trim() === '' || x.trim() === '—';

/** « 3 × 10 / jambe » → { n: 3, reps: '10 / jambe' } ; « 45 s » → { n: 1, reps: '45 s' } */
export function lireSeries(txt?: string): { n: number; reps: string } | null {
  if (vide(txt)) return null;
  const m = txt!.trim().match(/^(\d+)\s*[×x*]\s*(.+)$/i);
  if (m) return { n: Math.min(Number(m[1]), 10), reps: m[2].trim() };
  return { n: 1, reps: txt!.trim() };
}

/** « 1' » → 60 ; « 45 s » → 45 ; « 1'30 » → 90 ; « 2 min » → 120 */
export function lireSecondes(txt?: string): number | null {
  if (vide(txt)) return null;
  const t = txt!.trim();
  let m = t.match(/^(\d+)\s*'\s*(\d+)?/);
  if (m) return Number(m[1]) * 60 + (m[2] ? Number(m[2]) : 0);
  m = t.match(/^(\d+)\s*min/);
  if (m) return Number(m[1]) * 60;
  m = t.match(/^(\d+)\s*s/);
  if (m) return Number(m[1]);
  return null;
}

export function texteRepos(txt?: string): string {
  const s = lireSecondes(txt);
  if (s === null) return txt ?? '';
  if (s < 60) return `${s} s`;
  return s % 60 ? `${Math.floor(s / 60)} min ${s % 60}` : `${s / 60} min`;
}

/** « ↓ 2 s » → « Descends en 2 s » ; « ↑ 1 s · 1 s haut » → « Monte en 1 s · Tiens 1 s en haut » */
export function texteTempo(txt?: string): string[] {
  if (vide(txt)) return [];
  return txt!
    .split(/\s*[·,;]\s*/)
    .filter(Boolean)
    .map((p) =>
      p
        .replace(/^↓\s*(.+)$/, 'Descends en $1')
        .replace(/^↑\s*(.+)$/, 'Monte en $1')
        .replace(/^(\d+\s*s)\s*(en\s+)?haut$/i, 'Tiens $1 en haut')
        .replace(/^(\d+\s*s)\s*(en\s+)?bas$/i, 'Tiens $1 en bas'),
    )
    .map((p) => (/^(Descends|Monte|Tiens)/.test(p) ? p : `Tempo ${p}`));
}

/** Durée approximative d'une séance (en minutes), échauffement compris */
export function dureeEstimee(exos: RenfoExercicePrevu[]): number {
  let s = 5 * 60;
  for (const e of exos) {
    const se = lireSeries(e.series);
    if (!se) continue;
    const parCote = /\/\s*(jambe|côté|cote|pied|bras)/i.test(se.reps) ? 2 : 1;
    const duree = lireSecondes(se.reps) ?? (Number(se.reps.match(/\d+/)?.[0] ?? 10) * 3);
    const repos = lireSecondes(e.repos) ?? 45;
    s += se.n * duree * parCote + Math.max(se.n - 1, 0) * repos + 30;
  }
  return Math.max(5, Math.round(s / 300) * 5);
}

function useCoches(cle: string | undefined) {
  const k = cle ? `renfo-coches:${cle}` : '';
  const [coches, setCoches] = useState<Record<string, boolean>>(() => {
    if (!k) return {};
    try {
      return JSON.parse(localStorage.getItem(k) ?? '{}') as Record<string, boolean>;
    } catch {
      return {};
    }
  });
  useEffect(() => {
    if (!k) return;
    try {
      localStorage.setItem(k, JSON.stringify(coches));
    } catch {
      /* stockage indisponible : les coches restent pour cette visite */
    }
  }, [k, coches]);
  return [coches, (id: string) => setCoches((c) => ({ ...c, [id]: !c[id] }))] as const;
}

export function RenfoPrevuCarte({ r, cle }: { r: RenfoPrevu; cle?: string }) {
  const [coches, basculer] = useCoches(cle);
  const exos = r.exercices;
  const total = exos.reduce((n, e) => n + (lireSeries(e.series)?.n ?? 0), 0);
  const faites = exos.reduce((n, e, i) => n + Array.from({ length: lireSeries(e.series)?.n ?? 0 }, (_, j) => coches[`${i}-${j}`]).filter(Boolean).length, 0);

  return (
    <section className="card rp">
      <div className="rp-tete">
        <span className="eyebrow">Renfo</span>
        <h2 className="rp-titre">{r.fiche}</h2>
        <span className="small muted">
          {exos.length} exercice{exos.length > 1 ? 's' : ''} · environ {dureeEstimee(exos)} min
          {total > 0 && faites > 0 ? ` · ${faites}/${total} séries faites` : ''}
        </span>
      </div>

      <div className="rp-mode">
        <strong>Comment faire</strong>
        <ol>
          <li>Échauffe-toi 5 min : montées de genoux, cercles de chevilles et de hanches.</li>
          <li>Fais toutes les séries d’un exercice, avec le repos indiqué entre deux séries, puis passe au suivant.</li>
          <li>Touche une pastille à chaque série terminée.</li>
        </ol>
      </div>

      {r.seance && (
        <a className="btn btn-primary" href={href('renfo', 'seance', r.seance)}>
          Ouvrir la séance guidée{r.niveau ? ` · niveau ${r.niveau}` : ''}
        </a>
      )}

      <ol className="rp-liste">
        {exos.map((e, i) => {
          const se = lireSeries(e.series);
          const consignes = [...texteTempo(e.tempo), ...(vide(e.consigne) ? [] : e.consigne!.split(/\s*·\s*/))];
          return (
            <li key={i} className="rp-exo">
              <span className="rp-num" aria-hidden="true">
                {i + 1}
              </span>
              <div className="rp-corps">
                {e.id ? (
                  <a className="rp-nom" href={href('renfo', 'exercice', e.id)}>
                    {e.nom}
                    <span className="rp-voir">Voir le geste ›</span>
                  </a>
                ) : (
                  <span className="rp-nom">{e.nom}</span>
                )}
                {se && (
                  <div className="rp-dose">
                    {se.n > 1 ? `${se.n} séries × ${se.reps}` : se.reps}
                  </div>
                )}
                {(!vide(e.charge) || !vide(e.repos)) && (
                  <div className="rp-pastilles">
                    {!vide(e.charge) && <span className="rp-tag">{e.charge}</span>}
                    {!vide(e.repos) && <span className="rp-tag">Repos {texteRepos(e.repos)}</span>}
                  </div>
                )}
                {consignes.length > 0 && (
                  <ul className="rp-consignes">
                    {consignes.map((c, j) => (
                      <li key={j}>{c}</li>
                    ))}
                  </ul>
                )}
                {!vide(e.alerte) && <div className="rp-alerte">{e.alerte!.replace(/^⚠️?\s*/, '')}</div>}
                {se && se.n > 0 && (
                  <div className="rp-series" role="group" aria-label={`Séries de ${e.nom}`}>
                    {Array.from({ length: se.n }, (_, j) => {
                      const id = `${i}-${j}`;
                      return (
                        <button key={j} type="button" className={coches[id] ? 'on' : ''} aria-pressed={!!coches[id]} onClick={() => basculer(id)}>
                          {coches[id] ? '✓' : j + 1}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </li>
          );
        })}
      </ol>
      {!vide(r.regle) && <p className="rp-regle">{r.regle}</p>}
    </section>
  );
}

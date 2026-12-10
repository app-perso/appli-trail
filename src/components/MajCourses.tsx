import { useRef, useState } from 'react';
import { appliquerMiseAJour, lireMiseAJour, type OpCourse } from '../lib/courses/maj';
import { haptic } from '../lib/theme';
import { toast } from '../lib/toast';
import { Sheet } from './Controls';
import { IconUpload } from './Icons';

const TITRE: Record<OpCourse['kind'], string> = { ajout: 'Ajoutée', modif: 'Modifiée', suppr: 'Supprimée' };

/** « Mettre à jour mes courses » : un fichier privé (résultats, objectifs, nouvelles courses) → aperçu → appliquer. */
export function MajCourses() {
  const input = useRef<HTMLInputElement>(null);
  const [res, setRes] = useState<{ ops: OpCourse[]; erreurs: string[] } | null>(null);
  const [busy, setBusy] = useState(false);

  async function lire(f?: File) {
    if (!f) return;
    setRes(await lireMiseAJour(await f.text()));
    if (input.current) input.current.value = '';
  }
  async function appliquer() {
    if (!res || busy) return;
    setBusy(true);
    try {
      await appliquerMiseAJour(res.ops);
      haptic(20);
      toast(`Courses mises à jour ✓ (${res.ops.length} changement${res.ops.length > 1 ? 's' : ''})`);
      setRes(null);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button type="button" className="row" onClick={() => input.current?.click()}>
        <span className="row-main">
          <span className="row-title" style={{ color: 'var(--accent)' }}>
            Mettre à jour mes courses
          </span>
          <span className="row-sub">Fichier de résultats, objectifs, nouvelles courses</span>
        </span>
        <IconUpload />
      </button>
      <input ref={input} type="file" accept=".json,application/json" hidden onChange={(e) => void lire(e.target.files?.[0])} />
      {res && (
        <Sheet title="Mettre à jour mes courses ?" onClose={() => !busy && setRes(null)}>
          {res.ops.length === 0 && !res.erreurs.length && <span className="small muted">Rien à changer : tes courses sont déjà à jour.</span>}
          {res.ops.map((o, i) => {
            const r = o.kind === 'suppr' ? o.avant : o.apres;
            return (
              <div key={i} className="diff-week" style={{ gap: 3 }}>
                <span className="small" style={{ fontWeight: 700 }}>
                  {TITRE[o.kind]} · {r.name}
                </span>
                {o.kind === 'ajout' && (
                  <span className="small muted">
                    {r.dateTexte ?? r.date}
                    {r.distanceKm ? ` · ${r.distanceKm} km` : ''}
                    {r.elevationGain ? ` · ${r.elevationGain} m D+` : ''}
                    {r.status === 'done' ? ` · faite${r.resultTime ? ` en ${r.resultTime}` : ''}` : r.goalTime ? ` · objectif ${r.goalTime}` : ''}
                    {r.isMain ? ' · objectif principal' : ''}
                  </span>
                )}
                {o.kind === 'modif' &&
                  o.changements.map((c) => (
                    <span key={c} className="small muted">
                      {c}
                    </span>
                  ))}
                {o.kind === 'suppr' && (o.avant.gpx || o.avant.aidStations?.length) ? <span className="small" style={{ color: '#d4432a' }}>Son tracé GPX et son plan de course seront effacés.</span> : null}
              </div>
            );
          })}
          {res.erreurs.length > 0 && (
            <div className="renfo-alerte">
              <b>{res.erreurs.length} ligne{res.erreurs.length > 1 ? 's' : ''} ignorée{res.erreurs.length > 1 ? 's' : ''}</b>
              {res.erreurs.map((e) => (
                <span key={e}>{e}</span>
              ))}
            </div>
          )}
          {res.ops.length > 0 && (
            <button className="btn btn-primary" type="button" disabled={busy} onClick={() => void appliquer()}>
              Appliquer
            </button>
          )}
          <button className="btn btn-secondary btn-small" type="button" disabled={busy} onClick={() => setRes(null)}>
            Annuler
          </button>
        </Sheet>
      )}
    </>
  );
}

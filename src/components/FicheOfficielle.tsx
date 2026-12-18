import type { AidStation, Race } from '../db/types';
import { db } from '../db/db';
import { ficheDe, urlFichier } from '../lib/courses/fiches';
import { useLive } from '../lib/useLive';
import type { PriveFiche } from '../lib/prive/types';
import { formatNumber } from '../lib/format';
import { toast } from '../lib/toast';

/**
 * Infos officielles de la course (fiche reçue, chiffrée, du dépôt privé) : profil, ravitos et barrières, matériel obligatoire, documents.
 * Rien si la course n'a pas de fiche.
 */
export function FicheOfficielle({ race }: { race: Race }) {
  const recues = useLive(async () => (await db.prive.where('id').startsWith('fiche:').toArray()) as PriveFiche[], []);
  const r = ficheDe(race, (recues ?? []).map((x) => ({ ...x.fiche, images: x.images })));
  if (!r) return null;
  const { images, ...f } = r;
  const coche = new Set(race.materielCoche ?? []);
  const ravitos = f.ravitos ?? [];
  const materiel = f.materiel_obligatoire ?? [];
  const docs = f.documents ?? [];
  const aCompleter = [!f.profil_image && 'le profil', !ravitos.length && 'les ravitos et barrières', !materiel.length && 'le matériel obligatoire', !docs.length && 'le règlement'].filter(Boolean);

  async function cocher(m: string) {
    const s = new Set(race.materielCoche ?? []);
    if (s.has(m)) s.delete(m);
    else s.add(m);
    await db.races.update(race.id, { materielCoche: [...s] });
  }
  async function reprendreRavitos() {
    const aid: AidStation[] = ravitos.map((r) => ({ id: crypto.randomUUID(), name: r.nom, km: r.km, cutoff: /^\d{1,2}:\d{2}$/.test(r.barriere ?? '') ? r.barriere : undefined }));
    await db.races.update(race.id, { aidStations: aid });
    toast(`${aid.length} ravitos ajoutés à ton plan de course ✓`);
  }

  return (
    <>
      <h2 className="list-title">Fiche officielle</h2>
      <div className="list">
        {[
          ['Distance', f.distance_km ? `${formatNumber(f.distance_km)} km` : undefined],
          ['Dénivelé', f.dplus ? `+${formatNumber(f.dplus, 0)} m${f.dmoins ? ` / −${formatNumber(f.dmoins, 0)} m` : ''}` : undefined],
          ['Date', f.date_texte ?? (f.date ? new Date(f.date + 'T12:00').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) : undefined)],
          ['Départ', [f.depart ?? f.lieu, f.heure_depart].filter(Boolean).join(' · ') || undefined],
        ]
          .filter(([, v]) => v)
          .map(([k, v]) => (
            <div key={k} className="row">
              <span className="row-main">
                <span className="row-sub">{k}</span>
                <span className="row-title" style={{ whiteSpace: 'normal' }}>
                  {v}
                </span>
              </span>
            </div>
          ))}
        {f.site && (
          <a className="row" href={f.site} target="_blank" rel="noreferrer">
            <span className="row-main">
              <span className="row-title">Site de la course</span>
            </span>
            <span className="row-chev" aria-hidden="true" />
          </a>
        )}
      </div>

      {f.profil_image && (
        <section className="card" style={{ padding: 8 }}>
          <img src={urlFichier(images, f.profil_image)} alt={`Profil de ${f.nom}`} style={{ width: '100%', borderRadius: 12, display: 'block' }} loading="lazy" />
        </section>
      )}

      {f.carte_image && (
        <section className="card" style={{ padding: 8 }}>
          <img src={urlFichier(images, f.carte_image)} alt={`Carte du parcours de ${f.nom}`} style={{ width: '100%', borderRadius: 12, display: 'block' }} loading="lazy" />
        </section>
      )}

      {ravitos.length > 0 && (
        <>
          <h2 className="list-title">Ravitos et barrières horaires</h2>
          <div className="list">
            {ravitos.map((r) => (
              <div key={`${r.km}-${r.nom}`} className="row">
                <span className="ravito-km">{formatNumber(r.km)}</span>
                <span className="row-main">
                  <span className="row-title">{r.nom}</span>
                  {r.type && <span className="row-sub">{r.type}</span>}
                </span>
                {r.barriere && <span className="row-value">⏱ {r.barriere}</span>}
              </div>
            ))}
            {!(race.aidStations ?? []).length && (
              <button type="button" className="row" onClick={() => void reprendreRavitos()}>
                <span className="row-main">
                  <span className="row-title" style={{ color: 'var(--accent)' }}>
                    Reprendre ces ravitos dans mon plan de course
                  </span>
                </span>
              </button>
            )}
          </div>
        </>
      )}

      {materiel.length > 0 && (
        <>
          <h2 className="list-title">
            Matériel obligatoire <span className="muted" style={{ fontSize: 15, fontWeight: 500 }}>· {coche.size}/{materiel.length} prêt</span>
          </h2>
          <div className="list">
            {materiel.map((m) => (
              <label key={m} className="row">
                <input type="checkbox" className="coche" checked={coche.has(m)} onChange={() => void cocher(m)} />
                <span className="row-main">
                  <span className="row-title" style={{ whiteSpace: 'normal', textDecoration: coche.has(m) ? 'line-through' : undefined, color: coche.has(m) ? 'var(--muted)' : undefined }}>
                    {m}
                  </span>
                </span>
              </label>
            ))}
          </div>
          {f.materiel_conseille?.length ? <p className="list-foot">Conseillé : {f.materiel_conseille.join(', ')}.</p> : null}
        </>
      )}

      {docs.length > 0 && (
        <div className="list">
          {docs.map((d) => (
            <a key={d.fichier} className="row" href={urlFichier(images, d.fichier)} target="_blank" rel="noreferrer">
              <span className="row-main">
                <span className="row-title">{d.titre}</span>
              </span>
              <span className="row-chev" aria-hidden="true" />
            </a>
          ))}
        </div>
      )}

      {aCompleter.length > 0 && <p className="list-foot">À compléter avec les documents officiels : {aCompleter.join(', ')}.</p>}
      {f.notes && <p className="list-foot">{f.notes}</p>}
    </>
  );
}

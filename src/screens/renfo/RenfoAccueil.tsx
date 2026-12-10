import { useMemo, useState } from 'react';
import { bibliotheque, categorieParId, exercices, seances } from '../../lib/renfo/data';
import { texteMinutes } from '../../lib/renfo/moteur';
import { go, href } from '../../lib/router';
import { Segmented } from '../../components/Controls';
import { Retour, Vignette } from './commun';

/** Chaque filtre : « tous » ou une valeur. */
function Filtre({ titre, valeur, options, onChange }: { titre: string; valeur: string; options: { id: string; nom: string }[]; onChange: (v: string) => void }) {
  return (
    <div className="filtre">
      <span className="filtre-titre">{titre}</span>
      <div className="chip-row" role="group" aria-label={titre}>
        {[{ id: '', nom: 'Tous' }, ...options].map((o) => (
          <button key={o.id} type="button" className={`chip${valeur === o.id ? ' on' : ''}`} aria-pressed={valeur === o.id} onClick={() => onChange(o.id)}>
            {o.nom}
          </button>
        ))}
      </div>
    </div>
  );
}

/** Accueil du Renfo : les séances, et la bibliothèque d'exercices filtrable par lieu, matériel et catégorie. */
export function RenfoAccueil({ onglet }: { onglet: 'seances' | 'exercices' }) {
  const [lieu, setLieu] = useState('');
  const [materiel, setMateriel] = useState('');
  const [categorie, setCategorie] = useState('');

  const liste = useMemo(
    () =>
      exercices
        .filter((e) => !lieu || e.lieux[lieu])
        .filter((e) => !materiel || Object.values(e.lieux).some((l) => l.materiel.includes(materiel)))
        .filter((e) => !categorie || e.categorie === categorie)
        .sort((a, b) => a.nom.localeCompare(b.nom, 'fr')),
    [lieu, materiel, categorie],
  );
  const filtre = !!(lieu || materiel || categorie);

  return (
    <main className="screen">
      <div className="screen-head">
        <Retour vers="semaine" />
      </div>
      <header className="large-head" style={{ marginTop: -12 }}>
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <span className="head-date">Renforcement musculaire</span>
          <h1 className="screen-title">Renfo</h1>
        </div>
      </header>

      <Segmented
        label="Renfo"
        value={onglet}
        options={[
          { value: 'seances', label: `Séances (${seances.length})` },
          { value: 'exercices', label: `Exercices (${exercices.length})` },
        ]}
        onChange={(v) => go('renfo', ...(v === 'exercices' ? ['exercices'] : []))}
      />

      {onglet === 'seances' ? (
        <>
          {seances.length === 0 && <p className="list-foot">Aucune séance pour l'instant. Elles s'ajoutent en déposant un fichier dans src/data/renfo/seances/ (voir le README).</p>}
          <div className="list">
            {seances.map((s) => (
              <a key={s.id} className="row" href={href('renfo', 'seance', s.id)}>
                <span className="row-main">
                  <span className="row-title">{s.titre}</span>
                  <span className="row-sub">
                    {texteMinutes(s.duree_min)}
                    {s.niveaux?.length ? ` · ${s.niveaux.length} niveaux` : ''} · {Object.keys(s.versions).map((l) => bibliotheque.lieux.find((x) => x.id === l)?.court ?? l).join(', ')}
                  </span>
                </span>
                <span className="row-chev" aria-hidden="true" />
              </a>
            ))}
          </div>
        </>
      ) : (
        <>
          <Filtre titre="Lieu" valeur={lieu} options={bibliotheque.lieux.map((l) => ({ id: l.id, nom: l.court }))} onChange={setLieu} />
          <Filtre titre="Matériel" valeur={materiel} options={bibliotheque.materiel.map((m) => ({ id: m.id, nom: m.nom }))} onChange={setMateriel} />
          <Filtre titre="Catégorie" valeur={categorie} options={bibliotheque.categories.filter((c) => exercices.some((e) => e.categorie === c.id)).map((c) => ({ id: c.id, nom: c.nom }))} onChange={setCategorie} />
          <p className="list-foot" style={{ margin: '0 4px' }}>
            {liste.length} exercice{liste.length > 1 ? 's' : ''}
            {filtre ? ' correspondent à ces filtres' : ''}
            {lieu ? ' (faisables directement dans ce lieu)' : ''}
          </p>
          <div className="list">
            {liste.map((e) => (
              <a key={e.id} className="row" href={href('renfo', 'exercice', e.id)}>
                <Vignette exercice={e} />
                <span className="row-main">
                  <span className="row-title">{e.nom}</span>
                  <span className="row-sub">
                    {categorieParId(e.categorie)?.nom ?? e.categorie} · {e.muscles.slice(0, 2).join(', ')}
                  </span>
                  {e.alerte_genou && <span className={`badge-genou ${e.alerte_genou.niveau}`}>{e.alerte_genou.niveau === 'forte' ? 'Rotule : exigeant' : 'Rotule : vigilance'}</span>}
                </span>
                <span className="row-chev" aria-hidden="true" />
              </a>
            ))}
            {liste.length === 0 && (
              <div className="row">
                <span className="row-sub">Aucun exercice avec ces filtres.</span>
              </div>
            )}
          </div>
        </>
      )}
    </main>
  );
}

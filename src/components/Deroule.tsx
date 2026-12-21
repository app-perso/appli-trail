import type { PlannedSession } from '../db/types';
import { deroule, lisible, type Etape } from '../lib/deroule';

type Z = [number, number];

/** Rythme d'une plage de zones, en un mot. */
function rythme(z?: Z) {
  if (!z) return '';
  if (z[1] <= 1) return 'très facile';
  if (z[1] <= 2) return 'facile';
  if (z[1] <= 3) return 'modéré';
  if (z[0] >= 5) return 'à fond';
  return 'soutenu';
}
const zTxt = (z?: Z) => (z ? `Z${z[0] === z[1] ? z[0] : `${z[0]}–${z[1]}`}` : '');
const niv = (z?: Z) => (z ? z[1] : 2);

/** « 6 × 30 s en côte » → « en côte » ; « 3 × (1 min plat + 4 min côte seuil) » → « 1 min plat + 4 min côte » */
function quoiEffort(e: Etape) {
  if (/lignes? droites/i.test(e.titre)) return 'accélération';
  const compo = /\(([^)]+)\)/.exec(e.titre);
  if (compo) return compo[1].replace(/\s*\b(seuil|mod[ée]r[ée]?|vma)\b/gi, '');
  return e.titre.replace(/^(dans la sortie : )?\d+\s*×\s*\d+\s*(s|min)(\s*\d+)?\s*/i, '');
}

/** Schéma : largeur = durée, hauteur = intensité. */
function Schema({ etapes }: { etapes: Etape[] }) {
  const barres: { sec: number; z: number }[] = [];
  for (const e of etapes) {
    if (e.serie)
      for (let i = 0; i < e.serie.n; i++) {
        barres.push({ sec: e.serie.effort, z: e.serie.zEffort[1] });
        if (e.serie.recup > 0) barres.push({ sec: e.serie.recup, z: 1 });
      }
    else if (e.secondes) barres.push({ sec: e.secondes, z: niv(e.zones) });
  }
  if (barres.length < 2) return null;
  return (
    <div className="dr-schema" aria-hidden="true">
      {barres.map((b, i) => (
        <span key={i} className={`z${b.z}`} style={{ flexGrow: b.sec, height: `${[0, 30, 40, 58, 80, 100][b.z]}%` }} />
      ))}
    </div>
  );
}

function Ligne({ z, label, gros, petit, fc }: { z: number; label: string; gros: string; petit: string; fc?: string }) {
  return (
    <div className="dr-ligne">
      <i className={`z${z}`} />
      <div>
        <span className="dr-label">{label}</span>
        <span className="dr-gros">
          <b>{gros}</b> {petit}
        </span>
        {fc && <span className="dr-fc">{fc}</span>}
      </div>
    </div>
  );
}

function Bloc({ e }: { e: Etape }) {
  if (e.serie) {
    const ze = e.serie.zEffort;
    return (
      <li className="dr-bloc dr-serie">
        <div className="dr-lignes">
          <Ligne z={ze[1]} label={`Effort · ${zTxt(ze)}`} gros={lisible(e.serie.effort)} petit={quoiEffort(e)} fc={e.fc && !/plus de/.test(e.fc) ? e.fc : undefined} />
          {e.serie.recup > 0 && <Ligne z={1} label="Récup" gros={lisible(e.serie.recup)} petit={e.serie.recupQuoi.replace('redescends en trottinant', 'trot en descente').replace('en trottinant doucement', 'au trot').replace('en marchant ou trottinant pour revenir au départ', 'retour en marchant')} />}
        </div>
        <div className="dr-fois">
          <b>{e.serie.n}×</b>
        </div>
      </li>
    );
  }
  return (
    <li className="dr-bloc">
      <Ligne z={niv(e.zones)} label={`${e.titre.replace(/ en endurance \(EF\)/, '')}${e.zones ? ` · ${zTxt(e.zones)}` : ''}`} gros={e.duree ?? ''} petit={e.secondes ? rythme(e.zones) : ''} fc={e.fc} />
    </li>
  );
}

/** Carte « La séance » : schéma, blocs courts, puis conseils repliés. */
export function Deroule({ s, zones }: { s: PlannedSession; zones?: number[] }) {
  const d = s.type === 'Renfo' || s.type === 'Repos' ? undefined : deroule({ title: s.title, type: s.type, instructions: s.instructions, durationMin: s.durationMin, distanceKm: s.distanceKm, elevationGain: s.elevationGain, intensity: s.intensity }, zones);
  if (!d)
    return (
      <section className="card" style={{ gap: 8 }}>
        <span className="eyebrow">Consignes</span>
        {s.instructions && <span style={{ fontSize: 15, lineHeight: 1.5, whiteSpace: 'pre-wrap' }}>{s.instructions}</span>}
        {s.note && <span className="small muted">Note : {s.note}</span>}
      </section>
    );
  const sinon = d.condition?.sinon.replace(/(\d+)\s*['’]/g, '$1\u00a0min');
  const conseils = d.etapes.flatMap((e) => [e.terrain, e.precision, e.quoi].filter(Boolean).map((t) => ({ titre: e.serie ? 'Effort' : e.titre.replace(/ en endurance \(EF\)/, ''), t: t! })));
  return (
    <section className="card deroule" aria-label="Déroulé de la séance">
      <div className="dr-haut">
        <span className="eyebrow">La séance</span>
        {d.totalMin ? <span className="dr-total">≈ {d.totalMin} min</span> : null}
      </div>
      <Schema etapes={d.etapes} />
      <ol className="dr-blocs">
        {d.etapes.map((e, i) => (
          <Bloc key={i} e={e} />
        ))}
      </ol>
      {d.condition && (
        <p className="dr-condition">
          Seulement si {d.condition.si}. Sinon : {sinon}.
        </p>
      )}
      <details className="dr-conseils">
        <summary>Conseils pour bien la faire</summary>
        <ul>
          {conseils.map((c, i) => (
            <li key={i}>
              <b>{c.titre}</b> · {c.t}
            </li>
          ))}
          {d.notes.map((n) => (
            <li key={n}>{n}</li>
          ))}
        </ul>
        {!zones?.length && <p className="muted">Renseigne ta FC repos et max dans les réglages pour voir tes fréquences cardiaques cibles.</p>}
        <p className="muted">Dans le plan : {s.instructions}</p>
      </details>
      {s.note && <span className="small muted">Note : {s.note}</span>}
    </section>
  );
}

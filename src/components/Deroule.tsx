import type { PlannedSession } from '../db/types';
import { deroule, lisible, type Etape } from '../lib/deroule';

type Z = [number, number];

/** Nom et rythme d'une plage de zones, en mots simples. */
function nomZone(z?: Z): { nom: string; rythme: string } {
  if (!z) return { nom: 'Effort', rythme: '' };
  const [a, b] = z;
  if (b <= 1) return { nom: 'Récupération', rythme: 'très facile' };
  if (b <= 2) return { nom: 'Endurance fondamentale', rythme: 'facile' };
  if (b <= 3) return { nom: 'Allure modérée', rythme: 'modéré' };
  if (a >= 5) return { nom: 'VMA', rythme: 'fort' };
  if (b >= 5) return { nom: 'Rapide', rythme: 'rapide' };
  return { nom: 'Seuil', rythme: 'soutenu' };
}
const zTxt = (z?: Z) => (z ? `Z${z[0] === z[1] ? z[0] : `${z[0]}–${z[1]}`}` : '');
const niv = (z?: Z) => (z ? z[1] : 2);
/** Texte de l'effort d'une série : « fort en côte », « 1 min plat + 4 min côte seuil »… */
function texteEffort(e: Etape, rythme: string) {
  if (/lignes? droites/i.test(e.titre)) return 'en accélérant, sans sprinter';
  const compo = /\(([^)]+)\)/.exec(e.titre);
  if (compo) return `: ${compo[1]}`;
  const reste = e.titre.replace(/^(dans la sortie : )?\d+\s*×\s*\d+\s*(s|min)(\s*\d+)?\s*/i, '');
  return `${rythme} ${reste}`.trim();
}
const sansDuree = (t: string) => t.replace(/^[^:]*:\s*/, '');

/** Schéma de la séance : chaque bloc a une largeur = sa durée, une hauteur = son intensité. */
function Schema({ etapes }: { etapes: Etape[] }) {
  const barres: { sec: number; z: number }[] = [];
  for (const e of etapes) {
    if (e.serie) {
      for (let i = 0; i < e.serie.n; i++) {
        barres.push({ sec: e.serie.effort, z: e.serie.zEffort[1] });
        if (e.serie.recup > 0) barres.push({ sec: e.serie.recup, z: 1 });
      }
    } else if (e.secondes) barres.push({ sec: e.secondes, z: niv(e.zones) });
  }
  if (barres.length < 2) return null;
  return (
    <div className="dr-schema" aria-hidden="true">
      {barres.map((b, i) => (
        <span key={i} className={`z${b.z}`} style={{ flexGrow: b.sec, height: `${[0, 28, 38, 55, 78, 100][b.z]}%` }} />
      ))}
    </div>
  );
}

function Details({ e }: { e: Etape }) {
  const infos = [e.terrain, e.precision].filter(Boolean);
  return (
    <div className="dr-details">
      {infos.map((x) => (
        <span key={x} className="dr-info">
          {x}
        </span>
      ))}
      <p>{e.quoi}</p>
      {e.repere && <p className="muted">{e.repere}</p>}
    </div>
  );
}

function Bloc({ e }: { e: Etape }) {
  const z = nomZone(e.zones);
  if (e.serie) {
    const ze = nomZone(e.serie.zEffort);
    const lignes = /lignes? droites/i.test(e.titre);
    return (
      <li className="dr-bloc serie">
        <div className="dr-serie">
          <div className="dr-ligne">
            <i className={`z${e.serie.zEffort[1]}`} />
            <div>
              <span className="dr-label">
                {lignes ? 'Lignes droites' : `${ze.nom} · ${zTxt(e.serie.zEffort)}`}
              </span>
              <span className="dr-gros">
                <b>{lisible(e.serie.effort)}</b> {texteEffort(e, ze.rythme)}
              </span>
              {e.fc && <span className="dr-fc">{e.fc}</span>}
            </div>
          </div>
          {e.serie.recup > 0 && (
            <div className="dr-ligne">
              <i className="z1" />
              <div>
                <span className="dr-label">Récupération</span>
                <span className="dr-gros">
                  <b>{lisible(e.serie.recup)}</b> {e.serie.recupQuoi}
                </span>
              </div>
            </div>
          )}
          <div className="dr-fois" aria-label={`À répéter ${e.serie.n} fois`}>
            <span>↻</span>
            <b>{e.serie.n} ×</b>
          </div>
        </div>
        <Details e={e} />
      </li>
    );
  }
  return (
    <li className="dr-bloc">
      <div className="dr-ligne">
        <i className={`z${niv(e.zones)}`} />
        <div>
          <span className="dr-label">
            {e.titre} · {zTxt(e.zones)}
          </span>
          <span className="dr-gros">
            <b>{e.duree}</b> {e.secondes ? `à un rythme ${z.rythme}` : sansDuree(e.titre)}
          </span>
          {e.fc && <span className="dr-fc">{e.fc}</span>}
        </div>
      </div>
      <Details e={e} />
    </li>
  );
}

/** Carte « La séance » : schéma, puis blocs clairs (durée, intensité, FC, répétitions), puis la consigne d'origine. */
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
  const sinon = d.condition?.sinon.replace(/(\d+)\s*['’]/g, '$1 min');
  return (
    <section className="card deroule" aria-label="Déroulé de la séance">
      <div className="dr-haut">
        <span className="eyebrow">La séance</span>
        {d.totalMin ? (
          <span className="dr-total">
            {d.totalMin} min{s.durationMin && Math.abs(s.durationMin - d.totalMin) >= 3 ? <small> (le plan arrondit à {s.durationMin} min)</small> : null}
          </span>
        ) : null}
      </div>
      {d.condition && (
        <div className="dr-condition">
          <span>
            <b>À faire si</b> {d.condition.si}.
          </span>
          <span>
            <b>Sinon</b>, remplace par : {sinon}.
          </span>
        </div>
      )}
      <Schema etapes={d.etapes} />
      <ol className="dr-blocs">
        {d.etapes.map((e, i) => (
          <Bloc key={i} e={e} />
        ))}
      </ol>
      {d.notes.length > 0 && (
        <ul className="dr-notes">
          {d.notes.map((n) => (
            <li key={n}>{n}</li>
          ))}
        </ul>
      )}
      {!zones?.length && <span className="small muted">Renseigne ta FC repos et max dans les réglages pour voir tes fréquences cardiaques cibles.</span>}
      <details className="dr-plan">
        <summary>Consigne d’origine du plan</summary>
        <span>{s.instructions}</span>
      </details>
      {s.note && <span className="small muted">Note : {s.note}</span>}
    </section>
  );
}

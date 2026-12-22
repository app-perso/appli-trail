// Fabrique un vrai fichier .fit de test (séance factice, aucune donnée personnelle) :
// échauffement, N efforts en côte avec récup en redescendant, retour au calme, un tour (lap) par partie.
// Chaque tour porte aussi une position GPS factice : l'appli doit l'ignorer.
import { FitEncoder, FitBaseType as B } from 'fit-file-parser/encoder';

const U8 = B.Uint8;
const U16 = B.Uint16;
const U32 = B.Uint32;
const f = (number, size, baseType, value) => ({ number, size, baseType, value });

/**
 * @param {{ debut?: Date, echauffementS?: number, n?: number, effortS?: number, recupS?: number, calmeS?: number, sansTours?: boolean, fatigue?: number }} o
 */
export function fabriquerFit(o = {}) {
  const debut = o.debut ?? new Date('2027-01-05T08:00:00Z');
  const parties = [{ s: o.echauffementS ?? 1200, genre: 'calme' }];
  for (let i = 0; i < (o.n ?? 10); i++) {
    parties.push({ s: o.effortS ?? 45, genre: 'effort', i });
    parties.push({ s: o.recupS ?? 60, genre: 'recup', i });
  }
  parties.push({ s: o.calmeS ?? 600, genre: 'calme' });
  const fatigue = o.fatigue ?? 1;
  const t0 = FitEncoder.toFitTimestamp(debut);
  const enc = new FitEncoder();
  enc.writeMessage(0, [f(0, 1, B.Enum, 4), f(1, 2, U16, 23), f(4, 4, U32, t0)], 0);

  let t = 0;
  let dist = 0;
  let alt = 50;
  let hr = 110;
  const tours = [];
  for (const p of parties) {
    const d0 = dist;
    const a0 = alt;
    let hrMax = 0;
    let hrSom = 0;
    let up = 0;
    let down = 0;
    for (let k = 0; k < p.s; k++) {
      if (p.genre === 'effort') {
        dist += 2.6;
        alt += 0.27 - p.i * 0.004 * fatigue; // un peu moins vite à chaque répétition
        up += 0.27 - p.i * 0.004 * fatigue;
        hr = Math.min(hr + 1.2, 168 + p.i * 1.2 * fatigue);
      } else if (p.genre === 'recup') {
        dist += 1.8;
        const dd = ((o.effortS ?? 45) * 0.25) / p.s;
        alt -= dd;
        down += dd;
        hr = Math.max(hr - 0.9, 128 + p.i * 1.0 * fatigue);
      } else {
        dist += 2.8;
        hr += (140 - hr) * 0.05;
      }
      hrMax = Math.max(hrMax, hr);
      hrSom += hr;
      t += 1;
      enc.writeMessage(20, [f(253, 4, U32, t0 + t), f(2, 2, U16, Math.round((alt + 500) * 5)), f(3, 1, U8, Math.round(hr)), f(5, 4, U32, Math.round(dist * 100))], 1);
    }
    tours.push({ debut: t - p.s, s: p.s, dist: dist - d0, up: Math.round(up), down: Math.round(down), hrMoy: Math.round(hrSom / p.s), hrMax: Math.round(hrMax), alt: alt - a0 });
  }
  if (!o.sansTours)
    for (const l of tours)
      enc.writeMessage(
        19,
        [
          f(253, 4, U32, t0 + l.debut + l.s),
          f(2, 4, U32, t0 + l.debut),
          f(3, 4, B.Sint32, 579000000), // position factice : ne doit jamais être lue
          f(7, 4, U32, l.s * 1000),
          f(8, 4, U32, l.s * 1000),
          f(9, 4, U32, Math.round(l.dist * 100)),
          f(15, 1, U8, l.hrMoy),
          f(16, 1, U8, l.hrMax),
          f(17, 1, U8, 85),
          f(21, 2, U16, l.up),
          f(22, 2, U16, l.down),
        ],
        2,
      );
  enc.writeMessage(
    18,
    [f(253, 4, U32, t0 + t), f(2, 4, U32, t0), f(5, 1, B.Enum, 1), f(6, 1, B.Enum, 0), f(7, 4, U32, t * 1000), f(8, 4, U32, t * 1000), f(9, 4, U32, Math.round(dist * 100)), f(16, 1, U8, 150), f(17, 1, U8, 185)],
    3,
  );
  return enc.close();
}

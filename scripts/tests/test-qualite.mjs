// Tests des séances de qualité : tours du .fit, découpage automatique, indicateurs, comparaison.
// Lancer : npm run test-qualite
import assert from 'node:assert/strict';
import FitParser from 'fit-file-parser';
import { fabriquerFit } from './fabrique-fit.mjs';
import { summarizeFit } from '../../src/lib/fit.ts';
import { analyser, associer, comparer, effortsPrevus } from '../../src/lib/qualite.ts';

const ZONES = [100, 125, 138, 151, 164, 177];
const lire = async (buf) => summarizeFit(await new FitParser({ force: true, speedUnit: 'm/s', lengthUnit: 'm', mode: 'list' }).parseAsync(Buffer.from(buf)), ZONES);
const PREVUE = { title: 'VMA en côte', instructions: `20' EF · 10 × 45" côte / 1' · 10' EF`, durationMin: 50 };

let ok = 0;
async function test(nom, fn) {
  try {
    await fn();
    ok++;
    console.log(`✓ ${nom}`);
  } catch (e) {
    console.log(`✗ ${nom}\n  ${e.stack ?? e}`);
    process.exitCode = 1;
  }
}

const s = await lire(fabriquerFit());
const prevus = effortsPrevus(PREVUE);

await test('tours extraits : durée, distance, D+, D−, allure, m/h, FC, cadence', () => {
  assert.equal(s.tours.length, 22, '1 échauffement + 10 × (effort + récup) + 1 calme');
  const e = s.tours[1];
  assert.equal(e.dureeS, 45);
  assert.ok(e.distanceM > 100 && e.dplus >= 10 && e.vamMH > 800, JSON.stringify(e));
  assert.ok(e.allureSKm > 0 && e.fcMoy > 140 && e.fcMax >= e.fcMoy && e.fcFin > 0);
  assert.equal(e.cadence, 170, 'cadence d’une jambe doublée');
  assert.ok(s.tours[2].dmoins >= 10, 'la récup redescend');
});
await test('aucune coordonnée GPS dans les tours', () => {
  assert.ok(!/lat|long|position/i.test(JSON.stringify(s.tours)));
});
await test('plan « 10 × 45" côte / 1 min » → 10 efforts attendus', () => {
  assert.equal(prevus.length, 10);
  assert.deepEqual(prevus[0], { effortS: 45, recupS: 60, cote: true });
});
await test('découpage automatique : échauffement, 10 efforts, 10 récups, calme', () => {
  const a = associer(s.tours, prevus);
  assert.equal(a.confiance, 'ok', a.message);
  assert.equal(a.roles[0], 'echauffement');
  assert.equal(a.roles.filter((r) => r === 'effort').length, 10);
  assert.equal(a.roles.filter((r) => r === 'recup').length, 10);
  assert.equal(a.roles.at(-1), 'calme');
});
await test('découpage qui ne colle pas : signalé « partiel »', () => {
  const t = [...s.tours];
  t.splice(3, 2, { ...t[3], dureeS: t[3].dureeS + t[4].dureeS }); // la montre a fusionné un effort et une récup
  const a = associer(t, prevus);
  assert.equal(a.confiance, 'partiel');
  assert.match(a.message, /9 efforts trouvés sur 10/);
});
let an;
await test('indicateurs : régularité, dérive, FC de récup', () => {
  an = analyser(s.tours, associer(s.tours, prevus).roles, prevus);
  assert.equal(an.mesure, 'vam');
  assert.equal(an.reps.length, 10);
  assert.equal(an.reps[0].prevuS, 45);
  assert.ok(an.regularitePct > 0 && an.regularitePct < 30, String(an.regularitePct));
  assert.ok(an.deriveFc > 0, 'la FC monte au fil des répétitions');
  assert.ok(an.deriveValeurPct < 0, 'un peu moins vite à la fin');
  assert.ok(an.recupFcFin > 100 && an.recupBaisse > 0);
});
await test('comparaison avec la même séance la semaine d’avant', () => {
  const s2Promise = lire(fabriquerFit({ debut: new Date('2026-12-29T08:00:00Z'), fatigue: 3 }));
  return s2Promise.then((s2) => {
    const avant = analyser(s2.tours, associer(s2.tours, prevus).roles, prevus);
    const c = comparer(an, '2027-01-05', 'VMA en côte', [{ date: '2026-12-29', titre: 'VMA en côte', analyse: avant }]);
    assert.ok(c, 'comparaison trouvée');
    assert.equal(c.date, '2026-12-29');
    assert.match(c.phrase, /^[+−±][\d,]+ % de vitesse ascensionnelle pour la même FC$/);
    assert.ok(c.ecartPct > 0, 'mieux que la semaine d’avant (moins de fatigue)');
  });
});
await test('.fit sans tours : liste vide (l’appli le signale, résumé gardé)', async () => {
  const x = await lire(fabriquerFit({ sansTours: true }));
  assert.equal(x.tours.length, 0);
  assert.ok(x.distanceKm > 5 && x.durationMin > 40);
});

console.log(`\n${ok} réussis`);

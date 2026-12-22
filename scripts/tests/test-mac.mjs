// Test de bout en bout des commandes du Mac, avec un faux dépôt GitHub et un plan Excel FACTICE.
// npm run test-mac   (aucune vraie donnée, rien ne sort de la machine)
import assert from 'node:assert/strict';
import { execFile, execFileSync } from 'node:child_process';
import { promisify } from 'node:util';
import { copyFileSync, existsSync, mkdtempSync, readFileSync, readdirSync, writeFileSync, utimesSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { demarrerFauxGithub } from './faux-github.mjs';
import { Coffre } from '../../src/lib/prive/coffre.ts';
import { Classeur } from '../mac/xlsx.ts';

const gh = await demarrerFauxGithub({ port: 8796, jeton: 'jeton-factice' });
const tmp = mkdtempSync(join(tmpdir(), 'appli-trail-test-mac-'));
const dossier = join(tmp, 'Plan trail Claude');
execFileSync('mkdir', ['-p', dossier]);
const xlsx = join(dossier, 'Plan_factice_test.xlsx');
copyFileSync(new URL('./fixtures/Plan_factice_test.xlsx', import.meta.url).pathname, xlsx);
const env = { ...process.env, APPLI_TRAIL_API: gh.url, APPLI_TRAIL_SECRETS: join(tmp, 'secrets.json'), APPLI_TRAIL_DOSSIER: dossier, APPLI_TRAIL_JETON: 'jeton-factice' };
// asynchrone : le faux GitHub tourne dans ce même processus et doit pouvoir répondre
const npm = async (script, ...args) => {
  try {
    const r = await promisify(execFile)('npm', ['run', '-s', script, '--', ...args], { env, encoding: 'utf8' });
    return { sortie: r.stdout + r.stderr, code: 0 };
  } catch (e) {
    return { sortie: String(e.stdout) + String(e.stderr), code: e.code };
  }
};
let n = 0;
const test = async (nom, f) => {
  await f();
  n++;
  console.log('✓', nom);
};
const secrets = () => JSON.parse(readFileSync(env.APPLI_TRAIL_SECRETS, 'utf8'));
const coffre = () => Coffre.ouvrir({ depot: 'app-perso/appli-trail-data', jeton: 'jeton-factice', api: gh.url }, secrets()['mot-de-passe']);

await test('init-donnees : jeton, mot de passe, données de départ et plan envoyés chiffrés', async () => {
  const initial = join(dossier, 'appli-trail-donnees-initiales.json');
  writeFileSync(initial, JSON.stringify({ format: 'appli-trail-donnees-initiales', fichiers: { 'profil/profil.json.enc': { format: 'appli-trail-profil', version: 'factice', villes: ['Ville factice'] } } }));
  const r = await npm('init-donnees', '--sans-qr');
  assert.equal(r.code, 0, r.sortie);
  assert.match(r.sortie, /Plan envoyé/);
  assert.ok(gh.fichiers.has('cle.json') && gh.fichiers.has('plan/plan.json.enc'));
  assert.ok(!gh.fichiers.get('plan/plan.json.enc').texte.includes('factice'), 'plan chiffré');
  assert.match(secrets()['mot-de-passe'], /^[\w-]{32}$/);
  assert.ok(!existsSync(initial), 'fichier de départ effacé du Mac après envoi');
  assert.ok(!gh.fichiers.get('profil/profil.json.enc').texte.includes('Ville factice'), 'profil chiffré');
  assert.deepEqual((await (await coffre()).lire('profil/profil.json.enc')).villes, ['Ville factice']);
  const plan = await (await coffre()).lire('plan/plan.json.enc');
  assert.equal(plan.semaines.length, 2);
  const renfo = plan.semaines[0].seances.find((s) => s.type === 'renfo' && s.renfo.fiche === 'Renfo salle factice');
  assert.equal(renfo.renfo.exercices.find((e) => e.id === 'presse-unilaterale').charge, '9 kg', 'progression de la semaine appliquée');
  assert.equal(plan.semaines[0].seances.find((s) => s.titre === 'Descente niveau 1').renfo.niveau, 1);
  assert.equal(plan.semaines[0].seances.find((s) => s.titre === 'EF factice').dmoins, 100, 'formule =J5 recalculée');
});

await test('synchronise-plan : résumé des changements', async () => {
  const wb = await Classeur.ouvrir(readFileSync(xlsx));
  await wb.ecrire(wb.feuille('Séances'), { H5: 50 });
  writeFileSync(xlsx, await wb.enregistrer());
  utimesSync(xlsx, new Date(), new Date());
  const r = await npm('synchronise-plan');
  assert.equal(r.code, 0, r.sortie);
  assert.match(r.sortie, /EF factice.*durée 45 min → 50 min/);
  const plan = await (await coffre()).lire('plan/plan.json.enc');
  assert.ok(plan.changements.some((c) => /50 min/.test(c)));
  assert.equal([...gh.fichiers.keys()].filter((k) => k.startsWith('plan/versions/')).length >= 1, true);
});

await test('synchronise-plan sans changement : rien envoyé', async () => assert.match((await npm('synchronise-plan')).sortie, /Aucun changement/));

await test('récupère ma semaine : CSV + Excel rempli + sauvegarde, reste intact', async () => {
  const c = await coffre();
  const plan = await c.lire('plan/plan.json.enc');
  const ref = (titre) => plan.semaines[0].seances.find((s) => s.titre === titre).ref;
  const envoi = (date, id, o) => c.ecrire(`realise/seances/${date}_${id}.json.enc`, { format: 'appli-trail-seance', id, date, ...o }, 'test');
  await envoi('2027-01-05', 'a1', { type: 'Running', prevu: { ref: ref('Côtes factices'), titre: 'Côtes factices' }, fait: true, realise: { duree_min: 47, km: 8.2, dplus: 210, fc_moy: 150 }, ressentis: { plaisir: 7, sensations: 4 }, rotule: 2,
    tours: [
      { n: 1, role: 'echauffement', role_texte: 'Échauf.', dureeS: 1200, distanceM: 3400, dplus: 20, dmoins: 18, allureSKm: 353, fcMoy: 140, fcMax: 148, fcFin: 146 },
      { n: 2, role: 'effort', role_texte: 'Effort', dureeS: 45, distanceM: 117, dplus: 12, dmoins: 0, allureSKm: 385, vamMH: 955, fcMoy: 161, fcMax: 168, fcFin: 168, cadence: 172 },
      { n: 3, role: 'recup', role_texte: 'Récup', dureeS: 60, distanceM: 108, dplus: 0, dmoins: 11, fcMoy: 142, fcMax: 167, fcFin: 128 },
      { n: 4, role: 'effort', role_texte: 'Effort', dureeS: 46, distanceM: 115, dplus: 12, dmoins: 0, vamMH: 930, fcMoy: 165, fcMax: 172, fcFin: 172 },
    ],
    analyse: { mesure: 'vitesse ascensionnelle (m/h)', repetitions: [{ n: 1, prevuS: 45 }, { n: 2, prevuS: 45 }], regularite_pct: 2.6, regularite: 'très régulier', derive_fc_bpm: 4, derive_valeur_pct: -2.6, fc_fin_recup: 128, baisse_fc_recup: 40, comparaison: { date: '2026-12-29', ecartPct: 4, phrase: '+4 % de vitesse ascensionnelle pour la même FC' } },
  });
  await envoi('2027-01-07', 'a4', { type: 'Running', prevu: { titre: 'Seuil sans tours' }, fait: true, realise: { duree_min: 40 }, sans_tours: true });
  await envoi('2027-01-06', 'a2', { type: 'Renfo', prevu: { ref: ref('Renfo salle factice'), titre: 'Renfo salle factice' }, fait: true, ressentis: { sensations: 3 }, rotule: 1, renfo: [{ nom: 'Presse unilatérale', reps: '3×8', chargeKg: 9.5 }] });
  await envoi('2027-01-08', 'a3', { type: 'Running', prevu: { ref: ref('Footing factice'), titre: 'Footing factice' }, fait: false });
  await c.ecrire('realise/checkins/2027-01-05.json.enc', { format: 'appli-trail-checkin', date: '2027-01-05', sommeil: { coucher: '22:45', lever: '06:50', qualite: 4 }, rotule: 0 }, 'test');
  const avant = await Classeur.ouvrir(readFileSync(xlsx));
  const r = await npm('recupere-semaine', '--semaine', '2027-01-07');
  assert.equal(r.code, 0, r.sortie);
  assert.match(r.sortie, /3 séance\(s\) faite\(s\) sur 6 prévue\(s\), 1 sautée/);
  const csv = readFileSync(join(dossier, 'Semaine_2027-01-04.csv'), 'utf8');
  assert.match(csv, /Côtes factices;.*;Oui;47;8,2;210/);
  assert.match(csv, /Presse unilatérale 3×8 @ 9,5 kg/);
  assert.match(csv, /22:45;06:50;4/);
  const tours = readFileSync(join(dossier, 'Semaine_2027-01-04_tours.csv'), 'utf8');
  assert.match(tours, /2027-01-05;Côtes factices;2;Effort;1;45;45;117;12;0;6:25;955;161;168;168;172/);
  assert.match(tours, /2027-01-05;Côtes factices;3;Récup;;60;/);
  assert.ok(!/lat|long|position/i.test(tours), 'aucune coordonnée');
  assert.match(r.sortie, /Séances de qualité :/);
  assert.match(r.sortie, /« Côtes factices » : 2 efforts · régularité 2,6 % \(très régulier\) · dérive \+4 bpm \/ −2,6 % · FC fin de récup 128 \(−40\) · \+4 % de vitesse ascensionnelle pour la même FC vs 2026-12-29/);
  assert.match(r.sortie, /« Seuil sans tours » : \.fit sans tours, résumé global seulement/);
  const apres = await Classeur.ouvrir(readFileSync(xlsx));
  const se = apres.feuille('Séances');
  assert.equal(se.valeur('N3'), 'Oui');
  assert.equal(se.valeur('O3'), 4);
  assert.equal(se.valeur('P3'), 2);
  assert.equal(se.valeur('N4'), 'Oui');
  assert.equal(se.valeur('N6'), 'Non');
  assert.equal(se.valeur('O6'), undefined, 'pas de sensations pour une séance non faite');
  // tout le reste est identique
  for (const f of avant.feuilles) {
    const g = apres.feuille(f.nom);
    for (const [ref, cel] of f.cellules) {
      if (f.nom === 'Séances' && /^[NOP]\d+$/.test(ref)) continue;
      assert.deepEqual(g.cellules.get(ref), cel, `${f.nom}!${ref} inchangée`);
    }
  }
  assert.equal(se.cellules.get('N2').s, avant.feuille('Séances').cellules.get('N2').s, 'style gardé');
  assert.ok(apres.zip.file('xl/charts/chart1.xml'), 'graphique conservé');
  assert.ok(readdirSync(dossier).some((f) => /sauvegarde/.test(f)), 'copie de sauvegarde');
});

await test('synchro complète', async () => {
  const r = await npm('synchro-complete', '--semaine', '2027-01-07');
  assert.equal(r.code, 0, r.sortie);
  assert.match(r.sortie, /Résumé/);
  assert.match(r.sortie, /Signal : OK/);
});

await test('envoie les fiches des courses : textes + images chiffrés, index à jour', async () => {
  const d = join(dossier, 'courses', 'ultra-factice');
  execFileSync('mkdir', ['-p', d]);
  writeFileSync(join(d, 'fiche.json'), JSON.stringify({ nom: 'Ultra factice', distance_km: 70 }));
  writeFileSync(join(d, 'profil.png'), Buffer.from([137, 80, 78, 71]));
  const r = await npm('envoie-fiches-courses');
  assert.equal(r.code, 0, r.sortie);
  assert.match(r.sortie, /1 fiche envoyée/);
  assert.ok(!gh.fichiers.get('courses/fiches/ultra-factice.json.enc').texte.includes('Ultra factice'), 'fiche chiffrée');
  const f = await (await coffre()).lire('courses/fiches/ultra-factice.json.enc');
  assert.equal(f.fiche.id, 'ultra-factice');
  assert.match(f.images['profil.png'], /^data:image\/png;base64,/);
  assert.deepEqual((await (await coffre()).lire('courses/fiches/index.json.enc')).ids, ['ultra-factice']);
});

await test('jeton faux → message clair, aucune donnée affichée', async () => {
  const s = secrets();
  writeFileSync(env.APPLI_TRAIL_SECRETS, JSON.stringify({ ...s, jeton: 'faux' }));
  const r = await npm('recupere-semaine');
  assert.equal(r.code, 1);
  assert.match(r.sortie, /Jeton GitHub refusé/);
  writeFileSync(env.APPLI_TRAIL_SECRETS, JSON.stringify({ ...s, 'mot-de-passe': 'faux' }));
  assert.match((await npm('synchronise-plan')).sortie, /Mot de passe de chiffrement incorrect/);
  writeFileSync(env.APPLI_TRAIL_SECRETS, JSON.stringify(s));
});

await test('changer le mot de passe : tout est rechiffré', async () => {
  const ancien = secrets()['mot-de-passe'];
  const r = await npm('changer-mot-de-passe');
  assert.equal(r.code, 0, r.sortie);
  assert.notEqual(secrets()['mot-de-passe'], ancien);
  assert.ok((await (await coffre()).lire('plan/plan.json.enc')).semaines);
  await assert.rejects(Coffre.ouvrir({ depot: 'app-perso/appli-trail-data', jeton: 'jeton-factice', api: gh.url }, ancien));
});

assert.ok(!existsSync(join(process.cwd(), 'Semaine_2027-01-04.csv')), 'rien écrit dans le dépôt');
gh.fermer();
console.log(`\n${n} tests réussis`);

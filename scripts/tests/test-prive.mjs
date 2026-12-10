// Tests du chiffrement et de l'accès au dépôt privé (avec le faux GitHub). npm run test-prive
import assert from 'node:assert/strict';
import { demarrerFauxGithub } from './faux-github.mjs';
import { creerFichierCle, chiffrerJson, dechiffrerJson, genererMotDePasse, ouvrirFichierCle } from '../../src/lib/prive/chiffre.ts';
import { Coffre, CHEMINS } from '../../src/lib/prive/coffre.ts';
import { Depot } from '../../src/lib/prive/depot.ts';
import { ErreurPrive } from '../../src/lib/prive/erreurs.ts';

let ok = 0;
const test = async (nom, f) => {
  await f();
  ok++;
  console.log('✓', nom);
};
const erreur = async (f, code) => {
  try {
    await f();
  } catch (e) {
    assert.ok(e instanceof ErreurPrive, `ErreurPrive attendue, reçu ${e}`);
    assert.equal(e.code, code);
    return;
  }
  assert.fail(`erreur « ${code} » attendue`);
};

const mdp = genererMotDePasse();
await test('mot de passe fort', () => assert.match(mdp, /^[A-Za-z0-9_-]{32}$/));
const { fichier, cle } = await creerFichierCle(mdp, 1000);
await test('chiffre / déchiffre', async () => {
  const t = await chiffrerJson(cle, { séance: 'EF', rotule: 2, é: '✓' }, 'a/b.json.enc');
  assert.ok(!t.includes('EF') && !t.includes('rotule'));
  assert.deepEqual(await dechiffrerJson(cle, t, 'a/b.json.enc'), { séance: 'EF', rotule: 2, é: '✓' });
});
await test('chemin lié au chiffrement', async () => {
  const t = await chiffrerJson(cle, { x: 1 }, 'a.json.enc');
  await erreur(() => dechiffrerJson(cle, t, 'b.json.enc'), 'mot-de-passe');
});
await test('mauvais mot de passe refusé', () => erreur(() => ouvrirFichierCle(fichier, 'faux'), 'mot-de-passe'));
await test('bon mot de passe accepté', async () => assert.ok(await ouvrirFichierCle(fichier, mdp)));

const gh = await demarrerFauxGithub({ port: 8791 });
const conf = { depot: 'app-perso/appli-trail-data', jeton: 'jeton-de-test', api: gh.url };
await test('jeton faux → message clair', () => erreur(() => new Depot({ ...conf, jeton: 'faux' }).verifier(), 'jeton'));
await test('jeton absent → message clair', () => erreur(async () => new Depot({ ...conf, jeton: '' }), 'jeton'));
await test('dépôt inconnu → message clair', () => erreur(() => new Depot({ ...conf, depot: 'x/y' }).verifier(), 'depot'));
await test('cle.json absent → message clair', () => erreur(() => Coffre.ouvrir(conf, mdp), 'format'));
const d = new Depot(conf);
await d.ecrire(CHEMINS.cle, JSON.stringify(fichier), 'init');
const coffre = await Coffre.ouvrir(conf, mdp);
await test('écrit / relit un fichier chiffré', async () => {
  await coffre.ecrire(CHEMINS.checkin('2026-12-10'), { sommeil: 4 }, 'check-in');
  assert.deepEqual(await coffre.lire(CHEMINS.checkin('2026-12-10')), { sommeil: 4 });
  assert.ok(!gh.fichiers.get(CHEMINS.checkin('2026-12-10')).texte.includes('sommeil'));
});
await test('remplace sans connaître le sha', async () => {
  await coffre.ecrire(CHEMINS.checkin('2026-12-10'), { sommeil: 5 }, 'check-in');
  assert.deepEqual(await coffre.lire(CHEMINS.checkin('2026-12-10')), { sommeil: 5 });
});
await test('liste un dossier', async () => assert.deepEqual((await d.lister(CHEMINS.checkins)).map((e) => e.name), ['2026-12-10.json.enc']));
await test('dossier absent → liste vide', async () => assert.deepEqual(await d.lister('rien'), []));
await test('mauvais mot de passe sur le dépôt', () => erreur(() => Coffre.ouvrir(conf, 'faux'), 'mot-de-passe'));
await test('gros fichier (> 1 Mo)', async () => {
  const gros = 'x'.repeat(1_200_000);
  await coffre.ecrire('courses/gpx/test.gpx.enc', { gpx: gros }, 'gpx');
  assert.equal((await coffre.lire('courses/gpx/test.gpx.enc')).gpx.length, gros.length);
});
await test('pas de réseau → message clair', () => erreur(() => new Depot({ ...conf, api: 'http://localhost:1' }).verifier(), 'reseau'));
gh.fermer();
console.log(`\n${ok} tests réussis`);

// Test de bout en bout de l'appli avec un faux dépôt privé (données factices, rien ne sort de la machine).
// Prérequis : npm run build && npx vite preview --port 4173   puis : npm run test-e2e
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { demarrerFauxGithub } from './faux-github.mjs';
import { creerFichierCle, texteVersBase64 } from '../../src/lib/prive/chiffre.ts';
import { Coffre } from '../../src/lib/prive/coffre.ts';
import { Depot } from '../../src/lib/prive/depot.ts';

const { chromium, devices } = createRequire(import.meta.url)('playwright');
const APPLI = process.env.APPLI ?? 'http://localhost:4173/appli-trail/';
const MDP = 'mot-de-passe-de-test-factice-123';
const SORTIE = process.env.CAPTURES; // dossier de captures (facultatif)

const gh = await demarrerFauxGithub({ port: 8788 });
const conf = { depot: 'app-perso/appli-trail-data', jeton: 'jeton-de-test', api: gh.url };
const { fichier } = await creerFichierCle(MDP, 1000);
await new Depot(conf).ecrire('cle.json', JSON.stringify(fichier), 'init');
export const coffre = await Coffre.ouvrir(conf, MDP);
const code = (j, m) => 'appli-trail-config:' + texteVersBase64(JSON.stringify({ d: conf.depot, j, m, a: gh.url }));

const navigateur = await chromium.launch();
const ctx = await navigateur.newContext({ ...devices['iPhone 13'], locale: 'fr-FR', timezoneId: 'Europe/Paris', deviceScaleFactor: 1 });
const p = await ctx.newPage();
p.setDefaultTimeout(15000);
const erreurs = [];
p.on('pageerror', (e) => erreurs.push(e.message));
const capture = async (nom) => SORTIE && p.screenshot({ path: `${SORTIE}/${nom}.png`, fullPage: true });
let n = 0;
const etape = async (nom, f) => {
  await f();
  n++;
  console.log('✓', nom);
};

const connecter = async (texte) => {
  await p.goto(APPLI + '#/reglages');
  await p.getByRole('button', { name: /Coller le code/ }).click();
  await p.getByRole('textbox', { name: 'Code de configuration' }).fill(texte);
  await p.getByRole('button', { name: 'Connecter' }).click();
  await p.waitForSelector('[role=status]');
  return p.locator('[role=status]').innerText();
};

await p.goto(APPLI);
await p.waitForTimeout(1200);

await etape('sans configuration : appli utilisable, aucun message d’erreur', async () => {
  await p.goto(APPLI + '#/reglages');
  await p.getByText('Non configuré').waitFor();
});
await etape('mauvais jeton → message clair', async () => assert.match(await connecter(code('faux', MDP)), /Jeton GitHub refusé/));
await etape('mauvais mot de passe → message clair', async () => assert.match(await connecter(code('jeton-de-test', 'faux')), /Mot de passe de chiffrement incorrect/));
await etape('code illisible → message clair', async () => assert.match(await connecter('bonjour'), /illisible/));
await etape('bon code → connecté', async () => {
  assert.match(await connecter(code('jeton-de-test', MDP)), /connecté/);
  await p.waitForTimeout(800);
  await capture('reglages-connecte');
  const corps = await p.locator('body').innerText();
  assert.match(corps, /Connecté au dépôt privé/);
  assert.ok(!corps.includes(MDP) && !corps.includes('jeton-de-test'), 'ni jeton ni mot de passe affichés');
});
await etape('le mot de passe n’est pas stocké sur le téléphone', async () => {
  const brut = await p.evaluate(async () => {
    const r = indexedDB.open('appli-trail');
    await new Promise((o) => (r.onsuccess = o));
    const q = r.result.transaction('prive').objectStore('prive').getAll();
    await new Promise((o) => (q.onsuccess = o));
    return JSON.stringify(q.result.map((x) => ({ ...x, cle: typeof x.cle })));
  });
  assert.ok(!brut.includes(MDP));
});

// Les étapes suivantes (plan, envois) s'ajoutent ici.
const suite = process.env.SUITE ? await import(process.env.SUITE) : null;
if (suite) await suite.default({ p, gh, coffre, etape, capture, APPLI });

assert.deepEqual(erreurs, [], 'aucune erreur JavaScript');
console.log(`\n${n} étapes réussies`);
await navigateur.close();
gh.fermer();

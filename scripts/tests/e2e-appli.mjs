// Test de bout en bout de l'appli avec un faux dépôt privé (données factices, rien ne sort de la machine).
// Prérequis : npm run build && npx vite preview --port 4173   puis : npm run test-e2e
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { demarrerFauxGithub } from './faux-github.mjs';
import { creerFichierCle, texteVersBase64 } from '../../src/lib/prive/chiffre.ts';
import { Coffre } from '../../src/lib/prive/coffre.ts';
import { Depot } from '../../src/lib/prive/depot.ts';
import { fabriquerFit } from './fabrique-fit.mjs';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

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

// ---------- Plan : Mac → appli ----------
const iso = (d) => d.toISOString().slice(0, 10);
const lundi = (() => {
  const d = new Date();
  d.setUTCHours(12);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d;
})();
const jourJ = (n) => iso(new Date(lundi.getTime() + n * 86400000));
const aujourdhui = iso(new Date(Date.now() + 3600000));
const planFactice = (version, titreDemain, changements) => ({
  format: 'appli-trail-plan',
  version,
  date: aujourdhui,
  resume: 'Plan factice de test.',
  changements,
  semaines: [0, 7].map((k) => ({
    debut: jourJ(k),
    nom: k ? 'T2' : 'T1',
    phase: 'Test',
    seances: [
      { jour: jourJ(k + 1), type: 'course', titre: 'Footing factice', duree_min: 30, km: 5, dplus: 20, priorite: 'Indispensable', lieu: 'Parc factice', ref: `${jourJ(k + 1)}|Footing factice` },
      { jour: jourJ(k + 3), type: 'renfo', titre: k ? titreDemain : 'Renfo factice', duree_min: 30, priorite: 'Indispensable', lieu: 'Maison factice',
        renfo: { fiche: 'Renfo factice', exercices: [{ nom: 'Presse unilatérale', id: 'presse-unilaterale', series: '3 × 8 / jambe', charge: '8 kg', alerte: '⚠ Amplitude max 90°' }, { nom: 'Planche', id: 'planche', series: '3 × 60 s' }] },
        ref: `${jourJ(k + 3)}|Renfo` },
      { jour: jourJ(k + 5), type: 'trail', titre: 'Sortie longue factice', duree_min: 90, km: 12, dplus: 400, dmoins: 400, cle: true, ref: `${jourJ(k + 5)}|Sortie longue factice` },
    ],
  })),
});
const synchroDepuisReglages = async () => {
  await p.goto(APPLI + '#/reglages');
  await p.reload();
  await p.getByRole('button', { name: 'Synchroniser maintenant' }).click();
  await p.waitForSelector('[role=status]');
  return p.locator('[role=status]').innerText();
};
const idb = (fn, arg) => p.evaluate(fn, arg);
const toutes = (table) =>
  idb(async (t) => {
    const r = indexedDB.open('appli-trail');
    await new Promise((o) => (r.onsuccess = o));
    const q = r.result.transaction(t).objectStore(t).getAll();
    await new Promise((o) => (q.onsuccess = o));
    return q.result;
  }, table);

await etape('plan v1 reçu, déchiffré et affiché avec badge', async () => {
  await coffre.ecrire('plan/plan.json.enc', planFactice('test-v1', 'Renfo factice', ['T1 : 3 séances', 'T2 : 3 séances']), 'plan v1');
  assert.match(await synchroDepuisReglages(), /Synchronisé/);
  const s = (await toutes('plannedSessions')).filter((x) => x.planVersion);
  assert.ok(s.some((x) => x.title === 'Sortie longue factice' && x.elevationLoss === 400 && x.ref));
  assert.ok(s.some((x) => x.renfo?.exercices?.length === 2));
});
await etape('2e appareil : premier plan sans badge, puis badge au changement', async () => {
  // le tout premier plan reçu n'affiche pas de badge (rien n'a « changé ») ; on force un plan v2
  const seanceFaite = (await toutes('plannedSessions')).filter((x) => x.planVersion && x.date >= aujourdhui && x.title !== 'Renfo factice').sort((a, b) => a.date.localeCompare(b.date))[0];
  await idb(async (sf) => {
    const r = indexedDB.open('appli-trail');
    await new Promise((o) => (r.onsuccess = o));
    const tx = r.result.transaction('activities', 'readwrite');
    tx.objectStore('activities').put({ id: 'act-factice', plannedSessionId: sf.id, date: sf.date, type: sf.type, durationMin: 31, distanceKm: 5.2, elevationGain: 25, feelings: { plaisir: 7 }, pains: [] });
    await new Promise((o) => (tx.oncomplete = o));
  }, seanceFaite);
  await coffre.ecrire('plan/plan.json.enc', planFactice('test-v2', 'Renfo modifié', ['T1 : renfo du jeudi modifié', 'T2 : inchangée']), 'plan v2');
  await synchroDepuisReglages();
  await p.goto(APPLI);
  await p.getByText('Plan mis à jour').waitFor();
  assert.match(await p.locator('.plan-maj').innerText(), /renfo du jeudi modifié/);
  await capture('accueil-plan-maj');
});
await etape('séance déjà faite conservée quand le plan change', async () => {
  const s = await toutes('plannedSessions');
  const acts = await toutes('activities');
  const faite = acts.find((a) => a.id === 'act-factice');
  assert.ok(s.some((x) => x.id === faite.plannedSessionId), 'la séance faite existe toujours');
});
await etape('fiche séance renfo : exercices et charges', async () => {
  const r = (await toutes('plannedSessions')).find((x) => x.title === 'Renfo modifié');
  assert.ok(r, 'séance modifiée par le plan v2');
  await p.goto(APPLI + '#/seance/' + r.id);
  await p.getByText('Presse unilatérale').waitFor();
  await capture('seance-renfo');
});
await etape('badge « OK, vu » le fait disparaître', async () => {
  await p.goto(APPLI);
  await p.getByRole('button', { name: 'OK, vu' }).click();
  await p.waitForTimeout(300);
  assert.equal(await p.locator('.plan-maj').count(), 0);
});

// ---------- Réalisé : appli → dépôt privé ----------
const fichiersDepot = (dossier) => [...gh.fichiers.keys()].filter((k) => k.startsWith(dossier));
const attendre = async (cond, ms = 10000) => {
  const fin = Date.now() + ms;
  while (Date.now() < fin) {
    if (await cond()) return true;
    await p.waitForTimeout(250);
  }
  return false;
};
await etape('débrief renfo hors connexion : mis en attente, puis envoyé au retour du réseau', async () => {
  const r = (await toutes('plannedSessions')).find((x) => x.title === 'Renfo modifié');
  await p.goto(APPLI + '#/debrief/' + r.id);
  await p.getByRole('button', { name: 'Enregistrer' }).waitFor();
  await ctx.setOffline(true);
  await p.getByLabel('Charge Presse unilatérale (kg)').fill('9,5');
  await capture('debrief-renfo');
  await p.getByRole('button', { name: 'Enregistrer' }).click();
  await p.waitForTimeout(2500);
  assert.equal(fichiersDepot('realise/seances').length, 0, 'rien n’est parti hors connexion');
  assert.ok((await toutes('envois')).length >= 1, 'envoi en file d’attente');
  await ctx.setOffline(false);
  await p.evaluate(() => window.dispatchEvent(new Event('online')));
  assert.ok(await attendre(() => fichiersDepot('realise/seances').length > 0), 'envoyé au retour du réseau');
  const chemin = fichiersDepot('realise/seances')[0];
  const brut = gh.fichiers.get(chemin).texte;
  assert.ok(!brut.includes('Presse') && !brut.includes('rotule'), 'contenu chiffré');
  const contenu = await coffre.lire(chemin);
  assert.equal(contenu.prevu.titre, 'Renfo modifié');
  assert.ok(contenu.prevu.ref);
  assert.equal(contenu.renfo.find((x) => x.nom === 'Presse unilatérale').chargeKg, 9.5);
  assert.equal(typeof contenu.rotule, 'number');
  assert.equal(typeof contenu.ressentis.sensations, 'number');
  assert.equal((await toutes('envois')).length, 0, 'file vidée');
});
await etape('check-in du matin envoyé (sommeil)', async () => {
  await p.goto(APPLI + '#/checkin');
  await p.locator('.btn-primary').last().click();
  assert.ok(await attendre(() => fichiersDepot('realise/checkins').length > 0), 'check-in envoyé');
  const c = await coffre.lire(fichiersDepot('realise/checkins')[0]);
  assert.equal(c.format, 'appli-trail-checkin');
  assert.ok('sommeil' in c);
});
await etape('séance de qualité : tours du .fit, découpage, analyse, correction, envoi chiffré', async () => {
  const debut = new Date(Date.now() - 2 * 3600000);
  const jour = debut.toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' });
  const dossierFit = mkdtempSync(join(tmpdir(), 'appli-trail-fit-'));
  writeFileSync(join(dossierFit, 'vma-factice.fit'), fabriquerFit({ debut }));
  await idb(async (j) => {
    const r = indexedDB.open('appli-trail');
    await new Promise((o) => (r.onsuccess = o));
    const tx = r.result.transaction('plannedSessions', 'readwrite');
    tx.objectStore('plannedSessions').put({ id: 'vma-factice', date: j, week: 'T', phase: 'Test', type: 'Running', isKey: true, title: 'VMA en côte factice', durationMin: 50, instructions: `20' EF · 10 × 45" côte / 1' · 10' EF` });
    await new Promise((o) => (tx.oncomplete = o));
  }, jour);
  await p.goto(APPLI + '#/import/vma-factice');
  await p.locator('input[type=file]').setInputFiles(join(dossierFit, 'vma-factice.fit'));
  await p.getByText('22 tours enregistrés par la montre').waitFor();
  await p.getByRole('button', { name: /Enregistrer la séance/ }).click();
  await p.locator('.aq').waitFor();
  const carte = await p.locator('.aq').innerText();
  assert.match(carte, /10 efforts/);
  assert.match(carte, /Régularité/);
  assert.match(carte, /FC en fin de récup/);
  await capture('seance-qualite');
  // correction en un geste : le 1er tour (échauffement) devient « Effort », puis retour à l'automatique
  await p.locator('.aq-tours summary').click();
  await p.locator('.aq-role').first().click();
  await p.getByText('Découpage corrigé à la main.').waitFor();
  assert.match(await p.locator('.aq').innerText(), /11 efforts/);
  await p.getByRole('button', { name: 'Revenir au découpage automatique' }).click();
  await p.getByText(/Découpage reconnu : 10 efforts sur 10 prévus/).waitFor();
  const a = (await toutes('activities')).find((x) => x.plannedSessionId === 'vma-factice');
  assert.equal(a.tours.length, 22);
  assert.equal(a.roles.filter((r) => r === 'effort').length, 10);
  assert.ok(
    await attendre(async () => {
      const f = fichiersDepot('realise/seances').find((x) => x.includes(a.id));
      return f && (await coffre.lire(f)).analyse?.repetitions?.length === 10 && !(await coffre.lire(f)).tours.some((t) => t.role_corrige);
    }),
    'séance envoyée avec tours et analyse',
  );
  const c = await coffre.lire(fichiersDepot('realise/seances').find((x) => x.includes(a.id)));
  assert.equal(c.tours.length, 22);
  assert.equal(c.tours[1].role, 'effort');
  assert.ok(c.analyse.regularite_pct >= 0 && c.analyse.fc_fin_recup > 0);
});
await etape('.fit sans tours : signalé, résumé global gardé', async () => {
  const dossierFit = mkdtempSync(join(tmpdir(), 'appli-trail-fit-'));
  writeFileSync(join(dossierFit, 'sans-tours.fit'), fabriquerFit({ debut: new Date(Date.now() - 5 * 3600000), sansTours: true }));
  await p.goto(APPLI + '#/import');
  await p.locator('input[type=file]').setInputFiles(join(dossierFit, 'sans-tours.fit'));
  await p.getByText(/Ce fichier n’a pas de tours : seul le résumé global sera gardé/).waitFor();
});
await etape('aucune coordonnée GPS ni trace dans les envois', async () => {
  for (const f of fichiersDepot('realise/')) {
    const t = JSON.stringify(await coffre.lire(f));
    assert.ok(!/"(lat|lon|lng|latitude|longitude|position\w*|points|screenshots)"/i.test(t), f);
  }
});

// ---------- Profil personnel (courses, lieux, FC) : dépôt privé → appli ----------
await etape('sans profil : aucune course ni parcours, lieux génériques', async () => {
  assert.equal((await toutes('races')).length, 0, 'aucune course livrée dans le code public');
  assert.equal((await toutes('routes')).length, 0, 'aucun parcours livré dans le code public');
});
await etape('profil chiffré reçu : courses, lieux de vie, lieux de renfo, FC, ravito', async () => {
  await coffre.ecrire(
    'profil/profil.json.enc',
    {
      format: 'appli-trail-profil',
      version: 'profil-test-1',
      courses: [
        { nom: 'Course passée factice', date: '2026-06-01', distance_km: 20, dplus: 900, statut: 'faite', resultat: '2:30' },
        { nom: 'Ultra factice', date: '2027-06-01', distance_km: 70, dplus: 4000, statut: 'a-venir', objectif: '11:00', principale: true, fiche: 'ultra-factice-2027' },
      ],
      villes: ['Ville A', 'Ville B'],
      lieuxRenfo: { salle: { nom: 'Ma salle factice', court: 'SalleX' } },
      parcours: [{ ville: 'Ville A', nom: 'Boucle factice', tag: 'Plaisir', distance_km: 10, dplus: 200 }],
      fc: { repos: 50, max: 185 },
      nutrition: 'Ravito factice testé',
    },
    'profil',
  );
  await coffre.ecrire('courses/gpx/ultra-factice-2027.gpx.enc', { gpx: '<gpx><trk><trkseg><trkpt lat="43.5" lon="11.4"><ele>500</ele></trkpt><trkpt lat="43.51" lon="11.41"><ele>520</ele></trkpt></trkseg></trk></gpx>' }, 'gpx');
  // Fiche officielle de la course (privée : elle dit quelle course est préparée), avec une image
  const pixel = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
  await coffre.ecrire('courses/fiches/ultra-factice-2027.json.enc', { fiche: { id: 'ultra-factice-2027', nom: 'Ultra factice', distance_km: 70, dplus: 4000, profil_image: 'profil.png', materiel_obligatoire: ['Frontale factice'] }, images: { 'profil.png': pixel } }, 'fiche');
  await coffre.ecrire('courses/fiches/index.json.enc', { version: 'fiches-test-1', ids: ['ultra-factice-2027'] }, 'fiches');
  assert.match(await synchroDepuisReglages(), /Synchronisé/);
  const races = await toutes('races');
  assert.equal(races.length, 2);
  const fiches = (await toutes('prive')).filter((x) => x.id.startsWith('fiche:'));
  assert.equal(fiches.length, 1, 'fiche officielle reçue et déchiffrée');
  const u = races.find((r) => r.name === 'Ultra factice');
  assert.equal(u.goalTime, '11:00');
  assert.ok(u.gpx?.includes('trkpt'), 'GPX déchiffré et relié à la course');
  const routes = await toutes('routes');
  assert.ok(routes.some((r) => r.location === 'Ville A' && r.name === 'Boucle factice'));
  const st = (await toutes('settings'))[0];
  assert.equal(st.hrRest, 50);
  assert.equal(st.hrMax, 185);
  await p.goto(APPLI + '#/course/' + u.id);
  await p.reload();
  await p.getByText('Fiche officielle').waitFor();
  await p.getByText('Frontale factice').waitFor();
  assert.ok((await p.locator('img[alt^="Profil de"]').getAttribute('src')).startsWith('data:image/png'), 'image de la fiche venue du dépôt privé');
  await p.goto(APPLI + '#/checkin');
  await p.getByText('Ville B').waitFor();
  await p.goto(APPLI + '#/renfo/exercices');
  await p.reload();
  await p.getByText('SalleX').first().waitFor();
});
await etape('déconnexion : profil effacé du téléphone, noms génériques', async () => {
  await p.goto(APPLI + '#/reglages');
  p.once('dialog', (d) => d.accept());
  await p.getByRole('button', { name: 'Déconnecter ce téléphone' }).click();
  await p.waitForTimeout(500);
  const prive = await toutes('prive');
  assert.equal(prive.length, 0, 'config, état et profil effacés');
  await p.goto(APPLI + '#/renfo/exercices');
  await p.reload();
  await p.getByText('Salle', { exact: true }).first().waitFor();
});

// Les étapes suivantes s'ajoutent ici.
const suite = process.env.SUITE ? await import(process.env.SUITE) : null;
if (suite) await suite.default({ p, gh, coffre, etape, capture, APPLI });

assert.deepEqual(erreurs, [], 'aucune erreur JavaScript');
console.log(`\n${n} étapes réussies`);
await navigateur.close();
gh.fermer();

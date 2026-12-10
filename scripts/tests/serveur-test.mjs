// Faux dépôt privé prêt à l'emploi pour tester l'appli dans le navigateur.
// node --experimental-strip-types scripts/tests/serveur-test.mjs [port]
// Affiche les codes de configuration (bon, mauvais mot de passe, mauvais jeton).
import { demarrerFauxGithub } from './faux-github.mjs';
import { creerFichierCle, texteVersBase64 } from '../../src/lib/prive/chiffre.ts';
import { Depot } from '../../src/lib/prive/depot.ts';

const port = Number(process.argv[2] ?? 8787);
export const MDP = 'mot-de-passe-de-test-factice-123';
const gh = await demarrerFauxGithub({ port });
const conf = { depot: 'app-perso/appli-trail-data', jeton: 'jeton-de-test', api: gh.url };
const { fichier } = await creerFichierCle(MDP, 1000);
await new Depot(conf).ecrire('cle.json', JSON.stringify(fichier), 'init');
const code = (j, m) => 'appli-trail-config:' + texteVersBase64(JSON.stringify({ d: conf.depot, j, m, a: gh.url }));
console.log(JSON.stringify({ bon: code('jeton-de-test', MDP), mauvaisMdp: code('jeton-de-test', 'faux'), mauvaisJeton: code('faux', MDP), url: gh.url }));

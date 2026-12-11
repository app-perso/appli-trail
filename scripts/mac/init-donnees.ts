// « init-donnees » : à lancer UNE fois sur le Mac (et à chaque nouveau jeton).
// 1. enregistre le jeton GitHub dans le trousseau ; 2. crée le mot de passe de chiffrement (ou le vérifie) ;
// 3. envoie tes données de départ (si le fichier est dans le dossier) ; 4. envoie le plan ; 5. affiche le QR code.
// Options : --nouveau-jeton (remplacer le jeton), --sans-qr
import { existsSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { creerFichierCle, genererMotDePasse, ouvrirFichierCle } from '../../src/lib/prive/chiffre.ts';
import { CHEMINS, Coffre } from '../../src/lib/prive/coffre.ts';
import { Depot } from '../../src/lib/prive/depot.ts';
import { DOSSIER, configDepot, demander, ecrireSecret, lancer, lireSecret, ouSontLesSecrets, titre } from './commun.ts';
import { synchroniserPlan } from './synchronise-plan.ts';
import { afficherQr } from './qr-telephone.ts';

const FICHIER_INITIAL = 'appli-trail-donnees-initiales.json';

/** Le fichier de départ : dans le dossier de travail, sinon dans Téléchargements (nom exact ou « … (1).json »). */
function trouverFichierInitial(): string | null {
  const nom = /^appli-trail-donnees-initiales.*\.json$/;
  for (const dossier of [DOSSIER, join(homedir(), 'Downloads')]) {
    if (!existsSync(dossier)) continue;
    const f = readdirSync(dossier).filter((n) => nom.test(n)).sort()[0];
    if (f) return join(dossier, f);
  }
  return null;
}

async function init() {
  const args = process.argv.slice(2);
  const [maj] = process.versions.node.split('.').map(Number);
  if (maj < 22) throw new Error(`Node ${process.versions.node} est trop ancien : installe Node 22 ou plus récent (voir A_FAIRE_PAR_MOI.md).`);

  titre('1. Jeton GitHub');
  if (!lireSecret('jeton') || args.includes('--nouveau-jeton')) {
    const j = process.env.APPLI_TRAIL_JETON ?? (await demander('Colle le jeton GitHub (commence par github_pat_) puis Entrée (il ne s\'affichera pas) : ', true));
    if (!/^(github_pat_|ghp_)?[\w-]{10,}$/.test(j)) throw new Error('Ce texte ne ressemble pas à un jeton GitHub.');
    ecrireSecret('jeton', j);
  }
  const depot = new Depot(configDepot());
  await depot.verifier();
  console.log(`✓ Jeton valide, accès au dépôt privé. Rangé dans ${ouSontLesSecrets()}.`);

  titre('2. Mot de passe de chiffrement');
  const cle = await depot.lire(CHEMINS.cle);
  if (!cle) {
    const mdp = lireSecret('mot-de-passe') ?? genererMotDePasse();
    const { fichier } = await creerFichierCle(mdp);
    ecrireSecret('mot-de-passe', mdp);
    await depot.ecrire(CHEMINS.cle, JSON.stringify(fichier, null, 2), 'Initialisation du chiffrement');
    console.log(`✓ Mot de passe fort créé et rangé dans ${ouSontLesSecrets()} (il ne s'affiche nulle part).`);
  } else {
    let mdp = lireSecret('mot-de-passe');
    if (!mdp) {
      console.log('Le dépôt est déjà chiffré, mais ce Mac ne connaît pas le mot de passe (nouveau Mac ?).');
      mdp = process.env.APPLI_TRAIL_MDP ?? (await demander('Mot de passe de chiffrement (il ne s\'affichera pas) : ', true));
    }
    await ouvrirFichierCle(JSON.parse(cle.texte), mdp);
    ecrireSecret('mot-de-passe', mdp);
    console.log('✓ Mot de passe vérifié.');
  }
  const coffre = await Coffre.ouvrir(configDepot(), lireSecret('mot-de-passe')!);

  titre('3. Données de départ');
  const initial = trouverFichierInitial();
  if (initial) {
    console.log(`Fichier trouvé : ${initial}`);
    const d = JSON.parse(readFileSync(initial, 'utf8')) as { format: string; fichiers: Record<string, unknown> };
    if (d.format !== 'appli-trail-donnees-initiales') throw new Error(`${FICHIER_INITIAL} : format inattendu.`);
    for (const [chemin, contenu] of Object.entries(d.fichiers)) {
      await coffre.ecrire(chemin, contenu, `Données de départ : ${chemin.replace(/\.enc$/, '')}`);
      console.log(`  ✓ ${chemin} (chiffré)`);
    }
    rmSync(initial);
    console.log(`✓ ${FICHIER_INITIAL} envoyé chiffré puis effacé du Mac.`);
  } else console.log(`(pas de fichier ${FICHIER_INITIAL} dans « ${DOSSIER} » ni dans Téléchargements : rien à faire)`);

  try {
    await synchroniserPlan(coffre);
  } catch (e) {
    console.log(`⚠ Plan non envoyé : ${e instanceof Error ? e.message : e}`);
  }

  if (!args.includes('--sans-qr')) await afficherQr();
}

if (import.meta.url === `file://${process.argv[1]}`) await lancer(init);

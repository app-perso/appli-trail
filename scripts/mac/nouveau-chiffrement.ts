// « changer-mot-de-passe » : nouveau mot de passe de chiffrement. Tous les fichiers du dépôt privé sont
// déchiffrés avec l'ancien, puis rechiffrés avec le nouveau. Ensuite : reconfigurer le téléphone (QR code).
import { chiffrerJson, creerFichierCle, dechiffrerJson, genererMotDePasse } from '../../src/lib/prive/chiffre.ts';
import { CHEMINS } from '../../src/lib/prive/coffre.ts';
import type { Depot } from '../../src/lib/prive/depot.ts';
import { ecrireSecret, lancer, ouvrirCoffre, ouSontLesSecrets, titre } from './commun.ts';
import { afficherQr } from './qr-telephone.ts';

async function tousLesFichiers(d: Depot, dossier = ''): Promise<string[]> {
  const out: string[] = [];
  for (const e of await d.lister(dossier)) {
    if (e.type === 'dir') out.push(...(await tousLesFichiers(d, e.path)));
    else if (e.path.endsWith('.enc')) out.push(e.path);
  }
  return out;
}

async function changer() {
  titre('Changer le mot de passe de chiffrement');
  const ancien = await ouvrirCoffre();
  const fichiers = await tousLesFichiers(ancien.depot);
  console.log(`${fichiers.length} fichiers à rechiffrer…`);
  const clair = new Map<string, { contenu: unknown; sha: string }>();
  for (const f of fichiers) {
    const brut = (await ancien.depot.lire(f))!;
    clair.set(f, { contenu: await dechiffrerJson(ancien.cle, brut.texte, f), sha: brut.sha });
  }
  const mdp = genererMotDePasse();
  const { fichier, cle } = await creerFichierCle(mdp);
  // gardé à part pendant l'opération : si elle est interrompue, rien n'est perdu
  ecrireSecret('mot-de-passe-nouveau', mdp);
  for (const [f, { contenu, sha }] of clair) await ancien.depot.ecrire(f, await chiffrerJson(cle, contenu, f), 'Rechiffrement (nouveau mot de passe)', sha);
  await ancien.depot.ecrire(CHEMINS.cle, JSON.stringify(fichier, null, 2), 'Nouveau mot de passe de chiffrement');
  ecrireSecret('mot-de-passe', mdp);
  console.log(`✓ ${fichiers.length} fichiers rechiffrés. Nouveau mot de passe rangé dans ${ouSontLesSecrets()}.`);
  console.log('Le téléphone doit être reconfiguré : scanne le nouveau QR code.');
  await afficherQr();
}

if (import.meta.url === `file://${process.argv[1]}`) await lancer(changer);

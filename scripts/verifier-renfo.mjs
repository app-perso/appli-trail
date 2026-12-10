// Vérifie les fichiers de données du module Renfo (src/data/renfo/**).
// Lancé automatiquement avant chaque « npm run build » : un fichier invalide bloque la publication.
// À la main : npm run verifier-renfo
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const racine = join(dirname(fileURLToPath(import.meta.url)), '..');
const dossier = join(racine, 'src', 'data', 'renfo');
const lire = (chemin) => JSON.parse(readFileSync(chemin, 'utf8'));
const fichiers = (sous) =>
  existsSync(join(dossier, sous))
    ? readdirSync(join(dossier, sous))
        .filter((f) => f.endsWith('.json'))
        .sort()
    : [];

const problemes = [];
const charger = (sous) =>
  fichiers(sous).map((fichier) => {
    try {
      return { fichier, data: lire(join(dossier, sous, fichier)) };
    } catch (e) {
      problemes.push(`${sous}/${fichier} : JSON invalide (${e.message})`);
      return null;
    }
  }).filter(Boolean);

const bibliotheque = {
  lieux: lire(join(dossier, 'lieux.json')),
  materiel: lire(join(dossier, 'materiel.json')),
  categories: lire(join(dossier, 'categories.json')),
  exercices: charger('exercices'),
  seances: charger('seances'),
};

const { validerBibliotheque } = await import(pathToFileURL(join(racine, 'src', 'lib', 'renfo', 'valider.ts')).href);
const rapport = validerBibliotheque(bibliotheque);
const erreurs = [...problemes, ...rapport.erreurs];

for (const a of rapport.avertissements) console.warn(`  ⚠ ${a}`);
for (const e of erreurs) console.error(`  ✗ ${e}`);
console.log(
  `Renfo : ${bibliotheque.exercices.length} exercice(s), ${bibliotheque.seances.length} séance(s), ${bibliotheque.lieux.length} lieux — ${erreurs.length} erreur(s), ${rapport.avertissements.length} avertissement(s).`,
);
if (erreurs.length) process.exit(1);

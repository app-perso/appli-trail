// « envoie les fiches des courses » : fiches officielles des courses (textes + images) → chiffrées → dépôt privé.
// Les fiches disent quelles courses tu prépares : elles ne sont donc plus dans le dépôt public.
//
// Source : le dossier « courses » du dossier de travail (~/Desktop/Plan trail Claude/courses/<id>/),
// avec dans chaque sous-dossier un fichier fiche.json et ses images (profil.webp, carte.webp…).
// La première fois, si ce dossier n'existe pas, il est rempli avec les fiches qui étaient dans
// l'ancienne version du code (avant leur retrait du dépôt public).
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { CHEMINS } from '../../src/lib/prive/coffre.ts';
import type { FicheFichier, FichesIndex } from '../../src/lib/prive/profil.ts';
import { DOSSIER, horodatage, lancer, ouvrirCoffre, titre } from './commun.ts';

/** Dernière version du code qui contenait encore les fiches dans le dépôt public. */
const VERSION_AVEC_FICHES = '5f19731';
const RACINE = new URL('../../', import.meta.url).pathname;
const SOURCE = join(DOSSIER, 'courses');

const TYPES: Record<string, string> = { '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.svg': 'image/svg+xml', '.pdf': 'application/pdf' };

const git = (...args: string[]) => execFileSync('git', args, { cwd: RACINE, maxBuffer: 50 * 1024 * 1024 });

/** Recrée ~/Desktop/Plan trail Claude/courses/ depuis l'ancienne version du code. */
function extraireDepuisHistorique() {
  const fichiers = git('ls-tree', '-r', '--name-only', VERSION_AVEC_FICHES, '--', 'src/data/courses', 'public/courses').toString().trim().split('\n').filter(Boolean);
  if (!fichiers.length) throw new Error('Fiches introuvables dans l’historique : fais « git fetch » puis relance.');
  for (const f of fichiers) {
    const json = /^src\/data\/courses\/([^/]+)\.json$/.exec(f);
    const image = /^public\/courses\/([^/]+)\/(.+)$/.exec(f);
    const [id, nom] = json ? [json[1], 'fiche.json'] : image ? [image[1], image[2]] : [];
    if (!id || !nom) continue;
    mkdirSync(join(SOURCE, id), { recursive: true });
    writeFileSync(join(SOURCE, id, nom), git('show', `${VERSION_AVEC_FICHES}:${f}`));
  }
  console.log(`Dossier créé : ${SOURCE} (une fiche par course, modifiable ici).`);
}

export async function envoyerFiches() {
  titre('Envoie les fiches des courses');
  if (!existsSync(SOURCE)) extraireDepuisHistorique();
  const ids = readdirSync(SOURCE, { withFileTypes: true })
    .filter((d) => d.isDirectory() && existsSync(join(SOURCE, d.name, 'fiche.json')))
    .map((d) => d.name)
    .sort();
  if (!ids.length) throw new Error(`Aucune fiche dans ${SOURCE} (un dossier par course avec un fichier fiche.json).`);
  const coffre = await ouvrirCoffre();
  for (const id of ids) {
    const dossier = join(SOURCE, id);
    const fiche = JSON.parse(readFileSync(join(dossier, 'fiche.json'), 'utf8')) as FicheFichier['fiche'];
    fiche.id = id;
    const images: Record<string, string> = {};
    for (const f of readdirSync(dossier)) {
      const type = TYPES[extname(f).toLowerCase()];
      if (type) images[f] = `data:${type};base64,${readFileSync(join(dossier, f)).toString('base64')}`;
    }
    await coffre.ecrire(CHEMINS.fiche(id), { fiche, images } satisfies FicheFichier, `Fiche de course : ${id}`);
    console.log(`  ✓ ${fiche.nom ?? id}${Object.keys(images).length ? ` (${Object.keys(images).length} image${Object.keys(images).length > 1 ? 's' : ''})` : ''}`);
  }
  const index: FichesIndex = { version: horodatage(), ids };
  await coffre.ecrire(CHEMINS.fichesIndex, index, 'Fiches de courses : index');
  console.log(`\n✓ ${ids.length} fiche${ids.length > 1 ? 's' : ''} envoyée${ids.length > 1 ? 's' : ''} (chiffrées). L’appli les prendra à sa prochaine ouverture.`);
}

if (import.meta.url === `file://${process.argv[1]}`) await lancer(envoyerFiches);

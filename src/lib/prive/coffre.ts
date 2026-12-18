// « Coffre » : le dépôt privé + la clé de chiffrement. Lecture et écriture de fichiers chiffrés.
// Organisation du dépôt privé (tout est chiffré sauf cle.json, qui ne contient aucun secret) :
//   cle.json                              sel + contrôle du mot de passe
//   plan/plan.json.enc                    dernière version du plan (+ plan/versions/<date>.json.enc)
//   profil/profil.json.enc                courses (objectifs, chronos), lieux, parcours, FC
//   courses/gpx/<fiche>.gpx.enc           tracés des courses
//   courses/fiches/index.json.enc         liste et version des fiches officielles des courses
//   courses/fiches/<id>.json.enc          fiche officielle d'une course + ses images
//   realise/seances/<date>_<id>.json.enc  une séance réalisée (débrief, renfo, résumé .fit)
//   realise/checkins/<date>.json.enc      un check-in quotidien (sommeil, forme, douleurs)
import { chiffrerJson, dechiffrerJson, ouvrirFichierCle, type FichierCle } from './chiffre.ts';
import { Depot, type ConfigDepot } from './depot.ts';
import { ErreurPrive } from './erreurs.ts';

export const CHEMINS = {
  cle: 'cle.json',
  plan: 'plan/plan.json.enc',
  planVersion: (stamp: string) => `plan/versions/${stamp}.json.enc`,
  profil: 'profil/profil.json.enc',
  gpx: (fiche: string) => `courses/gpx/${fiche}.gpx.enc`,
  fichesIndex: 'courses/fiches/index.json.enc',
  fiche: (id: string) => `courses/fiches/${id}.json.enc`,
  seances: 'realise/seances',
  seance: (date: string, id: string) => `realise/seances/${date}_${id.replace(/[^\w-]/g, '')}.json.enc`,
  checkins: 'realise/checkins',
  checkin: (date: string) => `realise/checkins/${date}.json.enc`,
};

export class Coffre {
  depot: Depot;
  cle: CryptoKey;
  constructor(depot: Depot, cle: CryptoKey) {
    this.depot = depot;
    this.cle = cle;
  }

  static async ouvrir(config: ConfigDepot, motDePasse: string): Promise<Coffre> {
    const depot = new Depot(config);
    await depot.verifier();
    const f = await depot.lire(CHEMINS.cle);
    if (!f) throw new ErreurPrive('format', 'cle.json absent : lance d’abord « npm run init-donnees » sur le Mac');
    let fichier: FichierCle;
    try {
      fichier = JSON.parse(f.texte);
    } catch {
      throw new ErreurPrive('format', 'cle.json');
    }
    return new Coffre(depot, await ouvrirFichierCle(fichier, motDePasse));
  }

  async lire<T>(chemin: string): Promise<T | null> {
    const f = await this.depot.lire(chemin);
    return f ? dechiffrerJson<T>(this.cle, f.texte, chemin) : null;
  }

  async ecrire(chemin: string, objet: unknown, message: string, sha?: string): Promise<string> {
    return this.depot.ecrire(chemin, await chiffrerJson(this.cle, objet, chemin), message, sha);
  }
}

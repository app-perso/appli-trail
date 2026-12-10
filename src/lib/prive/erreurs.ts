// Erreurs de la synchronisation privée, avec un message clair pour l'appli et les scripts du Mac.
export type CodeErreur = 'non-configure' | 'jeton' | 'depot' | 'mot-de-passe' | 'reseau' | 'format' | 'conflit';

const MESSAGES: Record<CodeErreur, string> = {
  'non-configure': 'Synchronisation non configurée : scanne le QR code de configuration (Réglages → Données privées).',
  jeton: 'Jeton GitHub refusé (absent, faux ou expiré). Crée un nouveau jeton et reconfigure le téléphone.',
  depot: 'Dépôt privé introuvable, ou le jeton n’y a pas accès. Vérifie le nom du dépôt et les droits du jeton.',
  'mot-de-passe': 'Mot de passe de chiffrement incorrect : impossible de déchiffrer tes données.',
  reseau: 'Pas de réseau : tes données restent sur le téléphone et partiront dès que la connexion revient.',
  format: 'Fichier de données illisible (format inattendu).',
  conflit: 'Le fichier a changé pendant l’envoi : nouvel essai.',
};

export class ErreurPrive extends Error {
  code: CodeErreur;
  constructor(code: CodeErreur, detail?: string) {
    super(MESSAGES[code] + (detail ? ` (${detail})` : ''));
    this.code = code;
    this.name = 'ErreurPrive';
  }
}

export const messageErreur = (e: unknown) => (e instanceof ErreurPrive ? e.message : e instanceof Error ? e.message : String(e));

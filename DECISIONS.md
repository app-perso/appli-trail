# Décisions prises en autonomie

Mission du 10/12/2026 (synchronisation chiffrée ordi ↔ appli, courses). Tu n'étais pas devant l'écran : voici les choix que j'ai faits, et pourquoi.

## Accès et prérequis

- **Dossier « Plan trail Claude » du Mac** : pas accessible depuis cette session (le Mac ne le partage pas aux sessions dans le cloud). J'ai travaillé avec les fichiers que tu as envoyés dans la conversation : le plan Excel `Plan_trail_dec-mars_2027.xlsx`, le GPX de Chianti, le PDF du matériel du Val d'Aran et les captures (Chianti et Val d'Aran). Les commandes Mac lisent et écrivent bien dans `~/Desktop/Plan trail Claude`.
- **Module Renfo** : déjà terminé et vérifié (7 étapes, testé sur iPhone simulé). Rien à reprendre.
- **Dépôt privé `app-perso/appli-trail-data`** : je ne peux pas le créer depuis cette session (GitHub n'autorise ici que le dépôt public). Sa création est dans `A_FAIRE_PAR_MOI.md` (2 minutes sur github.com).
- **100 % gratuit** : dépôt privé GitHub (gratuit), chiffrement intégré au navigateur et à Node (Web Crypto), aucun service payant.

## Confidentialité

- **Le `.gitignore` refuse par défaut** tous les Excel, CSV, JSON, .fit, .gpx, fichiers chiffrés et tout ce qui ressemble à un mot de passe ou un jeton. Seules exceptions : la configuration du projet et les infos publiques (`src/data/renfo`, `src/data/courses`).
- **Historique git** : aucun fichier de données (Excel, .fit, sauvegarde) n'a jamais été commité. En revanche, d'anciennes versions de fichiers contiennent des infos perso (voir `A_FAIRE_PAR_MOI.md`, section « Historique »). Je n'ai **rien purgé** : la commande est prête, à lancer après ton accord.

## Chiffrement et dépôt privé

- **Une seule clé par dépôt** : `cle.json` (non secret) contient le sel PBKDF2 (600 000 itérations, SHA-256) et un petit texte chiffré de contrôle. La clé AES-GCM 256 bits est dérivée une seule fois ; chaque fichier a son propre vecteur aléatoire. Un mauvais mot de passe est reconnu tout de suite (message clair).
- **Le chemin du fichier est lié au chiffrement** (données additionnelles AES-GCM) : on ne peut pas intervertir deux fichiers sans que ça se voie.
- **Un même code** (`src/lib/prive/`) sert au navigateur et au Mac (Web Crypto, intégré à Node ≥ 22) : pas de dépendance de chiffrement.
- **Accès au dépôt par l'API GitHub** (et pas par `git`) : le téléphone et le Mac n'ont besoin que du jeton, pas d'un clone du dépôt. Chaque écriture fait un commit.
- **Tests sans réseau** : un faux serveur GitHub local (`scripts/tests/faux-github.mjs`) ; `npm run test-prive`.

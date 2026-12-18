# À faire par toi

Ce que je ne peux pas (ou ne dois pas) faire sans toi. Suis les parties **dans l'ordre**. Chaque partie prend quelques minutes.
Si une étape bloque, demande à Claude Code sur ton Mac : « aide-moi avec la partie N de A_FAIRE_PAR_MOI.md ».

---

## Partie 1 — Créer le dépôt privé `appli-trail-data` (2 min)

Je n'ai pas pu le créer moi-même (la session dans le cloud n'a pas le droit de créer un dépôt sur ton compte).

1. Ouvre **https://github.com/new** (connecté à ton compte GitHub).
2. **Owner** : choisis `app-perso`.
3. **Repository name** : `appli-trail-data`
4. Coche **Private** (très important : PAS « Public »).
5. Coche **Add a README file** (le dépôt ne doit pas être vide).
6. Clique **Create repository**.

✅ Vérification : en haut de la page du dépôt, tu vois un petit badge **Private**.

---

## Partie 2 — Créer le jeton GitHub « fine-grained » (3 min)

Le jeton est la « clé » qui permet au Mac et au téléphone de lire et écrire **uniquement** dans le dépôt privé.

1. Ouvre **https://github.com/settings/personal-access-tokens/new**
   (ou : ta photo en haut à droite → **Settings** → tout en bas **Developer settings** → **Personal access tokens** → **Fine-grained tokens** → **Generate new token**).
2. **Token name** : `appli-trail-data`
3. **Resource owner** : `app-perso`
4. **Expiration** : choisis **Custom** et mets une date dans 1 an (GitHub ne permet pas « jamais » pour ce type de jeton ; tu en referas un dans un an, voir README « Changer le jeton GitHub »).
5. **Repository access** : coche **Only select repositories**, puis choisis **app-perso/appli-trail-data** (et **rien d'autre**).
6. **Permissions** → **Repository permissions** → **Contents** : choisis **Read and write**.
   Ne touche à rien d'autre (« Metadata : Read-only » se coche tout seul, c'est normal).
7. Clique **Generate token**, puis **copie** le jeton (il commence par `github_pat_`).
   ⚠️ Il ne s'affiche qu'une fois. Ne le colle **nulle part** ailleurs que dans le Terminal à la partie 4 (pas dans un message, pas dans un fichier du dépôt).

---

## Partie 3 — Préparer le Mac (une seule fois, 5 min)

1. **Node 22 ou plus récent** : ouvre le Terminal et tape `node -v`.
   - Si ça affiche `v22…` ou plus : c'est bon.
   - Sinon : télécharge la version **LTS** sur **https://nodejs.org** et installe-la (double-clic, Suivant, Suivant…).
2. **Le code de l'appli sur le Mac** (si tu ne l'as pas déjà) :

   ```bash
   cd ~/Desktop
   git clone https://github.com/app-perso/appli-trail.git
   cd appli-trail
   npm install
   ```

   Si tu l'as déjà : `cd` dans le dossier, puis `git pull` et `npm install`.
3. **Le fichier de départ** : je t'ai envoyé dans la conversation le fichier **`appli-trail-donnees-initiales.json`**. Il contient tes données personnelles qui étaient dans le dépôt public (courses avec chronos et objectifs, lieux de vie, noms de tes lieux de renfo, parcours, FC, ravito testé, tracé GPX d'une course, ancien cahier des charges et maquettes).
   Enregistre-le dans le dossier **`~/Desktop/Plan trail Claude`** (à côté de ton plan Excel). Il sera chiffré, envoyé dans le dépôt privé puis **effacé tout seul** du Mac à la partie 4.

---

## Partie 4 — Initialiser le chiffrement (2 min)

Dans le Terminal, dans le dossier `appli-trail` :

```bash
npm run init-donnees
```

Ce qui se passe :
1. Il te demande le **jeton** (partie 2) : colle-le puis Entrée.
2. Il crée un **mot de passe de chiffrement fort** et le range dans le **trousseau macOS** (il ne s'affiche jamais). macOS peut te demander d'autoriser l'accès au trousseau : clique **Toujours autoriser**.
3. Il chiffre et envoie le fichier de départ, puis l'efface du Mac.
4. Il envoie ton plan Excel (« synchronise le plan »).
5. Il affiche un **QR code**.

✅ Vérification : sur GitHub, dans `appli-trail-data`, tu vois des dossiers `plan/`, `profil/`, `courses/`, `archives/` et des fichiers en `.json.enc` (illisibles : c'est normal, ils sont chiffrés).

---

## Partie 5 — Configurer le téléphone (1 min)

1. Sur l'iPhone, ouvre l'appli → **Réglages** → **Données privées** → **Scanner le QR code de configuration**.
2. Autorise la caméra, vise le QR code affiché sur le Mac.
3. Tu dois voir **« Téléphone connecté et synchronisé ✓ »**.

Le QR code n'est jamais enregistré : si tu fermes la fenêtre, relance `npm run qr-telephone`.

À savoir : tes lieux de vie et tes lieux de renfo arrivent avec ton profil. Dans le module Renfo, **rechoisis ton lieu une fois** (les identifiants ont changé pour ne plus contenir de nom de lieu).

---

## Partie 6 — (Après ta validation) Effacer les anciennes données de l'historique du dépôt public

**Rien n'a été purgé.** Le dépôt public ne contient plus aucune donnée personnelle dans ses fichiers actuels, mais **l'historique git** (les anciennes versions) en contient encore. Ce qu'il y a :

| Où (anciennes versions) | Quoi |
| --- | --- |
| `CAHIER_DES_CHARGES.md` | ton prénom, tes courses et chronos, tes lieux de vie, ta FC repos / max, tes produits de ravito, le nom de ton ancien fichier Excel |
| `maquettes/*.html` (supprimées) | courses, lieux, chiffres d'exemple tirés de ta saison |
| `src/db/seed.ts` (supprimé) | tes courses (dont un chrono) et tes parcours autour de tes lieux de vie |
| `src/data/courses/calendrier.json` (supprimé) | tes chronos et objectifs |
| `src/data/renfo/*.json`, `README.md` | les noms de ta salle et de tes lieux de vie |
| `PLAN_FORMAT.md`, `COURSES_FORMAT.md` | exemples avec une course passée, un chrono et un détail de genou |
| `src/db/db.ts`, divers écrans | ta FC repos / max, tes lieux de vie, ton ravito |
| 1er commit | ton adresse e-mail comme auteur |
| quelques messages de commit | tes lieux de vie |

Aucun fichier Excel, CSV, .fit, GPX ou JSON de séances n'a jamais été commité.

Pour nettoyer, il faut **réécrire l'historique** puis faire un **« force push »**. Je ne l'ai pas fait : c'est à toi de décider. Si tu es d'accord :

1. Enregistre dans `~/Desktop/Plan trail Claude` les trois fichiers que je t'ai envoyés : **`purge-remplacements.txt`**, **`purge-mailmap.txt`** et **`purge-mots.txt`** (ils contiennent forcément les textes à effacer : ne les mets **jamais** dans le dépôt).
2. Installe l'outil (une fois) :

   ```bash
   brew install git-filter-repo
   ```

   (Sans Homebrew : `python3 -m pip install --user git-filter-repo`.)
3. Fais une copie propre du dépôt, à part, et nettoie-la :

   ```bash
   cd ~/Desktop && git clone https://github.com/app-perso/appli-trail.git appli-trail-purge && cd appli-trail-purge
   ```

   ```bash
   git filter-repo --invert-paths --path maquettes/ --path src/db/seed.ts --path src/data/courses/calendrier.json --replace-text "$HOME/Desktop/Plan trail Claude/purge-remplacements.txt" --replace-message "$HOME/Desktop/Plan trail Claude/purge-remplacements.txt" --mailmap "$HOME/Desktop/Plan trail Claude/purge-mailmap.txt"
   ```

4. Vérifie qu'il ne reste rien (la commande ne doit afficher **rien**) :

   ```bash
   git log --all -p | grep -i -w -f "$HOME/Desktop/Plan trail Claude/purge-mots.txt" | head
   ```

5. Envoie l'historique nettoyé (**c'est le « force push »**, il remplace l'historique sur GitHub) :

   ```bash
   git remote add origin https://github.com/app-perso/appli-trail.git && git push --force origin main
   ```

6. Sur ton ancien dossier `appli-trail` (ou sur tout autre ordinateur qui l'a), **ne fais plus `git pull`** : supprime-le et reclone-le (`git clone https://github.com/app-perso/appli-trail.git`), sinon l'ancien historique reviendrait au prochain envoi.
7. Facultatif : GitHub peut garder des copies en cache des anciens commits pendant un temps. Pour une suppression complète, tu peux le demander au support GitHub (https://support.github.com → « Remove sensitive data »).

L'appli en ligne se republie toute seule après le force push (2 minutes).

---

## Partie 7 — Ensuite, au quotidien

Rien d'autre. Sur le Mac, dis à Claude Code : « synchronise le plan », « récupère ma semaine » ou « synchro complète » (voir README).

Rappels :
- Le dossier `~/Desktop/Plan trail Claude` du Mac n'était pas accessible depuis la session cloud : j'ai tout testé avec tes fichiers envoyés et un Excel **factice**. Le premier « récupère ma semaine » sur ton vrai Excel fera une sauvegarde avant d'écrire, par sécurité.
- Le jeton expire dans 1 an : voir README, « Changer le jeton GitHub ».

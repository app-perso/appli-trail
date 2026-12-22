# Appli Trail

Appli personnelle de suivi d'entraînement trail (PWA, 100 % gratuite).

👉 **Appli en ligne : https://app-perso.github.io/appli-trail/**

- `CAHIER_DES_CHARGES.md` : tout ce que l'appli doit faire. **Claude Code : lis-le en entier avant de commencer.**
- Les maquettes visuelles d’origine contenaient des données personnelles : elles sont rangées, chiffrées, dans le dépôt privé (`archives/`).
- `src/` : le code de l'appli (React + TypeScript).
- `.github/workflows/deploy.yml` : publie l'appli automatiquement sur GitHub Pages à chaque envoi sur `main`.

## Avancement

- [x] Étape 1 — Fondations (PWA installable, thème jour / nuit, navigation, base de données, sauvegarde / restauration)
- [x] Étape 2 — Saisie quotidienne (check-in du matin, débrief, débrief renfo, séances du jour)
- [x] Étape 3 — Captures Suunto (lecture automatique des captures, écran de vérification)
- [x] Étape 4 — Plan & Excel (import de l'historique v18, écran Plan, export pour l'analyse)
- [x] Étape 5 — Analyse (Charge & alertes, Progression et couloir, anneaux de la semaine, feu du jour)
- [x] Étape 6 — Courses (profil de saison, Mes courses, plan de course GPX) + navigation par balayage
- [x] Étape 7 — Parcours et finitions (parcours, curseurs du sommeil, finitions)

## Ajouts après les 7 étapes

- Onglet Semaine (séance du jour, chemin de la prépa, but de la semaine), check-in sur l'Accueil
- Carte + profil GPX (fond OpenStreetMap)
- Coach : propositions d'adaptation du plan (règles de prudence) + résumé à discuter avec Claude
- Import des séances Suunto (.fit) et de l'historique `suunto_resume.json`
- Plan piloté par fichier JSON (voir **[PLAN_FORMAT.md](PLAN_FORMAT.md)**), règles d'alerte paramétrables, journal du coach, historique des versions
- Courses : fiches parcours publiques + calendrier personnel reçu chiffré du dépôt privé (voir **[COURSES_FORMAT.md](COURSES_FORMAT.md)**)
- Module **Renfo** : exercices et séances décrits dans des fichiers JSON, animations, mode guidé (voir [Module Renfo](#module-renfo))

## Architecture : code public, données privées chiffrées

```
 Mac (dossier « Plan trail Claude »)          GitHub                                   iPhone (appli)
 ┌──────────────────────────────┐   chiffré   ┌───────────────────────────────┐  chiffré  ┌──────────────────────┐
 │ Plan Excel, Semaine_*.csv    │ ──────────► │ app-perso/appli-trail-data     │ ◄───────► │ IndexedDB (local)     │
 │ mot de passe : trousseau     │ ◄────────── │ (PRIVÉ) fichiers *.json.enc    │           │ clé dérivée, jeton    │
 └──────────────────────────────┘             └───────────────────────────────┘           └──────────────────────┘
                                              ┌───────────────────────────────┐
                                              │ app-perso/appli-trail (PUBLIC)│ ──► GitHub Pages (le code de l'appli)
                                              │ code + infos publiques courses│
                                              └───────────────────────────────┘
```

- **Dépôt public `app-perso/appli-trail`** : uniquement le code, les exercices de renfo et les fiches **publiques** des courses (distance, ravitos, matériel). Aucune donnée personnelle. Le `.gitignore` bloque Excel, CSV, JSON de données, `.fit`, `.gpx`, `.enc` et tout fichier de mot de passe ou de jeton.
- **Dépôt privé `app-perso/appli-trail-data`** : toutes tes données, **chacune chiffrée** (AES-GCM 256 bits, clé tirée du mot de passe avec PBKDF2-SHA-256, 600 000 tours). Même si quelqu'un lisait ce dépôt, il ne verrait que du charabia.

| Fichier du dépôt privé | Contenu | Écrit par |
| --- | --- | --- |
| `cle.json` | sel + contrôle du mot de passe (pas secret) | Mac (une fois) |
| `plan/plan.json.enc`, `plan/versions/*.json.enc` | plan en cours + toutes ses versions | « synchronise le plan » |
| `profil/profil.json.enc` | courses (objectifs, chronos), lieux, parcours, FC, ravito testé | Mac |
| `courses/gpx/<course>.gpx.enc` | tracés GPX des courses | Mac |
| `realise/seances/<date>_<id>.json.enc` | une séance faite : résumé, ressentis, rotule, charges de renfo | téléphone |
| `realise/checkins/<date>.json.enc` | un check-in du matin : sommeil, forme, douleurs | téléphone |
| `archives/…` | ancien cahier des charges et maquettes | Mac (une fois) |

- **Mot de passe** : sur le Mac, seulement dans le **trousseau macOS** (service `appli-trail-data`). Sur le téléphone, il n'est **jamais** gardé : seule une clé non exportable dérivée du mot de passe est stockée.
- **Jeton GitHub** : « fine-grained », limité au seul dépôt privé, droit « Contents » en lecture et écriture. Gardé dans le trousseau du Mac et sur le téléphone.
- **Séances .fit** : seul le résumé part (date, sport, durée, distance, D+, D−, FC moyenne / max, minutes par zone). **Aucune coordonnée GPS n'est stockée ni envoyée.**
- **Hors connexion** : les envois attendent dans une file sur le téléphone et partent au retour du réseau. Le plan est relu à chaque ouverture de l'appli.
- **Sans jeton ou avec un mauvais mot de passe** : l'appli reste utilisable avec ce qui est déjà sur le téléphone et affiche un message clair (Réglages → Données privées). Rien n'est envoyé.

### Les 3 commandes du Mac

À lancer dans le dossier du code (`appli-trail`), dans le Terminal (ou demande-les à Claude Code avec la phrase entre guillemets) :

| Phrase | Commande | Ce qu'elle fait |
| --- | --- | --- |
| « synchronise le plan » | `npm run synchronise-plan` | lit le dernier Excel du dossier `~/Desktop/Plan trail Claude`, le convertit, le chiffre, l'envoie et affiche les changements. Format : [FORMAT_EXCEL.md](FORMAT_EXCEL.md) |
| « récupère ma semaine » | `npm run recupere-semaine` | récupère les séances et check-ins de la semaine, écrit `Semaine_AAAA-MM-JJ.csv` (et `Semaine_AAAA-MM-JJ_tours.csv` : chaque tour des séances de qualité, avec son rôle), remplit « Fait ? », « Sensations », « Rotule » dans l'Excel (après une sauvegarde) et affiche le bilan, avec les indicateurs des séances de qualité (régularité, dérive, FC de récup, comparaison) |
| « synchro complète » | `npm run synchro-complete` | les deux, dans cet ordre, puis un résumé |

Option : `npm run recupere-semaine -- --semaine 2027-01-04` pour une autre semaine (le lundi).

### Configurer (ou reconfigurer) le téléphone

1. Sur le Mac : `npm run qr-telephone`. Un QR code s'affiche dans le Terminal (et dans une page qui s'efface toute seule après 3 minutes). Il n'est **jamais** enregistré dans le dépôt.
2. Sur l'iPhone : appli → **Réglages** → **Données privées** → **Scanner le QR code de configuration**, et vise l'écran du Mac.
3. « Téléphone connecté et synchronisé ✓ » apparaît. C'est fini.

Nouveau téléphone, ou appli réinstallée : refais simplement ces 3 étapes. Pour couper l'accès d'un téléphone : **Réglages → Données privées → Déconnecter ce téléphone**.

### Changer le jeton GitHub

1. Crée un nouveau jeton (étapes exactes dans [A_FAIRE_PAR_MOI.md](A_FAIRE_PAR_MOI.md), partie 2) et supprime l'ancien sur GitHub.
2. Sur le Mac : `npm run nouveau-jeton` (colle le nouveau jeton quand il est demandé).
3. Reconfigure le téléphone (QR code ci-dessus).

### Changer le mot de passe de chiffrement

1. Sur le Mac : `npm run changer-mot-de-passe`. Un nouveau mot de passe fort est créé, **tous** les fichiers du dépôt privé sont rechiffrés avec, puis le QR code s'affiche.
2. Reconfigure le téléphone en scannant ce QR code (l'ancien mot de passe ne marche plus).

### Tests

- `npm run test-prive` : chiffrement et dépôt (faux GitHub local).
- `npm run test-mac` : les commandes du Mac sur un Excel **factice**.
- `npm run test-qualite` : séances de qualité sur un .fit **factice** (tours, découpage, indicateurs, comparaison, aucune coordonnée GPS).
- `npm run build && npx vite preview --port 4173`, puis `npm run test-e2e` : l'appli dans un iPhone simulé, les deux sens de synchronisation avec des données factices.

## Pour un développeur

```bash
npm install
npm run dev      # appli locale sur http://localhost:5173/appli-trail/
npm run build    # version finale dans dist/
```

## Module Renfo

Le module Renfo (onglet **Plan → Renfo**) héberge des séances de renforcement musculaire : il **stocke**, **décrit** et **guide pas à pas** n'importe quelle séance. Les contenus sont de simples fichiers JSON : **ajouter ou modifier un exercice ou une séance ne demande aucun changement de code.**

```
src/data/renfo/
├── lieux.json          les lieux et le matériel qu'on y trouve
├── materiel.json       la liste du matériel
├── categories.json     les catégories d'exercices
├── exercices/          1 fichier par exercice   (nom du fichier = id, ex. squat-bulgare.json)
└── seances/            1 fichier par séance     (nom du fichier = id, ex. qualite-descente.json)
```

- **Déposer un fichier** dans `exercices/` ou `seances/` suffit : il est inclus dans l'appli à la prochaine publication.
- **Contrôle automatique** : `npm run verifier-renfo` vérifie tous les fichiers (et se lance avant chaque `npm run build`). Une erreur (id inconnu, champ manquant, lieu ou matériel inexistant…) **bloque la publication** avec un message en français ; les avertissements n'empêchent rien.
- **Aucune donnée personnelle dans ces fichiers** (le dépôt est public). Le lieu choisi et le niveau de chaque séance sont gardés sur le téléphone, dans les réglages (donc dans la sauvegarde).
- Les types de référence sont dans `src/lib/renfo/types.ts`.

### Lieux, matériel, catégories

`lieux.json` : une liste de lieux. Le **poids du corps (`aucun`) est toujours disponible**, il n'est pas à lister.

```json
{ "id": "maison-equipee", "nom": "Maison équipée", "court": "Maison +",
  "description": "À la maison : élastiques et mini-bands, haltères ou kettlebell.",
  "materiel": ["elastique", "halteres", "kettlebell"] }
```

`materiel.json` : `{ "id": "elastique", "nom": "Élastique / mini-band" }`. `categories.json` : `{ "id": "jambes", "nom": "Jambes" }`.
Les **ids** sont en minuscules, chiffres et tirets (`mollets-chevilles`). Pour ajouter un 5ᵉ lieu : l'ajouter dans `lieux.json`, il apparaît tout seul dans les sélecteurs.

### Fichier exercice (`exercices/<id>.json`)

| Champ | Obligatoire | Rôle |
|---|---|---|
| `id`, `nom` | oui | identifiant (= nom du fichier) et nom affiché |
| `categorie` | oui | id d'une catégorie de `categories.json` |
| `muscles` | oui | liste de textes |
| `mouvement` | non | famille de mouvement (ex. `fente`, `excentrique-quadriceps`) : sert à trouver un remplaçant automatique dans un lieu sans équivalence déclarée |
| `unilateral` | non | `true` = une jambe (ou un côté) à la fois : le guidage enchaîne droite puis gauche |
| `sans_equivalent` | non | `true` = exercice propre à un lieu (ex. montée sur sentier) : simplement retiré ailleurs |
| `lieux` | oui | **où l'exercice se fait directement**, et avec quoi (voir ci-dessous) |
| `equivalences` | non | **où il ne se fait pas** : par quoi le remplacer (voir ci-dessous) |
| `description` | oui | `depart` (texte), `execution` (liste d'étapes), `respiration` (texte), `tempo` (texte) |
| `consignes` | oui | **2 ou 3** consignes clés |
| `erreurs` | oui | au moins une erreur fréquente |
| `alerte_genou` | non | `{ "niveau": "vigilance" ou "forte", "texte": "…" }` pour les exercices qui chargent la rotule |
| `variantes` | non | `{ "faciles": [{ "nom", "note" }], "difficiles": [{ "nom", "note" }] }` |
| `animation` | oui | voir « Animation » |

**`lieux`** : une clé par lieu où l'exercice se fait, avec le matériel utilisé (qui doit exister dans ce lieu) et une précision facultative.

```json
"lieux": {
  "salle":  { "materiel": ["presse"], "note": "Règle le siège pour ne pas dépasser 90° de flexion." },
  "dehors": { "materiel": ["marche"] }
}
```

**`equivalences`** : pour chaque lieu où l'exercice ne se fait pas, l'exercice de remplacement (qui doit, lui, se faire dans ce lieu) et une note.

```json
"equivalences": {
  "maison":         { "exercice": "squat-bulgare", "note": "Au poids du corps, tempo lent, ou mini-band autour des cuisses." },
  "maison-equipee": { "exercice": "squat-bulgare", "note": "Avec haltères ou kettlebell." }
}
```

Si un lieu n'a ni entrée dans `lieux` ni dans `equivalences`, l'appli cherche un autre exercice du **même `mouvement`** faisable dans ce lieu (en préférant le moins chargeant pour la rotule) ; à défaut, l'étape est retirée de la séance et signalée.

### Animation d'un exercice

Une silhouette stylisée, animée par des **positions clés** : pas de dessin à faire. Chaque position clé décrit uniquement **ce qui change** ; le reste est repris de la position précédente. L'animation boucle (elle revient à la première position).

```json
"animation": {
  "duree_ms": 6000,
  "ancrage": { "joint": "hanche", "x": 0 },
  "arrivee": 1,
  "decor": [ { "type": "mur", "x": -17 } ],
  "poses": [
    { "t": 0,   "tronc": 0, "jambes": { "cuisse": 0,  "tibia": 0, "pied": 90 } },
    { "t": 0.3, "jambes": { "cuisse": 78 } },
    { "t": 0.8 },
    { "t": 1,   "jambes": { "cuisse": 0 } }
  ]
}
```

- **Angles** en degrés, mesurés **depuis la verticale vers le bas**, positifs vers **l'avant** (le sens du regard, vers la droite). `cuisse` = hanche→genou, `tibia` = genou→cheville, `pied` = cheville→orteils (90 = pied à plat, 45 = sur la pointe). Le **tronc** se mesure depuis la verticale vers le haut (0 = droit, 90 = horizontal vers l'avant, valeur négative = penché en arrière). Exemple : genou à 90° (cuisse horizontale, mollet vertical) = `cuisse: 90, tibia: 0`.
- **Jambes** : `jambes` règle les deux ensemble ; `jambe_av` (jambe de devant, **jambe de travail** si `unilateral`, colorée) et `jambe_ar` les distinguent. **Bras** : `bras` et `bras_ar` avec `haut` (épaule→coude) et `avant` (coude→poignet). `tete` (facultatif) : par défaut dans le prolongement du tronc.
- **`t`** : moment dans la boucle, de 0 à 1, dans l'ordre croissant, la première position à `0`. Deux positions identiques à la suite = une **tenue** (ex. `{ "t": 0.3, … }` puis `{ "t": 0.8 }`).
- **`ancrage`** : l'articulation qui reste fixe dans l'image (défaut : `cheville_av` posée au sol). Sans `y`, le point le plus bas de la silhouette touche le sol ; avec `y`, l'articulation est à cette hauteur (ex. orteil sur une marche de 12 : `"y": 13`, hanche d'une machine : `"y": 34`). Articulations : `hanche`, `epaule`, `tete`, `coude`, `poignet`, `genou_av`, `cheville_av`, `orteil_av`, `genou_ar`, `cheville_ar`, `orteil_ar`.
- **`decor`** (matériel suggéré, facultatif) : `marche` / `banc` (`x`, `largeur`, `hauteur`), `mur` (`x`), `siege` (`x`, `y`, `dossier` = inclinaison en degrés), `elastique` (`entre`: deux articulations), `halteres` / `kettlebell` (`joint`), `plateau` / `coussin` (`joint`, pour les machines). Positions en unités de la scène : x vers la droite, y vers le haut depuis le sol (la silhouette debout mesure environ 170).
- **`pente`** (facultatif) : inclinaison du sol en degrés (positif = montée). Tout est écrit dans le repère du sol puis incliné : les angles du tronc se mesurent par rapport à la perpendiculaire au sol.
- **`vue`** (facultatif) : `"profil"` (défaut) ou `"face"` (jambes et bras écartés de chaque côté).
- **`arrivee`** : index de la position montrée en image fixe « arrivée » (défaut : la 2ᵉ). Si l'utilisateur a activé « Réduire les animations » sur son téléphone, l'appli affiche deux images fixes, départ et arrivée, à la place de la boucle.

### Fichier séance (`seances/<id>.json`)

```json
{
  "id": "qualite-descente",
  "titre": "Qualité descente",
  "objectif": "Ce que la séance travaille et pourquoi.",
  "duree_min": "25-40",
  "version_reference": "dehors",
  "regle_passage": "Texte affiché pour passer au niveau suivant.",
  "versions": { "dehors": { "echauffement": {…}, "blocs": […], "retour_calme": {…} } },
  "niveaux": [ … ]
}
```

- `duree_min` : un nombre ou une fourchette `"25-40"`. `version_reference` : la version prise comme modèle quand le lieu choisi n'a pas de version (par défaut, la première).
- **`versions`** : **une version par lieu** (clé = id de lieu). Chaque version contient `echauffement` et `retour_calme` (facultatifs : `{ "duree_min", "consigne", "etapes": [exercices] }`) et `blocs` (obligatoire). **Si le lieu choisi n'a pas de version**, l'appli prend la version de référence et remplace automatiquement chaque exercice par son équivalent (voir plus haut) ; elle indique ce qui a été remplacé ou retiré.
- **Blocs** (`blocs`), de deux types :
  - `"type": "series"` : des exercices faits en séries (`titre`, `consigne`, `repos_entre_exos_s`, `exercices`).
  - `"type": "circuit"` : on **enchaîne** les exercices, `tours` fois **ou** pendant `duree_min` minutes (le nombre de tours est alors estimé, 8 au plus), avec `repos_entre_exos_s` entre les exercices et `repos_tour_s` entre les tours.
- **Exercice dans un bloc ou une phase** (`ItemExercice`) :

| Champ | Rôle |
|---|---|
| `ref` | identifiant local, unique dans la version (sert aux niveaux) |
| `exercice` | id d'un exercice de la bibliothèque… |
| `libre` | …**ou** une étape libre : `{ "nom": "Marche active", "description": "…" }` (exactement l'un des deux) |
| `series` | nombre de séries (défaut 1) |
| `reps` | répétitions : un nombre ou une fourchette `"10-15"` |
| `duree_s` | durée de travail en secondes : un nombre ou `"30-45"` (le chrono part de la valeur haute) |
| `tempo` | `"3-1-1-0"` : descente, pause en bas, montée, pause en haut (secondes) |
| `charge` | indication de charge, texte libre |
| `unilateral` | `true` : droite puis gauche à chaque série ; `false` : pas de côtés (ex. fentes alternées) ; absent : valeur de l'exercice |
| `repos_s` | repos entre les séries (défaut 60 s) |
| `note` | consigne affichée en évidence pendant l'exercice |

  Sans `reps` ni `duree_s`, l'étape se fait « à ton rythme » : l'utilisateur touche « Fait » quand il a terminé (ex. montée en marchant).
- **`niveaux`** (1 à 4, numérotés dans l'ordre) :

```json
{ "niveau": 3, "titre": "Une variante plus dure", "resume": "…", "duree_min": 40, "contexte": "…",
  "blocs":      { "circuit": { "duree_min": 30 } },
  "surcharges": { "fentes": { "reps": 15 }, "chaise": { "duree_s": 45, "note": "…" } },
  "option_unique": { "libelle": "Choisis UNE variante", "options": [
      { "id": "chaise-90", "libelle": "Chaise à 90°", "consigne": "…", "surcharges": { "chaise": { "note": "…" } } } ] },
  "regle_passage": "…" }
```

  `surcharges` remplace des paramètres d'exercices, **par `ref`** (les `ref` doivent exister dans la version de référence). `blocs` remplace `duree_min` ou `tours` d'un circuit, **par id de bloc**. `option_unique` : l'utilisateur en choisit **une seule** (« une variante plus dure à la fois »). `regle_passage` : règle de passage vers le niveau suivant, en texte ; à défaut, celle de la séance. La règle s'affiche sur l'écran de la séance et à la fin du guidage.

### Le mode guidé

Depuis le détail d'une séance : **Démarrer la séance**. L'appli construit la suite d'étapes depuis la version résolue (lieu, niveau, variante) : séries et repos, circuits, droite puis gauche pour les exercices unilatéraux. Pendant la séance : exercice en cours avec son animation et ses consignes clés, chrono de travail ou nombre de répétitions à valider (« Fait »), compte à rebours du repos avec aperçu de l'exercice suivant, bips à la fin de chaque exercice et repos, écran maintenu allumé (Wake Lock), **pause**, **retour**, **passer** et fin anticipée d'un circuit.
Limites de l'iPhone : **pas de vibration** (non permise par iOS : l'écran clignote à la place), et le maintien de l'écran allumé demande iOS 16.4 ou plus pour une appli installée.

### Ajouter du contenu avec Claude

Donne à Claude la section ci-dessus (ou ce README) et un exercice ou une séance à ajouter : il écrit le fichier JSON, tu le déposes dans `src/data/renfo/exercices/` ou `seances/`, puis `npm run verifier-renfo` te dit si tout est valide. Pense à relire l'avis médical : les alertes rotule et les règles de passage sont des repères généraux qui ne remplacent pas l'avis d'un kiné.


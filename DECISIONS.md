# Décisions prises en autonomie

Mission du 10/12/2026 (synchronisation chiffrée ordi ↔ appli, courses). Tu n'étais pas devant l'écran : voici les choix que j'ai faits, et pourquoi.

## Accès et prérequis

- **Dossier « Plan trail Claude » du Mac** : pas accessible depuis cette session (le Mac ne le partage pas aux sessions dans le cloud). J'ai travaillé avec les fichiers que tu as envoyés dans la conversation : ton plan Excel, le GPX de Chianti, le PDF du matériel du Val d'Aran et les captures (Chianti et Val d'Aran). Les commandes Mac lisent et écrivent bien dans `~/Desktop/Plan trail Claude`.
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

## Configuration du téléphone

- **QR code lu par l'appli elle-même** (et pas par l'appareil photo) : sur iPhone, l'appli installée sur l'écran d'accueil n'a pas les mêmes données que Safari ; un lien ouvert par l'appareil photo n'arriverait pas dans l'appli. J'ai ajouté **jsQR** (gratuit, licence Apache 2.0, ~45 ko chargés seulement à l'ouverture du scanner). Solution de secours : coller le code.
- **Le mot de passe n'est jamais gardé sur le téléphone** : l'appli dérive la clé, puis ne garde que cette clé, en mode « non exportable » (le navigateur refuse de la ressortir). Le jeton GitHub, lui, est gardé (il faut bien l'envoyer à GitHub) ; il n'est jamais inclus dans les sauvegardes ni les exports.
- **Synchro automatique** à l'ouverture de l'appli, au retour du réseau et au retour dans l'appli ; bouton « Synchroniser maintenant » dans Réglages.

## Plan reçu dans l'appli

- Le plan chiffré (`plan/plan.json.enc`) suit le format déjà connu de l'appli (`PLAN_FORMAT.md`), avec en plus : priorité, lieu, D−, détail du renfo et une clé `ref` (date|séance) qui sert à retrouver la ligne de l'Excel au retour.
- **Séances déjà faites jamais touchées** : on réutilise le mécanisme d'import existant (seules les séances à venir non faites sont remplacées ; « revenir à la version précédente » marche toujours).
- **Badge « Plan mis à jour »** sur l'accueil, avec la liste des changements calculée sur le Mac ; il disparaît avec « OK, vu ». Le tout premier plan reçu sur un téléphone n'affiche pas de badge (rien n'a « changé »).
- **Si la synchro échoue** (jeton, mot de passe, dépôt), un encadré clair sur l'accueil renvoie aux Réglages ; l'appli reste utilisable avec ses données locales. Une simple absence de réseau ne déclenche aucun message.

## Réalisé et ressentis envoyés au dépôt privé

- **Envoi automatique** : chaque séance enregistrée (débrief, renfo, import .fit) et chaque check-in part chiffré dans `realise/seances/<date>_<id>.json.enc` ou `realise/checkins/<date>.json.enc` (un fichier par séance ou par jour : pas de conflit). Une modification remplace le fichier ; une suppression le retire.
- **Hors connexion** : file d'attente dans le téléphone, vidée à la prochaine synchro (ouverture, retour du réseau). Testé avec le réseau coupé.
- **Seulement le récent (21 jours)** : un import d'historique (Excel, Suunto) ne déclenche pas des centaines d'envois.
- **Débrief** : ajout des curseurs **Sensations (1–5)** et **Rotule (0–10)**, les colonnes de ton Excel. Pour le renfo, saisie des **charges et répétitions réelles**, pré-remplies avec ce que prévoit le plan.
- **Fichiers .fit** : l'appli ne garde plus que le résumé (date, sport, durée, distance, D+, D−, FC moyenne et max, temps par zone). La trace détaillée n'est plus enregistrée (elle n'était affichée nulle part) ; aucune position GPS n'a jamais été lue. Les captures d'écran ne sont jamais envoyées.

## Commandes du Mac

- **Node (gratuit) + scripts du dépôt public** : `npm run synchronise-plan`, `recupere-semaine`, `synchro-complete`, `qr-telephone`, `init-donnees`, `nouveau-jeton`, `changer-mot-de-passe`. Un fichier `CLAUDE.md` indique à Claude, sur ton Mac, quelle commande lancer quand tu dis « synchronise le plan », etc.
- **Lecture de l'Excel sans bibliothèque Excel** : la bibliothèque déjà présente (exceljs) plante sur ton fichier (il contient des graphiques). J'ai écrit un petit lecteur `.xlsx` (`scripts/mac/xlsx.ts`, avec jszip, déjà installé par exceljs). Avantage : pour remplir « Fait ? », « Sensations », « Rotule », il ne modifie **que ces cellules** dans le fichier (styles, formules, graphiques intacts).
- **Conversion** : Endurance et Qualité → course, Sortie longue → trail, Course → compétition. Intensités : EF → Z1-Z2, VMA → Z5, Modéré → Z2-Z3. Séance clé ★ = « Indispensable » + Qualité / Sortie longue / Course (sinon presque toutes les séances seraient clés). Les objectifs km / D+ de la semaine sont recalculés (les totaux de l'onglet Semaines sont des formules sans valeur enregistrée).
- **Chaque ligne a une clé `date|séance`** : elle relie le plan, les débriefs de l'appli et la ligne de l'Excel à remplir.
- **Le mot de passe** est créé par `init-donnees` sur ton Mac et rangé dans le trousseau macOS ; il ne s'affiche jamais (tu peux le voir dans l'app « Trousseaux d'accès » si besoin). Le jeton GitHub est rangé au même endroit.
- **QR code** : affiché dans le terminal et dans une page temporaire hors du dépôt, effacée au bout de 3 minutes.
- **Format documenté** dans `FORMAT_EXCEL.md`.

## « Récupère ma semaine » et « synchro complète »

- **Semaine visée** : celle d'hier. Lancé le dimanche soir → la semaine en cours ; lancé le lundi → la semaine qui vient de finir. Option `--semaine AAAA-MM-JJ` pour une autre semaine.
- **CSV** `Semaine_AAAA-MM-JJ.csv` (date du lundi) : séparateur « ; » et virgule décimale, pour s'ouvrir directement dans Excel / Numbers en français. Une ligne par séance prévue (+ séances hors plan, + jours avec seulement un check-in).
- **Excel** : seules les cellules « Fait ? » (Oui / Non), « Sensations » et « Rotule » des séances débriefées sont écrites ; une séance pas encore débriefée reste vide. Copie de sauvegarde `… sauvegarde <date>.xlsx` avant chaque écriture. Les formules (onglet Semaines) se recalculent à l'ouverture.
- **Signal** du bilan (même règle que ton Excel) : ALERTE si rotule ≥ 3, sensations ≤ 2 ou sommeil ≤ 2.
- **Tests** : `npm run test-mac` rejoue tout (init, plan, semaine, synchro complète, erreurs, changement de mot de passe) avec un Excel factice (`scripts/tests/fixtures/`) et un faux GitHub. Vérifié aussi sur une copie de ton vrai fichier : il reste lisible, graphiques compris.

## Données personnelles sorties du dépôt public (étape 8)

- **Profil privé** (`profil/profil.json.enc`, chiffré) : tes courses (chronos, objectifs, course principale), tes lieux de vie, les vrais noms de tes lieux de renfo, tes parcours, ta FC repos / max et ton ravito testé. L'appli l'applique à chaque nouvelle `version` du profil. Sans profil, elle affiche des valeurs génériques (« Maison » / « Ailleurs », FC 60 / 190, aucune course).
- **Plus aucune donnée de départ dans le code** : les courses et parcours pré-remplis (`seed.ts`) et le calendrier (`calendrier.json`) sont supprimés. Ils sont dans le fichier de départ `appli-trail-donnees-initiales.json` (voir A_FAIRE_PAR_MOI.md), qui part chiffré dans le dépôt privé.
- **Lieux de renfo** : les identifiants publics deviennent génériques (`salle`, `maison`, `maison-equipee`, `dehors`). Les vrais noms arrivent par le profil. Pour ne pas écrire les anciens identifiants dans le code, il n'y a pas de conversion automatique : le lieu choisi dans le Renfo revient une fois sur le premier lieu, il suffit de le rechoisir.
- **Parcours** : ceux du profil ont un identifiant `profil:…` et sont remplacés à chaque nouvelle version du profil ; ceux que tu crées sur le téléphone ne sont jamais touchés. Un parcours identique déjà présent (même lieu, même nom) est remplacé sans doublon, en gardant son tracé GPX.
- **Ravito testé** : n'apparaît dans le plan de course que s'il est dans le profil.
- **Documents** : le cahier des charges public est nettoyé (prénom, courses, lieux, FC, produits retirés) ; l'original et les maquettes (qui contenaient des données) sont archivés chiffrés dans le dépôt privé (`archives/`) et retirés du dépôt public. Ils restent dans l'**historique** git : voir A_FAIRE_PAR_MOI.md (rien n'a été purgé).
- **Tracé GPX de Chianti** : simplifié (un point sur deux, sans heures) et chiffré dans `courses/gpx/chianti-100k-2027.gpx.enc` ; l'appli le relie à la course.
- **Déconnecter le téléphone** efface aussi le profil du téléphone (les courses déjà enregistrées restent dans l'historique local).

## Fiches des courses (étape 9)

- **Chianti** : ton tableau officiel donne **73,9 km / 2 900 m D+ / 2 900 m D−** (Radda → Radda, départ samedi 7h00), et non 100 km. J'ai gardé le nom « 100K » mais mis les vrais chiffres du tableau. Le matériel vient de la colonne « 100K » du tableau UTMB que tu as envoyé (je suppose que c'est celui de Chianti) : **à revérifier**.
- **Val d'Aran TDL** : 74,8 km / 5 111 m D+ / 4 853 m D−, départ Bossòst mercredi 7h30, barrières jusqu'au jeudi 4h00 ; matériel d'après le PDF officiel.
- Les barrières du jeudi (« jeu. 02:00 ») s'affichent dans la fiche mais ne sont pas reprises automatiquement dans le plan de course (qui ne gère qu'une heure du même jour).
- **Profils et cartes** : images réduites et rangées dans `public/courses/<id>/` (infos publiques de la course, rien de personnel).
- **Èze et SaintéLyon** : fiches simples (lieu, distance connue) ; ravitos et matériel « à compléter » quand les règlements 2027 sortent.
- **Objectifs et chronos** : uniquement dans le profil privé chiffré. Le tracé GPX de Chianti est chiffré dans le dépôt privé et relié tout seul à la course.

## Finitions (étape 10)

- **Purge de l'historique** : non faite (ta règle). Les textes à effacer sont forcément personnels, donc la liste de remplacements et le « mailmap » (pour ton e-mail du 1er commit) ne sont **pas** dans le dépôt : je te les ai envoyés à part, à ranger dans `~/Desktop/Plan trail Claude`. La commande a été testée sur une copie jetable : l'historique ressort propre et les fichiers actuels sont identiques.
- **Jeton** : expiration conseillée à 1 an (GitHub n'autorise pas « jamais » pour les jetons fine-grained dans la plupart des comptes).
- **Bug corrigé** : `init-donnees` effaçait deux fois le fichier de départ (erreur au 2e effacement). Le test Mac vérifie maintenant l'envoi chiffré puis l'effacement de ce fichier.

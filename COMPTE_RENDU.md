# Compte rendu de la mission « données privées »

Date : 10 décembre 2026. Les choix que j'ai faits seul sont expliqués dans [DECISIONS.md](DECISIONS.md).

## ✅ Ce qui est fait

**0. Confidentialité**
- Chiffrement de chaque fichier de données : AES-GCM 256 bits, clé dérivée du mot de passe (PBKDF2-SHA-256, 600 000 tours). Même code sur le Mac et dans l'appli.
- Mot de passe fort généré sur le Mac, rangé **seulement** dans le trousseau macOS. Jamais stocké sur le téléphone (seulement une clé non exportable).
- Configuration du téléphone en une fois par **QR code** local (`npm run qr-telephone`), jamais enregistré.
- `.gitignore` strict : aucun Excel, CSV, JSON de données, .fit, .gpx, .enc, mot de passe ni jeton ne peut être commité.
- **Audit** : toutes les données personnelles des fichiers actuels ont été retirées du dépôt public (prénom, courses et chronos, objectifs, lieux de vie, nom de la salle, parcours, FC, ravito, maquettes, nom de l'ancien Excel). Elles sont dans le fichier de départ qui part **chiffré** dans le dépôt privé (profil, archives). Liste finale des fichiers publics vérifiée : plus rien de personnel.
- L'**historique git** en contient encore : rien n'a été purgé (comme demandé). Tout est décrit, avec la commande testée, dans A_FAIRE_PAR_MOI.md, partie 6.

**1. Plan ordi → appli** (« synchronise le plan »)
- Lit le dernier Excel (onglets Séances, Semaines, Renfo, Historique des ajustements) en s'adaptant aux vraies colonnes (format documenté dans [FORMAT_EXCEL.md](FORMAT_EXCEL.md)). Ton vrai plan Excel passe sans avertissement.
- Renfo détaillé (exercices, séries, charges de la semaine, alertes) relié aux fiches animées du module Renfo.
- Chiffré, envoyé avec une date de version, avec l'historique des versions et le résumé des changements.
- Dans l'appli : relu à chaque ouverture, déchiffré, date de version, badge « Plan mis à jour » avec la liste des changements. Les séances déjà faites sont gardées.

**2. Réalisé appli → ordi** (« récupère ma semaine »)
- L'appli envoie, chiffré, un fichier par séance (débrief : plaisir, fatigue, flemme, sensations, rotule, douleurs, charges et répétitions du renfo, résumé de la montre) et un par jour (sommeil : coucher, lever, qualité ; forme ; douleurs).
- Fichiers .fit : **seulement le résumé** (date, sport, durée, distance, D+, D−, FC moy / max, minutes par zone). Aucune coordonnée GPS stockée ni envoyée.
- File d'attente hors connexion : les envois partent au retour du réseau.
- Sur le Mac : `Semaine_AAAA-MM-JJ.csv` et colonnes « Fait ? », « Sensations », « Rotule » remplies dans l'Excel, **après une sauvegarde**, sans toucher au reste (styles et graphiques gardés).

**3. « synchro complète »** : récupère la semaine, puis synchronise le plan, puis un résumé.

**4. Courses**
- Ton calendrier personnel (courses faites et à venir, chronos, objectifs, course principale, suppression d'une course) est **dans le profil privé chiffré**, plus dans le code.
- Fiches publiques complètes pour **Chianti** (73,9 km / 2 900 m, profil, carte, 7 points, barrières, matériel) et **Val d'Aran TDL** (74,8 km / 5 111 m, profil, carte, 7 points, barrières, matériel du PDF). Èze et SaintéLyon : fiches simples, à compléter quand les règlements 2027 sortiront.
- Tracé GPX de Chianti chiffré dans le dépôt privé, relié tout seul à la course.

**5. Tests**
- `npm run test-prive` : 16 tests (chiffrement, mauvais mot de passe, mauvais jeton, dépôt…).
- `npm run test-mac` : 7 tests sur un Excel factice (init, synchronise le plan, aucun changement, récupère ma semaine, synchro complète, jeton faux, changement de mot de passe).
- `npm run test-e2e` : 17 étapes dans un iPhone simulé, dans les deux sens, avec des données factices. Cela inclut l'appli sans configuration, les mauvais jeton, mot de passe et code, le plan v1 puis v2 avec le badge, le débrief hors connexion puis son envoi, l'absence de GPS, le profil reçu et la déconnexion.
- L'appli reste utilisable sans jeton ou avec un mauvais mot de passe : message clair, rien d'exposé.
- README : architecture, les 3 commandes, configurer ou reconfigurer le téléphone, changer le mot de passe ou le jeton.

## ⏳ Ce qui reste

- **Créer le dépôt privé et le jeton** : la session cloud n'a pas le droit de le faire sur ton compte.
- **Tester sur le vrai Mac** : le dossier `~/Desktop/Plan trail Claude` n'était pas accessible depuis le cloud. Tout a été testé avec tes fichiers envoyés et un Excel factice.
- **Purger l'historique** du dépôt public, après ta validation.
- À vérifier par toi : le matériel de Chianti vient de la colonne « 100K » du tableau UTMB, et j'ai supposé que c'est bien Chianti.

## 👉 Ce que tu dois faire

Tout est expliqué pas à pas dans **[A_FAIRE_PAR_MOI.md](A_FAIRE_PAR_MOI.md)** :

1. Créer le dépôt privé `appli-trail-data` (2 min).
2. Créer le jeton « fine-grained » (3 min).
3. Préparer le Mac et y déposer le fichier de départ que je t'ai envoyé.
4. `npm run init-donnees`.
5. Scanner le QR code avec l'appli.
6. Si tu es d'accord : purger l'historique (commande prête et testée).

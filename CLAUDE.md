# Appli Trail — consignes pour Claude

- Le propriétaire débute en code : explique simplement, en français, étape par étape.
- **Dépôt PUBLIC** : aucune donnée personnelle (plan, séances, FC, sommeil, chronos, objectifs, lieux de vie). Les données perso vont, chiffrées, dans le dépôt privé `app-perso/appli-trail-data` (voir README, section Architecture).
- 100 % gratuit. Demander avant d'ajouter une dépendance.

## Commandes du Mac (dans ce dossier)

Quand le propriétaire dit… lance :

| Phrase | Commande |
| --- | --- |
| « synchronise le plan » | `npm run synchronise-plan` |
| « envoie les fiches des courses » | `npm run envoie-fiches-courses` |
| « récupère ma semaine » | `npm run recupere-semaine` |
| « synchro complète » | `npm run synchro-complete` |
| « configure mon téléphone » / « QR code » | `npm run qr-telephone` |
| « nouveau jeton » | `npm run nouveau-jeton` |
| « change le mot de passe » | `npm run changer-mot-de-passe` |

Ensuite, résume en français ce que la commande a affiché (changements du plan, bilan de la semaine).
Le dossier de travail est `~/Desktop/Plan trail Claude` (plan Excel, CSV de la semaine).

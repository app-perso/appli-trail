# Format attendu du plan Excel

La commande « synchronise le plan » lit **le fichier Excel le plus récent** du dossier `~/Desktop/Plan trail Claude` dont le nom contient « plan » (ex. `Plan_trail_dec-mars_2027.xlsx`). Les sauvegardes (`… sauvegarde …`) et fichiers temporaires (`~$…`) sont ignorés.

Les colonnes sont retrouvées **par leur titre** (ligne d'en-tête), pas par leur position : tu peux en ajouter ou les déplacer.

## Onglet « Séances » (obligatoire) — une ligne par séance

| Titre de colonne | Obligatoire | Utilisation |
| --- | --- | --- |
| `Sem.` | conseillé | Nom de la semaine (S1, S2…), relie aux onglets Semaines et Renfo |
| `Date` | oui | Date de la séance (cellule date Excel) |
| `Type` | oui | `Repos`, `Endurance`, `Qualité`, `Sortie longue`, `Renfo`, `Course`, `Vélo`, `Rando` |
| `Priorité` | non | `Indispensable`, `Ce serait bien`, `Optionnel` (« Indispensable » + Qualité / Sortie longue / Course = séance clé ★) |
| `Séance` | oui | Titre court. Pour le renfo, le **nom de la fiche** de l'onglet Renfo (ex. « Renfo ultra salle (léger) », « Descente niveau 2 ») |
| `Contenu` | non | Consignes détaillées |
| `Durée (min)`, `km`, `D+ (m)`, `D− (m)` | non | Nombres (une formule simple comme `=J3` est recalculée) |
| `Intensité` | non | `EF`, `VMA`, `Modéré`, `Seuil`… (traduit en zones Z1–Z5 pour l'appli) |
| `Lieu` | non | Affiché dans la fiche séance |
| `Fait ?`, `Sensations (1–5)`, `Rotule (0–10)` | non | **Remplies par « récupère ma semaine »** à partir des débriefs de l'appli |
| `Note` | non | Non lue |

## Onglet « Semaines » (facultatif)

Colonnes lues : `Sem.`, `Phase`, `Semaine` (Reprise / Charge / Allégée…), `Commentaire`. Les objectifs km et D+ de la semaine sont recalculés à partir des séances (course, trail, rando, compétition).

## Onglet « Renfo » (facultatif)

- **Progression** : tableau dont la 1re colonne est `Sem.` ; les colonnes `Presse unilat.`, `Leg ext. exc.`, `Bulgare`, `Mollets`, `Chaise`, `Gainage` donnent la charge de la semaine (ex. `3×8 · 8 kg`, `PDC 3×10`). Elle remplace la charge de départ de la fiche.
- **Fiches** : un bloc par fiche. Ligne de titre `Nom · lieu · durée` (ex. `Renfo ultra salle · Salle · 45'`), puis une ligne d'en-têtes `Exercice | Séries × reps | Tempo | Charge de départ | Repos | Consigne clé | Alerte rotule`, puis une ligne par exercice, jusqu'à une ligne vide. Une ligne `Règle du lendemain` est reprise telle quelle.
- Les exercices connus du module Renfo (presse, leg extension, bulgare, step-down, chaise, fentes arrière, planche, gainage latéral, mollets, descente engagée, montée en marchant) ont un lien vers leur fiche animée. « Descente niveau N » ouvre la séance guidée « Qualité descente » au niveau N.

## Onglet « Historique des ajustements » (facultatif)

Colonnes `Date | Semaines | Ce qui change | Pourquoi` : chaque ligne devient une décision du journal du coach dans l'appli.

## Ce que produit la conversion

Un plan au format `appli-trail-plan` (voir `PLAN_FORMAT.md`), chiffré dans le dépôt privé (`plan/plan.json.enc` + une copie datée dans `plan/versions/`), avec la liste des changements par rapport à la version précédente.

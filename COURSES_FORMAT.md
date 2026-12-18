# Courses : fiches parcours et mise à jour

Deux sortes de données, toutes **privées** (elles disent quelles courses tu prépares) :

- **Fiches parcours** : infos officielles de chaque course (distance, D+, profil, ravitos, barrières, matériel obligatoire, documents). Sur le Mac : `~/Desktop/Plan trail Claude/courses/<id>/fiche.json` + ses images, envoyées chiffrées dans le dépôt privé (`courses/fiches/<id>.json.enc`) par `npm run envoie-fiches-courses`.
- **Calendrier** : la liste de mes courses (faites / à venir, chronos, objectifs, course principale, suppressions). Ce sont des données **personnelles** : elles ne sont **pas** dans ce dépôt public mais dans le profil chiffré du dépôt privé (`profil/profil.json.enc`, champ `courses`). L'appli l'applique à chaque nouvelle `version` du profil.

## 1. Fiche parcours (exemple fictif)

```json
{
  "id": "trail-du-lac-2027",
  "nom": "Trail du Lac",
  "alias": ["Trail du lac"],
  "date": "2027-05-16",
  "distance_km": 25,
  "dplus": 1100,
  "dmoins": 1100,
  "lieu": "Village du lac",
  "depart": "Place du village",
  "heure_depart": "08:00",
  "site": "https://…",
  "profil_image": "profil.png",
  "carte_image": "carte.webp",
  "ravitos": [
    { "nom": "Col du lac", "km": 9.5, "type": "solide + liquide", "barriere": "10:30" }
  ],
  "materiel_obligatoire": ["Réserve d'eau 1 L", "Couverture de survie"],
  "materiel_conseille": ["Bâtons"],
  "documents": [{ "titre": "Règlement", "fichier": "reglement.pdf" }],
  "notes": "…",
  "maj": "2026-12-10"
}
```

- Images et PDF : dans le même dossier que `fiche.json` (ex. `courses/trail-du-lac-2027/profil.png`). Le champ `id` est pris du nom du dossier.
- La fiche est reliée à la course par son nom (ou un `alias`), ou par le champ `fiche` de la course.
- Seuls les champs connus sont affichés ; le reste est marqué « à compléter ».

## 2. Calendrier (dans le profil privé chiffré)

Exemple **fictif** du champ `courses` du profil :

```json
"courses": [
  { "nom": "Trail des Crêtes", "ancien_nom": "Trail des Crêtes 50", "statut": "faite", "distance_km": 48, "dplus": 2600, "resultat": "6:45" },
  { "nom": "Trail du Lac", "date": "2027-05-16", "statut": "a-venir", "objectif": "2:45", "fiche": "trail-du-lac-2027" },
  { "nom": "Ultra du Lac", "supprimer": true }
]
```

Champs : `nom`, `ancien_nom`, `court`, `date` (AAAA-MM-JJ), `date_texte` (date approximative affichée), `distance_km`, `dplus`, `dmoins`, `statut` (`faite` / `a-venir`), `resultat` et `objectif` (h:mm), `principale`, `fiche`, `notes`, `supprimer`.

Les courses sont retrouvées par leur nom (ou `ancien_nom`) ; ce qui n'est pas indiqué n'est pas modifié.

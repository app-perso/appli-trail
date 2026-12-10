# Courses : fiches parcours et mise à jour

Deux types de fichiers, à ne pas confondre :

| Fichier | Contenu | Où ? |
|---|---|---|
| Fiche parcours (`src/data/courses/<id>.json`) | Infos **publiques** de la course : distance, D+, profil, ravitos, barrières, matériel obligatoire, documents officiels | Dans le dépôt (public) |
| Mise à jour perso (`mes-courses.json`) | **Tes** données : résultats, objectifs, course principale, courses à supprimer | Jamais dans le dépôt : importée dans l'appli (Courses → « Mettre à jour mes courses ») |

## 1. Fiche parcours (publique)

```json
{
  "id": "trail-eze-2027",
  "nom": "Trail d'Èze",
  "alias": ["Trail d'Eze"],
  "date": "2027-02-07",
  "distance_km": 30,
  "dplus": 1500,
  "dmoins": 1500,
  "lieu": "Èze (06)",
  "depart": "Èze-village",
  "heure_depart": "08:00",
  "site": "https://…",
  "profil_image": "profil.png",
  "ravitos": [
    { "nom": "Col d'Èze", "km": 9.5, "type": "solide + liquide", "barriere": "10:30" }
  ],
  "materiel_obligatoire": ["Réserve d'eau 1 L", "Couverture de survie"],
  "materiel_conseille": ["Bâtons"],
  "documents": [{ "titre": "Règlement", "fichier": "reglement.pdf" }],
  "notes": "…",
  "maj": "2026-12-10"
}
```

- Images et PDF : `public/courses/<id>/` (ex. `public/courses/trail-eze-2027/profil.png`).
- La fiche est reliée à la course par son nom (ou un `alias`), ou par le champ `fiche` de la course.
- Seuls les champs connus sont affichés ; le reste est marqué « à compléter ».

## 2. Mise à jour perso (privée)

```json
{
  "format": "appli-trail-courses",
  "courses": [
    { "nom": "TDSL", "ancien_nom": "Trail du Soleil Levens", "statut": "faite", "distance_km": 59.4, "dplus": 3800, "resultat": "9:22" },
    { "nom": "Trail d'Èze", "date": "2027-02-07", "statut": "a-venir", "objectif": "3:00", "fiche": "trail-eze-2027" },
    { "nom": "Maxi-Race · demi-tour du lac", "supprimer": true }
  ]
}
```

Champs : `nom`, `ancien_nom`, `court`, `date` (AAAA-MM-JJ), `date_texte` (date approximative affichée), `distance_km`, `dplus`, `dmoins`, `statut` (`faite` / `a-venir`), `resultat` et `objectif` (h:mm), `principale`, `fiche`, `notes`, `supprimer`.

L'appli montre un aperçu (ajoutée / modifiée / supprimée) avant d'appliquer. Ces fichiers (`mes-courses*.json`) sont ignorés par git.

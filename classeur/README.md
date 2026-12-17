# Classeur

Inventaire et suivi de valeur d’une collection Pokémon : cartes à l’unité et produits scellés.
Application web installable (PWA), gratuite, sans compte : la collection reste sur l’appareil.

Adresse une fois la branche fusionnée dans `main` : <https://maeljoly68-art.github.io/classeur/>

## Ce que fait l’application

- **Ajouter une carte** par son nom (« Dracaufeu »), par son numéro (« 136/189 ») ou en parcourant une extension.
  Fiche, image et cote viennent de TCGdex, en 13 langues (français par défaut).
  Quand une carte n’a pas d’image dans la langue choisie, l’image anglaise est utilisée si elle existe.
  Les extensions de Pokémon TCG Pocket (jeu numérique) sont écartées.
- **Décrire chaque exemplaire** : variante (normale, reverse, holo…), état (MT à PO), langue, quantité,
  carte gradée (PSA, CGC, BGS, PCA…, note, numéro de certificat), prix et date d’achat, emplacement, notes.
- **Suivre la valeur** : cote Cardmarket en euros (tendance par défaut, ou moyenne sur 30 jours, sur 7 jours, prix de vente moyen, prix le plus bas),
  actualisée une fois par jour à l’ouverture ; valeur manuelle possible (utile pour les cartes gradées).
  L’accueil montre la valeur totale, le coût, la plus ou moins-value et une courbe d’évolution.
- **Classeur d’extension** : chaque extension s’affiche comme un classeur à pochettes, les cartes possédées
  en image, les manquantes en creux. Filtres « Manquantes » et « Possédées », vue liste,
  copie de la liste des manquantes pour l’envoyer à un vendeur.
- **Scellé** : displays, ETB, coffrets, blisters, tins… avec photo, quantité, prix payé, valeur estimée
  (à saisir : TCGdex ne cote pas le scellé) et statut (en stock, ouvert, vendu, recherché).
- **Recherchées et vendues** : liste d’envies avec prix visé, ventes avec prix et date.
- **Sauvegarde** : export JSON (à réimporter sur un autre appareil) et export CSV pour un tableur.
- **Hors ligne** : l’application et les images déjà vues restent disponibles sans réseau.
- Thème clair et sombre, utilisable au clavier et au lecteur d’écran.

## Données et confidentialité

- La collection est enregistrée dans le navigateur (IndexedDB). Rien n’est envoyé à un serveur :
  ni compte, ni cookie, ni mesure d’audience.
- Effacer les données du site dans le navigateur efface la collection : **exporter une sauvegarde JSON
  de temps en temps** (Réglages → Exporter).
- Les recherches de cartes et les images passent par `api.tcgdex.net` et `assets.tcgdex.net`.

## Sources

- [TCGdex](https://tcgdex.dev) : fiches, images et cotes (Cardmarket en EUR, TCGplayer en USD).
  Les cotes sont indicatives et ne tiennent pas compte de l’état de la carte.
- Police [Mona Sans](https://github.com/github/mona-sans) (licence SIL OFL 1.1, `fonts/LICENSE-MonaSans.txt`).
- Icônes [Lucide](https://lucide.dev) (licence ISC, `icons/LICENSE-Lucide.txt`).

Pokémon et les noms associés sont des marques de Nintendo, Creatures Inc. et GAME FREAK inc.
Cette application n’est ni affiliée ni approuvée par eux.

## Technique

HTML, CSS et JavaScript (modules ES) sans dépendance ni étape de compilation.

```
classeur/
├── index.html            coquille, sprite d’icônes, politique de sécurité (CSP)
├── manifest.webmanifest  installation (PWA)
├── sw.js                 service worker : coquille en cache, images en cache, API en direct
├── css/app.css           tous les styles (couches @layer, jetons OKLCH, clair et sombre)
├── js/
│   ├── app.js            routeur (#/…), délégation d’événements, démarrage
│   ├── api.js            client TCGdex avec cache IndexedDB
│   ├── db.js             IndexedDB (collection, réglages, cache)
│   ├── store.js          état, modèle des objets, valeur, cotes
│   ├── editor.js         fiches d’ajout et de modification (carte, scellé)
│   ├── chart.js          courbe de valeur en SVG
│   ├── io.js             export et import (JSON, CSV)
│   ├── ui.js, util.js    composants et outils
│   └── views/            accueil, cartes, scellé, extensions, classeur, ajout, réglages
├── fonts/, icons/
└── DESIGN.md             direction artistique
```

### Lancer en local

```sh
python3 -m http.server 8000      # depuis la racine du dépôt
# puis ouvrir http://localhost:8000/classeur/
```

Un serveur HTTP est nécessaire (les modules ES ne se chargent pas en `file://`).

### Publier une nouvelle version

À chaque modification d’un fichier de l’application, augmenter `VERSION` dans `sw.js`
(et `APP_VERSION` dans `js/views/settings.js`) : les appareils qui l’ont installée récupèrent
alors la nouvelle version au chargement suivant.

### Format de sauvegarde

```json
{ "app": "classeur", "format": 1, "exportedAt": "…", "items": [ … ], "history": [ { "d": "2026-12-17", "v": 614.35, "c": 520 } ], "settings": { … } }
```

L’import fusionne par identifiant : réimporter la même sauvegarde ne crée pas de doublons.

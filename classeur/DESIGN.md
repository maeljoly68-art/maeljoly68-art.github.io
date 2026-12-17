# DESIGN.md — Classeur

Application d'inventaire et de suivi de collection : cartes Pokémon à l'unité et produits scellés.

## Lecture du brief

- **Pages** : Accueil (tableau de bord) · Cartes · Scellé · Extensions (suivi en classeur) · Ajouter · Réglages.
- **Mode** : Opérer. On vient accomplir une tâche : ajouter, retrouver, coter, compléter une extension.
- **Public, scène** : un collectionneur francophone, sur téléphone le plus souvent. Le soir au bureau, sous une lampe, en triant ses cartes ; ou debout en boutique et en convention, pour savoir en dix secondes s'il possède déjà une carte et combien elle vaut. Lumière très variable : le thème suit le système, clair et sombre sont composés tous les deux.
- **Mécanisme** : un seul endroit pour les cartes et le scellé, coté avec Cardmarket, et une extension qui se remplit comme un vrai classeur à pochettes. Les données restent sur l'appareil et marchent hors ligne.
- **Preuves** : les vraies images des cartes (TCGdex) et des cotes datées. Aucune donnée inventée : sans cote, l'application le dit.
- **Ornière** : rouge et blanc de la Poké Ball, jaune du logo, reflets holo partout ; ou bien le tableau de bord SaaS générique en cartes arrondies identiques.
- **Curseurs** : variance 3 · mouvement 3 · densité 7 · dépendance aux visuels 8 · fidélité à une marque : sans objet (pas de marque existante, et surtout pas celle de Pokémon).

## Univers : sept sources

| Source | Pourquoi elle porte le message | À quoi elle ressemble |
|---|---|---|
| Page de classeur 9 pochettes | c'est ainsi qu'une collection se range et se regarde | grille 3 × 3, fond noir mat, plastique qui accroche la lumière |
| Étiquette de dalle de gradation | la valeur d'une carte s'affiche sur une étiquette | bandeau clair, nom condensé en capitales, note en gros à droite, numéro de certification |
| Ligne du bas d'une carte | l'identité exacte d'une carte : extension, numéro, rareté | « 136/189 », symbole, minuscules condensées, chiffres alignés |
| Booster scellé | le scellé est un objet qu'on garde fermé | aluminium, bords sertis en dents de scie, film |
| Grille de cotes Cardmarket (outil, une seule source) | l'état se lit d'un coup d'œil grâce à un code couleur connu | pastilles MT, NM, EX, GD, LP, PL, PO |
| Checklist papier des anciennes extensions | compléter une extension, c'est cocher des numéros | liste numérotée, cases vides |
| Étiquette de prix de boutique | le prix d'achat colle à l'objet | petit autocollant blanc, chiffres serrés |

## Trois directions

1. **Classeur** (artisan et matière) : toute l'application en pages de classeur noires. Fort, mais lourd pour un outil qu'on ouvre en pleine lumière en boutique.
2. **Étiquette** (information et rigueur) : chaque objet porte son étiquette de dalle ; grille stricte, chiffres condensés et tabulaires, une seule couleur fonctionnelle. **Retenue.**
3. **Holo** (immersif) : reflets holographiques qui suivent le doigt. Ornière du sujet, coûteux sur un téléphone moyen, hors sujet en mode Opérer. Écartée.

La direction 1 n'est pas jetée : elle devient l'unique moment signature, à l'endroit où elle a un sens (le suivi d'extension).

## Direction

- **Thèse** : une collection se tient comme un classeur et se cote comme une dalle. Chaque objet porte son étiquette ; chaque extension se remplit pochette par pochette.
- **Univers** : neutres ardoise légèrement bleutés (le plastique des pochettes, la page noire du classeur), blanc d'étiquette, jaune de bordure de carte en accent rare ; pastilles d'état à la Cardmarket ; filets de 1 px.
- **Récit** : je vois ce que vaut ma collection et ce qui a bougé → je retrouve ou j'ajoute une carte en deux gestes → je vois ce qui me manque pour finir une extension.
- **Premier écran (Accueil)** : l'étiquette de la collection en haut (valeur, coût, plus-value), la courbe de valeur dessous, puis les objets les plus chers en vraies images. Barre d'onglets en bas sur mobile, colonne à gauche sur grand écran.
- **Typographie** : Mona Sans variable (OFL) seule. Chasse 75 à 82 % et graisse 700 à 800 pour les étiquettes, titres et numéros ; chasse 100 % pour le texte ; chiffres tabulaires partout où il y a un prix ou un numéro.
- **Moment signature** : le suivi d'extension en **double page de classeur**. Deux pages de 3 × 3 pochettes côte à côte sur grand écran (une seule sur téléphone, qui se feuillette). Une pochette vide montre le numéro de la carte qui manque ; toucher une pochette vide ajoute la carte. Quand une carte est ajoutée, elle glisse dans sa pochette, une seule fois. Rien d'autre ne bouge dans l'application.

## Mode et curseurs

Opérer — variance 3 · mouvement 3 · densité 7 · visuels 8.

## Couleur — stratégie « Retenue »

Neutres teintés (teinte 260) + un accent rare (jaune de bordure de carte, teinte 92). Contrastes vérifiés (WCAG 2, AA) pour chaque paire, en clair et en sombre (`tools/contraste.py` dans le dossier de travail ; valeurs reprises dans `css/app.css`).

| Rôle | Clair | Sombre |
|---|---|---|
| fond | oklch(96.5% .006 260) | oklch(17% .012 260) |
| surface (étiquette) | oklch(99.5% .002 260) | oklch(21.5% .014 260) |
| surface 2 | oklch(94% .008 260) | oklch(26% .016 260) |
| texte | oklch(23% .02 260) | oklch(95% .008 260) |
| texte secondaire | oklch(47% .02 260) | oklch(75% .015 260) |
| bordure / bordure de champ | oklch(89% .008 260) / oklch(58% .015 260) | oklch(32% .014 260) / oklch(60% .015 260) |
| action (fond du bouton principal) | oklch(86% .16 92), texte oklch(24% .04 80) | idem |
| texte d'accent | oklch(50% .11 80) | oklch(86% .16 92) |
| gain / perte | oklch(50% .13 150) / oklch(52% .19 25) | oklch(78% .15 150) / oklch(74% .15 25) |
| focus | texte (contour 3 px) | accent |

Les gains et pertes portent toujours un signe (+ / −), jamais la couleur seule. Pastilles d'état : texte encre sur fond coloré, de 5,6:1 (PO) à 11,4:1 (GD).

## Typographie

Mona Sans variable, un seul fichier latin (98 Ko, graisse 200–900, chasse 75–125 %). Échelle 1,2 (Opérer). Texte 16 px minimum, champs à 16 px sur mobile. Étiquettes : capitales condensées, approche +0,04 em.

## Espace, forme, profondeur

Base 4 px. Rayons : 4 px (étiquettes, pastilles), 8 px (boutons, champs), 14 px (feuilles et fenêtres). Les images de cartes gardent leurs coins arrondis d'origine. Une ombre douce pour les feuilles ; ailleurs, des filets.

## Mouvement

Ease-out (.23, 1, .32, 1) ; tiroir (.32, .72, 0, 1). 140 / 200 / 320 ms. Feuilles et fenêtres : 240 ms. Le seul moment : la carte qui glisse dans sa pochette (320 ms). Sous « réduire les animations », seuls les fondus d'état restent.

## Icônes

Lucide (ISC), trait 2, 20 px, en sprite SVG. Jamais d'emoji.

## Interdits pour ce projet

Rouge et blanc de Poké Ball, logo ou police de la marque Pokémon, reflets holo décoratifs, texte en dégradé, cartes à icônes en rangées, sur-titres en capitales au-dessus des titres, faux chiffres de démonstration présentés comme réels.

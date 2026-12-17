# DESIGN.md — Classeur

Application d'inventaire et de suivi de collection : cartes Pokémon à l'unité et produits scellés.

Version 1.1 : refonte « professionnelle et minimaliste ». Les fonctions, les textes et les données ne changent pas ; l'apparence passe de la direction « Étiquette » (jaune de bordure de carte, capitales condensées, pastilles colorées) à la direction « Registre » décrite ici.

## Lecture du brief

- **Pages** : Accueil (tableau de bord), Cartes, Scellé, Extensions (suivi en classeur), Ajouter, Réglages.
- **Mode** : Opérer. On vient accomplir une tâche : ajouter, retrouver, coter, compléter une extension.
- **Public, scène** : un collectionneur francophone, sur téléphone le plus souvent. Le soir au bureau, en triant ses cartes ; ou debout en boutique et en convention, pour savoir en dix secondes s'il possède déjà une carte et combien elle vaut. Lumière très variable : le thème suit le système, clair et sombre sont composés tous les deux.
- **Demande** : « une application professionnelle et minimaliste ».
- **Mécanisme** : un seul endroit pour les cartes et le scellé, coté avec Cardmarket, et une extension qui se remplit comme un vrai classeur à pochettes. Les données restent sur l'appareil et marchent hors ligne.
- **Preuves** : les vraies images des cartes (TCGdex) et des cotes datées. Aucune donnée inventée : sans cote, l'application le dit.
- **Ornière** : rouge et blanc de la Poké Ball, jaune du logo, reflets holo ; ou le tableau de bord SaaS en cartes arrondies identiques, ombres grises et dégradés.
- **Curseurs** : variance 2 · mouvement 2 · densité 7 · dépendance aux visuels 8 · fidélité : sans objet (pas de marque existante, et surtout pas celle de Pokémon).

## Sources

| Source | Pourquoi elle porte le message | À quoi elle ressemble |
|---|---|---|
| Registre d'inventaire, livre de comptes | une collection se tient comme un stock : quantité, prix payé, valeur | papier blanc, encre noire, filets fins, colonnes de chiffres à droite |
| Page de classeur 9 pochettes | c'est ainsi qu'une collection se range et se regarde | grille 3 × 3, pochettes vides qui laissent voir la page |
| Ligne du bas d'une carte | l'identité exacte d'une carte : extension, numéro, rareté | « 136/189 », petites minuscules, aucune couleur |
| Relevé bancaire | la valeur et l'écart se lisent d'un coup d'œil | un grand montant, un écart signé en vert ou en rouge, rien d'autre de coloré |
| Checklist papier des anciennes extensions | compléter une extension, c'est cocher des numéros | liste numérotée, cases vides |

## Direction « Registre » (école Information et rigueur)

- **Thèse** : la couleur appartient aux cartes. L'interface est un registre d'inventaire, encre sur papier : elle s'efface pour que les illustrations des cartes soient les seules taches de couleur de l'écran.
- **Univers** : neutres quasi purs, l'encre pour l'action principale, filets de 1 px plutôt que des ombres, beaucoup d'air entre les groupes. Le vert et le rouge ne servent qu'aux écarts de valeur, toujours signés (+ / −).
- **Récit** : je vois ce que vaut ma collection et ce qui a bougé → je retrouve ou j'ajoute une carte en deux gestes → je vois ce qui me manque pour finir une extension.
- **Premier écran (Accueil)** : la valeur de la collection en grand, la plus-value signée dessous, la courbe de valeur à côté, puis les six cartes les plus chères en vraies images. Barre d'onglets en bas sur mobile, colonne à gauche sur grand écran.
- **Moment signature** : le suivi d'extension en double page de classeur. Pages gris très clair, pochettes manquantes en tirets avec le numéro de la carte, une pliure centrale d'un filet sur grand écran. Quand une carte est ajoutée, elle glisse dans sa pochette, une seule fois.

Directions écartées : « Étiquette » (version 1.0 : jaune de bordure de carte et capitales condensées, trop décorée pour la demande) ; « Classeur noir » (toute l'application en pages sombres, lourd en pleine lumière en boutique).

## Couleur — stratégie « Retenue », sans accent

Teinte des neutres : 260, chroma 0,002 à 0,008 (presque gris). Contrastes WCAG 2 vérifiés pour les 36 paires, en clair et en sombre (`palette2.py` dans le dossier de travail ; valeurs dans `css/app.css`).

| Rôle | Clair | Sombre |
|---|---|---|
| fond | oklch(98.6% .002) · #fafafc | oklch(16.5% .004) · #0d0e10 |
| surface | oklch(100% 0) | oklch(19.5% .005) · #141517 |
| texte | oklch(21% .006) · #17181b | oklch(96% .003) · #f0f2f4 |
| texte secondaire | oklch(48% .008) · #5b5e62 | oklch(72% .006) · #a2a5a8 |
| filet / bordure de contrôle / bordure de champ | 91,5 % / 86 % / 62 % | 28,5 % / 35 % / 58 % |
| action principale | fond texte, libellé surface | idem |
| gain / perte | oklch(50% .13 150) / oklch(52% .19 25) | oklch(76% .14 150) / oklch(72% .15 25) |
| focus | contour 2 px couleur du texte | idem |
| répartition cartes / scellé | encre / gris 62 % | encre / gris 60 % |

Contrastes clés : texte ≥ 15:1 ; secondaire ≥ 5,7:1 ; bordures de champ ≥ 3,5:1 ; gain et perte ≥ 5,4:1 ; deux séries du graphique entre elles ≥ 3,8:1. Les pourcentages de la barre de répartition sont dans la légende, jamais en texte sur la couleur.

## Typographie

Mona Sans variable seule (OFL), un fichier latin, chasse normale. Graisses 450 à 650 : 650 pour les titres, 600 pour les montants, 550 pour les libellés. Échelle serrée (13, 16, 17, 20 px, puis 24–30 et 38–52 px pour le titre et le montant principal). Approche négative seulement sur les grandes tailles (−0,015 à −0,035 em). Aucun libellé en capitales espacées.

Chiffres proportionnels partout : les chiffres à chasse fixe de Mona Sans ont un zéro barré et un 1 à empattement qui font « terminal ». Chasse fixe dans les tableaux seulement. Espace insécable U+00A0 dans les montants (la police n'a pas l'espace fine U+202F).

## Espace, forme, profondeur

Base 4 px. Rayons : 4 px (pastilles), 8 px (boutons, champs), 12 px (encadrés), 16 px (feuille sur grand écran). Pas d'ombre sur les encadrés : un filet. Une ombre légère seulement sous ce qui flotte : la feuille, la fenêtre de confirmation, l'infobulle du graphique, les notifications.

## Composants

- Bouton principal : encre pleine. Bouton secondaire : contour filet. Danger : texte rouge, contour filet.
- Pastilles (état, langue, variante) : contour filet, texte secondaire ; la carte gradée en pastille encre pleine.
- Contrôle segmenté : une seule ligne, défile si elle ne tient pas.
- Barre de navigation mobile : icônes trait 1,75, l'onglet actif marqué d'un trait de 2 px en haut.
- Notifications : encre pleine, deux au plus à l'écran.

## Mouvement

Ease-out (.23, 1, .32, 1) ; tiroir (.32, .72, 0, 1). 120 / 180 ms pour les états, 260 ms pour la feuille. Le seul moment : la carte qui glisse dans sa pochette (420 ms). Sous « réduire les animations », seuls les fondus d'état restent.

## Icônes

Lucide (ISC), trait 1,75, 18 px, en sprite SVG. Jamais d'emoji. Icône d'application : la page de classeur en grille 3 × 3, encre et papier, la pochette du centre pleine.

## Interdits pour ce projet

Toute couleur d'interface en dehors des écarts de valeur ; jaune, rouge et blanc de la marque Pokémon ; logo ou police de la marque ; reflets holo ; dégradés ; capitales espacées ; ombres grises sur des encadrés ; cartes à icônes en rangées ; texte blanc sur une couleur de série ; faux chiffres présentés comme réels.

# Clairbois

Un jeu idle forestier en low poly. Coupez du bois, sciez-le, vendez les planches, ouvrez des ateliers et regardez votre clairière devenir un village. Il se joue dans le navigateur, sur téléphone et ordinateur, s'installe comme une application et fonctionne hors ligne.

![Le village sur ordinateur](docs/captures/bureau-1-village.webp)

| Début | Village | Équipe | Outils | Érablière | Nuit |
| --- | --- | --- | --- | --- | --- |
| ![](docs/captures/mobile-1-debut.webp) | ![](docs/captures/mobile-2-village.webp) | ![](docs/captures/mobile-3-equipe.webp) | ![](docs/captures/mobile-4-outils.webp) | ![](docs/captures/mobile-5-erabliere.webp) | ![](docs/captures/mobile-6-nuit.webp) |

La scierie change d'allure avec son niveau : scie à bras, scie battante (10), scierie à tapis (25), grande scierie (50), puis une deuxième scierie (100). Chaque niveau scie plus vite et agrandit les stocks. Six ateliers facultatifs valorisent les restes et les planches : paillis, palettes, granulés, nichoirs, sirop d'érable et jouets.

## Lancer en local
Il faut Node.js 22 ou plus récent.

```sh
npm install
npm run dev
```

Pour essayer la version de production, avec le mode hors ligne et l'installation :

```sh
npm run build
npm run preview
```

Le jeu s'ouvre alors sur `http://localhost:4173/ForestIdle/`, dans un sous-dossier comme sur GitHub Pages.

## Publier sur GitHub Pages
Le jeu est en ligne : https://gcyril4.github.io/ForestIdle/. Le workflow `.github/workflows/pages.yml` le publie à chaque envoi sur `main`. Pour publier votre propre copie :

1. Créez un dépôt vide sur GitHub, sans README. Avec un compte gratuit, il doit être public.
2. Dans **Settings > Pages > Source**, choisissez **GitHub Actions**.
3. Envoyez le projet :
   ```sh
   git remote add origin https://github.com/VOTRE-COMPTE/VOTRE-DEPOT.git
   git push -u origin main
   ```
4. Suivez l'onglet **Actions**. Le jeu sera à l'adresse `https://VOTRE-COMPTE.github.io/VOTRE-DEPOT/`.

Chaque envoi sur `main` relance les tests unitaires, le build et la publication. Les joueurs voient alors « Nouvelle version prête ».

Les chemins sont relatifs : le nom du dépôt n'a pas d'importance, et le dossier `dist/` marche aussi sur tout hébergeur de fichiers en HTTPS. Le HTTPS est obligatoire pour l'installation et le mode hors ligne.

## Installer le jeu
- **Android, Chrome et Edge** : bouton doré « Installer le jeu », en haut de l'écran ou dans les réglages.
- **iPhone et iPad** : dans Safari, Partager puis « Sur l'écran d'accueil ». Le jeu affiche ces instructions.

## Commandes
| Commande | Effet |
| --- | --- |
| `npm run dev` | Serveur de développement |
| `npm run build` | Vérifie les types et construit `dist/` |
| `npm run preview` | Sert `dist/` dans un sous-dossier |
| `npm test` | Tests unitaires de la logique et du rythme |
| `npm run test:e2e` | Tests dans de vrais navigateurs, sur `dist/` (la première fois : `npx playwright install chromium webkit firefox`) |
| `npm run sim` | Joue automatiquement et vérifie le rythme (`-- --detail` pour le journal) |
| `npm run captures` | Refait les captures à partir de parties simulées |
| `npm run icons` | Refait les icônes |

Au clavier : espace pour couper, S pour scier, V pour vendre, 1 à 4 pour les onglets, flèches pour se déplacer, M pour le son.

## Organisation
| Dossier | Contenu |
| --- | --- |
| `src/config/balance.ts` | **Tous** les nombres du jeu : coûts, gains, paliers, succès |
| `src/core/` | Logique pure, sans affichage : économie, partie, sauvegarde |
| `src/render/` | Scène Three.js : terrain, arbres, village, ouvriers, véhicules |
| `src/ui/`, `src/audio/`, `src/pwa/` | Interface, sons, installation et mises à jour |
| `sim/` | Joueur automatique |
| `tests/` | Tests unitaires et navigateur |

Voir aussi [la conception](docs/CONCEPTION.md), [les décisions](DECISIONS.md) et [les crédits](CREDITS.md).

## Rythme mesuré
Joueur simulé, profil normal, 8 parties :

| Étape | Cible | Mesure |
| --- | --- | --- |
| Premier achat | moins de 30 s | 4 à 8 s |
| Premier ouvrier | moins de 3 min | 32 à 40 s |
| Premier prestige | 45 à 60 min | 47 à 55 min |

Un joueur très actif l'atteint vers 34 min, un joueur tranquille vers 1 h 22.

## Pas fait ou pas testé
- **Aucun vrai téléphone.** Tout a été vérifié dans des navigateurs de bureau qui simulent un téléphone. L'installation réelle, les vibrations, les encoches et le bouton Retour d'Android restent à essayer.
- **Safari** : vérifié seulement avec WebKit sous Windows, par un test court. L'ajout à l'écran d'accueil et le mode hors ligne n'ont pas été essayés sur un appareil Apple.
- **60 images/s sur un téléphone de milieu de gamme** : mesuré sur un ordinateur avec le processeur ralenti 6 fois. Cela ne dit rien de la puce graphique du téléphone.
- **Sons** : les niveaux ont été mesurés, mais personne ne les a écoutés.
- **Rythme** : vérifié par un joueur simulé, pas par de vrais joueurs.
- **Firefox** affiche un avertissement technique sur les ombres de Three.js, sans effet visible.
- **iPhone** : l'application installée a sa propre sauvegarde, séparée de Safari. Il faut exporter puis importer sa partie.
- **Pas de synchronisation entre appareils**, puisqu'il n'y a pas de serveur. L'export et l'import la remplacent.

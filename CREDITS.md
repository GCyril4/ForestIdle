# Crédits

## Images, modèles et sons
Aucun fichier d'une autre personne n'est utilisé.

- **Modèles 3D** : arbres, bâtiments, personnages, véhicules et décor sont construits en code (`src/render/models/`).
- **Vignettes de la boutique** : rendues par le jeu à partir de ces mêmes modèles (`src/render/thumbs.ts`).
- **Icônes de l'interface et de l'application** : dessinées en SVG pour ce projet (`src/ui/icons.ts`, `scripts/make-icons.mjs`).
- **Sons, ambiance et musique** : synthétisés en direct avec Web Audio (`src/audio/sound.ts`).
- **Polices** : celles du système. Aucune n'est embarquée.

Kenney et Quaternius (CC0) étaient autorisés, mais n'ont pas été nécessaires.

## Bibliothèques livrées avec le jeu
| Bibliothèque | Version | Licence |
| --- | --- | --- |
| [Three.js](https://threejs.org) | 0.188 | MIT |
| [Workbox](https://developer.chrome.com/docs/workbox) | 7.4 | MIT |
| [vite-plugin-pwa](https://vite-pwa-org.netlify.app) | 2.0 | MIT |

## Outils de développement
Vite, Vitest et tsx (MIT) ; TypeScript, Playwright et sharp (Apache 2.0).

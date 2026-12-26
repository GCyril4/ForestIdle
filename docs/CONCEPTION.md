# Clairbois : document de conception

## En une phrase
On transforme une clairière en petite exploitation forestière vivante : on coupe, on scie,
on vend, on améliore, puis on replante une nouvelle forêt plus généreuse.

## Boucle
1. **Couper** : toucher un arbre donne du bois à chaque coup, plus un bonus à la chute.
2. **Scier** : le bois devient des planches (bouton, puis scieries).
3. **Vendre** : les planches deviennent des pièces (bouton, puis camions).
4. **Améliorer** : haches, équipe, améliorations, zones, pépinière.
5. **Replanter** : prestige « Nouvelle forêt », contre des graines d'or permanentes.

La chaîne bois > planches > pièces a trois débits. Le plus lent limite le revenu :
c'est la décision principale du joueur, et l'interface désigne le maillon à renforcer.

## Contenu
| Élément | Détail |
|---|---|
| Haches | 7 niveaux |
| Équipe | apprenti, bûcheron, tracteur, abatteuse (bois) ; scierie (planches) ; camion (vente) |
| Paliers | production x2 à 10, 25, 50, 75, 100... unités |
| Améliorations | plus de 30, chacune ajoute un objet visible dans le décor |
| Zones | clairière de départ + 4 à débloquer, chacune avec son essence |
| Essences | bouleau, sapin, chêne, érable, séquoia |
| Pépinière | niveaux illimités : repousse plus rapide et forêt plus productive |
| Bonus à toucher | écureuil doré (pièces), champignon doré (frénésie), montgolfière (production) |
| Prestige | graines d'or (+x % chacune) et « héritage » (atouts permanents) |
| Objectifs | une suite guidée avec récompenses, puis des succès permanents |

## Rythme visé (vérifié par `npm run sim`)
Premier achat < 30 s, premier ouvrier < 3 min, premier prestige entre 45 et 60 min.

## Écran
- **Mobile 360x800** : ressources en haut, scène au centre, gros boutons Scier et Vendre
  puis onglets en bas. Les panneaux montent du bas et laissent la scène visible.
- **Desktop** : scène large à gauche, panneau permanent à droite.

## Monde
Un bloc de terrain carré posé comme un diorama, vu en isométrique. Le camp est au centre,
les 4 zones autour, la forêt sauvage remplit le reste. Une zone verrouillée est couverte de
forêt dense qui s'écarte au déblocage.

## Architecture
```
src/config   équilibrage (un seul fichier) et textes
src/core     règles du jeu, sans DOM ni Three.js, testées
src/render   scène Three.js : lit l'état, ne le modifie jamais
src/ui       interface HTML/CSS
src/audio    sons synthétisés
src/pwa      installation et mises à jour
sim          joueur automatique pour vérifier le rythme
tests        unitaires (Vitest) et navigateur (Playwright)
```

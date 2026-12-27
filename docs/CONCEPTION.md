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

Entre deux étapes, un stock limité : le parc à bois et le dépôt de planches. Plein, il bloque
l'étape d'avant. On l'agrandit pour avoir plus de place et accélérer la machine qu'il alimente.

## Contenu
| Élément | Détail |
|---|---|
| Haches | 7 niveaux |
| Équipe | apprenti, bûcheron, tracteur, abatteuse (bois) ; scierie (planches) ; camion (vente) |
| Stocks | parc à bois et dépôt de planches, niveaux illimités |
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
- **Mobile 360x800** : pièces en haut, scène au centre, jauges de stock sur les gros boutons
  Scier et Vendre, puis onglets en bas. Les panneaux montent du bas et laissent la scène visible.
- **Desktop** : scène large à gauche, panneau permanent à droite.

## Monde
Un bloc de terrain carré posé comme un diorama, vu en isométrique. Le camp est au centre,
les 4 zones autour, la forêt sauvage remplit le reste. Une zone verrouillée est couverte de
forêt dense qui s'écarte au déblocage.

Devant la scierie, une chaîne animée relie les deux stocks : tas de bois, tapis, machine à lame,
tapis, tas de planches. Elle avance, ralentit ou se bloque comme la partie.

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

# Clairbois : document de conception

## En une phrase
On transforme une clairière en petite exploitation forestière vivante : on coupe, on scie,
on vend, on améliore, puis on replante une nouvelle forêt plus généreuse.

## Boucle
1. **Couper** : toucher un arbre donne du bois à chaque coup, plus un bonus à la chute.
2. **Scier** : toucher la scie change le bois en planches, puis un opérateur s'en charge.
3. **Livrer** : toucher le camion vend les planches, puis un opérateur logistique s'en charge.
4. **Améliorer** : haches, équipe, améliorations, zones, pépinière.
5. **Replanter** : prestige « Nouvelle forêt », contre des graines d'or permanentes.

Chaque étape suit le même apprentissage : je le fais, je confie le poste, je l'améliore.

La chaîne bois > planches > pièces a trois débits. Le plus lent limite le revenu :
c'est la décision principale du joueur, et l'interface désigne le maillon à renforcer.

Entre deux étapes, un stock limité : le parc à bois et le dépôt de planches. Plein, il bloque
l'étape d'avant. Chaque niveau de la scierie l'agrandit.

À côté de la chaîne, des ateliers facultatifs valorisent ce qui était perdu (écorce, sciure) ou
transforment une part des planches (palettes, nichoirs, jouets). Ils ajoutent des pièces sans rien
retirer à la chaîne.

## Continents
| Continent | Accès | Règle propre |
|---|---|---|
| Terres tempérées | gratuit | bois > planches > pièces |
| Terres enneigées | 2 T de pièces d'or | le bois gelé passe par un séchoir avant la vente |
| Terres tropicales | à venir | des bois rares, sur des radeaux |
| Terres de bambou | à venir | repousse très rapide |

Chacun a sa caisse, ses zones, ses essences, ses objectifs et son décor. Les graines d'or, les atouts et
les succès sont communs. Un continent quitté produit au ralenti.

Dans le code, l'état porte directement le continent où l'on joue ; les autres attendent dans `lands`.
Voyager les échange, puis reconstruit la scène avec le décor de `src/render/biome.ts`.

## Contenu
| Élément | Détail |
|---|---|
| Haches | 7 niveaux |
| Équipe | apprenti, bûcheron, tracteur, abatteuse (bois) ; scierie (planches) ; camion (vente) |
| Opérateurs | un pour la scierie, un pour le quai : le poste tourne alors tout seul |
| Scierie | scie à bras (1), scie battante (10), tapis (25), grande scierie (50), deuxième scierie (100) |
| Stocks | parc à bois et dépôt de planches, agrandis par les niveaux de la scierie |
| Ateliers | broyeur d'écorce, palettes, granulés, nichoirs, cabane à sucre, jouets : 10 niveaux chacun |
| Paliers | production x2 à 10, 25, 50, 75, 100... unités |
| Améliorations | plus de 30, chacune ajoute un objet visible dans le décor |
| Zones | clairière de départ + 4 à débloquer, chacune avec son essence |
| Essences | bouleau, sapin, chêne, érable, séquoia |
| Pépinière | niveaux illimités : repousse plus rapide et forêt plus productive |
| Bonus à toucher | écureuil doré (pièces), champignon doré (frénésie), montgolfière (production) |
| Prestige | graines d'or (+x % chacune) et « héritage » (atouts permanents) |
| Commandes | trois clients à la fois, une prime en pièces, en équipe ×2 ou en graines |
| Contremaîtres | un par étape : production ×2 pendant 1 min, puis 4 min de repos |
| Conseil | l'achat le plus rentable du moment, attente comprise |
| Objectifs | une suite guidée avec récompenses, puis des succès permanents |

## Rythme visé (vérifié par `npm run sim`)
Premier achat < 30 s, premier ouvrier < 3 min, chaîne automatique < 5 min, premier prestige entre 45 et 60 min,
deuxième continent entre 1 h 15 et 3 h.

## Écran
- **Mobile 360x800** : pièces en haut, scène au centre, onglets en bas. Les panneaux montent du bas et
  laissent la scène visible.
- **Postes** : un bouton rond sur la scie et sur le camion, avec un anneau d'avancement. Une fois
  l'opérateur en place, une plaque discrète le remplace (niveau, flèche si une amélioration est abordable).
- **Coups de pouce** : trois boutons ronds au bord gauche, pour la carte, le conseil et les contremaîtres.
- **Carte du monde** : plein écran, une île par continent, et la fiche de celle qu'on touche.
- **Stocks** : une bulle avec sa jauge sur chaque tas.
- **Fiche d'un bâtiment** : débit, unités et bouton d'achat, en touchant un poste, un stock ou un atelier.
- **Desktop** : scène large à gauche, panneau permanent à droite.

## Monde
Un bloc de terrain carré posé comme un diorama, vu en isométrique. Le camp est au centre,
les 4 zones autour, la forêt sauvage remplit le reste. Une zone verrouillée est couverte de
forêt dense qui s'écarte au déblocage.

Le camp suit un plan lisible d'un coup d'œil :
```
  forêt > sentier > parc à bois > scie > dépôt > quai > rue > pont couvert
                        ateliers le long de la cour, maisons le long de la rue
```

Devant la scierie, une chaîne animée relie les deux stocks : tas de bois, scie, tas de planches.
Elle avance, ralentit ou se bloque comme la partie, et change d'allure avec la scierie. Tous les
mouvements restent lents : le jeu doit reposer.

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

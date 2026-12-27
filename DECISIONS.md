# Décisions

Choix faits sans question posée, avec leur raison.

## Identité
- **Nom : Clairbois.** Court, français, facile à dire, et il décrit le lieu : une clairière dans les bois.
- **Monnaies : pièces, et graines d'or pour le prestige.** La graine résume la mécanique « nouvelle forêt ».

## Gameplay
- **Trois étapes visibles : bois, planches, pièces.** L'étape la plus lente limite le revenu. Le panneau Équipe la montre et dit quoi acheter.
- **Scier et vendre à la main d'abord**, puis la scierie et le camion le font seuls. L'automatisation se ressent.
- **Maintenir le doigt coupe en continu** (3 coups/s), un peu moins vite que des touches répétées. Cela évite la fatigue sans supprimer l'intérêt de taper.
- **Toucher une pousse l'arrose** et accélère sa repousse. La pépinière améliore la repousse de toute la forêt.
- **7 haches, 6 producteurs, 37 améliorations, 5 essences, 5 zones** (la clairière et 4 à débloquer), 26 objectifs, 42 succès, 7 atouts permanents.
- **Deux stocks limités, bois et planches.** Un stock plein bloque l'étape d'avant : plus de place pour les planches, donc la scierie s'arrête, puis le bois s'accumule à son tour. Rien n'est détruit.
- **La place grandit de deux façons** : toute seule avec la hache, les scieries et les camions, et en agrandissant le stock (+50 % de place, et +5 % de vitesse pour la machine qu'il alimente). Sans la première, chaque achat d'ouvrier aurait imposé un achat de stock.
- **Une ancienne partie garde ses stocks**, même au-dessus de la nouvelle limite. Ils se vident normalement.
- **Un producteur double tous les paliers** (10, 25, 50...). C'est lisible et cela donne un but proche.
- **Prestige à partir de 10 graines, +5 % par graine.** Les graines dépensées en atouts gardent leur bonus : dépenser n'est jamais une erreur.
- **Hors ligne : 50 % de rendement, 8 h au plus**, rendement améliorable. Sous 90 s d'absence, le temps est rejoué normalement, sans fenêtre de retour.
- **Bonus toujours près de la vue**, jamais hors écran : écureuil (pièces), champignon (coups ×4), montgolfière (équipe ×3).

## Rythme
- Réglé avec un simulateur à trois profils (`npm run sim`). Les cibles du cahier des charges sont vérifiées par un test sur 8 parties du profil normal.
- Le simulateur arrose désormais des pousses. Sans cela, il restait bloqué au 5e objectif et faisait paraître le jeu plus lent qu'il ne l'est. Le seuil du prestige a été relevé en conséquence.
- Les stocks accélèrent aussi les machines : le seuil du prestige est passé de 3,5 à 22 milliards de pièces pour garder un premier prestige entre 45 et 60 min.

## Scène
- **La chaîne de sciage montre la vraie partie** : la hauteur des tas suit les stocks, et le tapis suit le débit réel. Il ralentit, s'arrête quand le dépôt est plein et se vide quand le bois manque. Une bûche à l'écran représente beaucoup de bois : la montrer à l'unité serait illisible.
- **Avant la première scierie, un chevalet** occupe la place de la machine. L'achat le remplace.
- **Les jauges sont juste au-dessus de Scier et Vendre**, là où l'on agit. En paysage sur téléphone, elles entrent dans les boutons, faute de hauteur.

## Technique
- **Aucune police externe.** Les assets étaient limités au CC0, et les polices système sont nettes, rapides et accentuées.
- **Un seul matériau à couleurs par sommet**, sans texture. Tout ce qui se répète est instancié : environ 40 appels de dessin par image avec un village complet, le double quand les ombres sont recalculées.
- **Résolution adaptative** : si le jeu passe sous 48 images/s, il baisse la résolution puis la fréquence des ombres. Réglage manuel possible.
- **La boucle s'arrête en arrière-plan.** Au retour, le temps écoulé est calculé d'un coup.
- **Une seule page active.** Deux onglets s'écraseraient : le dernier ouvert prend la main, l'autre se met en pause.
- **Sauvegarde toutes les 10 s, après un achat et en quittant**, avec une copie de secours renouvelée toutes les 5 min. Une sauvegarde abîmée est mise de côté, pas supprimée.
- **Mise à jour proposée, jamais imposée.** La partie est enregistrée avant le rechargement.
- **Pas d'`id` dans le manifeste.** Il se résout à la racine du domaine : deux jeux du même compte GitHub Pages seraient confondus.
- **`#test` à la fin de l'adresse** expose la partie à la console (`window.clairbois`) pour les tests. Le jeu est local et sans classement : tricher ne gêne personne.
- **Commits directement sur `main`**, un par étape. Le dépôt a été créé pour ce projet.

# Décisions

Choix faits sans question posée, avec leur raison.

## Identité
- **Nom : Clairbois.** Court, français, facile à dire, et il décrit le lieu : une clairière dans les bois.
- **Monnaies : pièces, et graines d'or pour le prestige.** La graine résume la mécanique « nouvelle forêt ».

## Gameplay
- **Trois étapes visibles : bois, planches, pièces.** L'étape la plus lente limite le revenu. Le panneau Équipe la montre et dit quoi acheter.
- **Aucun bouton Scier ou Vendre.** Tout se passe sur les postes : on touche la scie pour la faire tourner, puis le camion pour le faire partir. Un anneau montre l'avancement.
- **Un opérateur par poste, embauché une seule fois** : 200 pièces pour la scie, 500 pour le quai. Son bouton apparaît sur le poste une fois qu'on l'a fait tourner soi-même, et celui du quai après celui de la scie : une seule idée à la fois. Ensuite, le joueur ne s'occupe plus que des améliorations.
- **La scie à bras et le premier camion sont là dès le début.** Un poste vide ne s'expliquerait pas. La scierie part donc du niveau 1, et chaque achat l'améliore.
- **Une ancienne partie garde son automatisation** : qui avait une scierie ou un camion reçoit l'opérateur correspondant.
- **Le premier objectif paie le premier apprenti.** On l'embauche avant même de scier, et la suite se fait à deux.
- **L'équipe est rangée par étape : Récolte, Transformation, Transport, puis Ateliers.** L'en-tête de chaque groupe donne le maximum cumulé, ce qui passe vraiment et la part utilisée. Il se replie : les quatre totaux tiennent alors sur un écran.
- **Deux groupes voisins partagent une unité** : la récolte et la scierie se comparent en bois, la scierie et les camions en planches. Le groupe qui freine est cerclé d'orange. La carte « Vos gains » additionne les planches vendues et les ateliers, sans compter deux fois. Toucher ses pièces y mène.
- **Chaque ligne dit ce qu'elle apporte** : son total, sa part de la récolte, et ce que donne une unité de plus.
- **Maintenir le doigt coupe en continu** (3 coups/s), un peu moins vite que des touches répétées. Cela évite la fatigue sans supprimer l'intérêt de taper.
- **Toucher une pousse l'arrose** et accélère sa repousse. La pépinière améliore la repousse de toute la forêt.
- **7 haches, 6 producteurs, 37 améliorations, 5 essences, 5 zones** (la clairière et 4 à débloquer), 6 ateliers, 31 objectifs, 46 succès, 7 atouts permanents.
- **Deux stocks limités, bois et planches.** Un stock plein bloque l'étape d'avant : plus de place pour les planches, donc la scierie s'arrête, puis le bois s'accumule à son tour. Rien n'est détruit.
- **La scierie se monte en niveaux, et ses niveaux agrandissent les deux stocks.** Un seul achat pour la vitesse et la place : les agrandissements de stock vendus à part ont disparu. Une ancienne partie est remboursée en pièces, au prix payé.
- **Cinq allures de scierie**, aux niveaux 1, 10, 25, 50 et 100. Ce sont des paliers qui doublent déjà la vitesse : le changement se voit au moment où il compte. La boutique montre les suivantes en silhouette.
- **Six ateliers facultatifs, en 10 niveaux.** Ils ajoutent des pièces et ne prennent jamais rien : ni bois, ni planche, ni place. On peut les ignorer sans se bloquer, ou les choisir dans l'ordre qui plaît.
  - *Restes du sciage* : broyeur d'écorce (paillis) et presse à granulés (sciure).
  - *Planches transformées* : palettes, nichoirs et jouets, vendus plus cher que la planche.
  - *Sirop d'érable* : la cabane à sucre rapporte même quand la chaîne est arrêtée.
- **Une ancienne partie garde ses stocks**, même au-dessus de la nouvelle limite. Ils se vident normalement.
- **Un producteur double tous les paliers** (10, 25, 50...). C'est lisible et cela donne un but proche.
- **Prestige à partir de 10 graines, +5 % par graine.** Les graines dépensées en atouts gardent leur bonus : dépenser n'est jamais une erreur.
- **Hors ligne : 50 % de rendement, 8 h au plus**, rendement améliorable. Sous 90 s d'absence, le temps est rejoué normalement, sans fenêtre de retour.
- **Bonus toujours près de la vue**, jamais hors écran : écureuil (pièces), champignon (coups ×4), montgolfière (équipe ×3).

## Rythme
- Réglé avec un simulateur à trois profils (`npm run sim`). Les cibles du cahier des charges sont vérifiées par un test sur 8 parties du profil normal.
- Le simulateur arrose désormais des pousses. Sans cela, il restait bloqué au 5e objectif et faisait paraître le jeu plus lent qu'il ne l'est. Le seuil du prestige a été relevé en conséquence.
- Les ateliers augmentent les revenus : le premier prestige demande 200 milliards de pièces, au lieu de 22, pour rester entre 45 et 60 min. Les graines déjà gagnées sont conservées.

- Avec les opérateurs, la chaîne démarre plus tôt. Le tracteur (250 K), la chênaie (10 M) et l'érablière (5 B) coûtent plus cher pour garder le premier prestige entre 45 et 60 min.

## Scène
- **Un vrai plan de village, aligné sur la vue** : une cour de travail dallée où le bois va tout droit du parc à la scie, puis au dépôt et au quai ; une rue pour les camions, bordée de maisons ; un sentier pour les ouvriers et les tracteurs entre la forêt et le parc. Avant, les bâtiments étaient posés en vrac.
- **Tout ce qui bouge suit un chemin visible.** Les ouvriers rapportent leur bûche par le sentier, les camions sortent par le pont couvert et reviennent à vide.
- **Les ateliers bordent la cour, chacun sur sa dalle**, reliés par un petit tapis à ce qu'ils transforment. Un terrain libre montre où ira le prochain, avec son prix.
- **On améliore depuis la scène.** La fiche d'un poste, d'un stock ou d'un atelier porte le bouton d'achat. Une flèche verte signale une amélioration abordable.
- **La chaîne de sciage montre la vraie partie** : la hauteur des tas suit les stocks, et le tapis suit le débit réel. Il ralentit, s'arrête quand le dépôt est plein et se vide quand le bois manque. Une bûche à l'écran représente beaucoup de bois : la montrer à l'unité serait illisible.
- **Une scène reposante** : rondins, lames, camions et ateliers ont une vitesse fixe et lente, qui n'augmente presque pas en fin de partie. L'accélération se voit dans le nombre de lames, de lignes et de bâtiments, pas dans l'agitation. Tous les réglages sont en tête de `src/render/line.ts` et `src/render/workshops.ts`.
- **Les stocks s'affichent dans une bulle posée sur chaque tas.** Au-delà de 1 000, la bulle montre la quantité et une jauge ; le maximum est dans la fiche.
- **Toucher un stock, la scierie ou un atelier ouvre sa fiche.** Elle se referme seule. Un poste sans opérateur se met au travail au lieu d'ouvrir sa fiche.
- **La caméra montre une nouvelle allure ou un nouvel atelier** pendant quelques secondes, puis revient. Un glissement du doigt l'interrompt.
- **En paysage sur téléphone, les messages du tutoriel vont au bas du panneau** : la scène est trop basse pour les porter.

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

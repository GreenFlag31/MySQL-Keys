# Suite

- Modifier les environnements (DEV, ACC, PROD) et y associer un code couleur. Sur chaque vue, mettre un banner au dessus avec l'environnement (container avec la couleur de celui ci). Ouvrir une modale lors de l'édition. Le nom de l'env est modifiable (ex: ACC), sa couleur (palette ?). Par défaut: vert, jaune, rouge pour dev, acc, prod. Pas des couleurs tapantes mais élégantes.
- Rajouter la possibilité de mettre un read only sur un environnement.

- Auto complete et coloration syntaxique dans le champ des REQ SQL au dessus des records d'une table (outil ?). Auto complete basique. Question : est ce qu'il y a besoin d'une lib ici ? Réponds avant modification.

# Prochainement

- Sur la vue des records, l'updated At doit montrer "right now" ou "5 mins ago" comme indication. A partir d'un certain temps raisonnable, on montre la date réelle. On peut donc avec un setInterval montrer ensuite "1 min ago",etc. Toujours sur la même vue, un tab va faire passer le focus sur le premier record, avec flèche haut et bas pour navigation dans les records. un TAB fait repasser dans l'input des query.
- Toujours sur la même vue, toujours afficher le total des records (car si je fais un "where id=1;" je perds cette info). Donc plus 50 / 200 mais un Total 200.

Règles immuables:

- Simple, élégant, lisible
- Developer experience first : raccourcis, navigation clavier (importante jusque la vue des résultats d'une table, ensuite moins important).

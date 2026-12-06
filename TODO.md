# Suite

Je peux être dans le cas de figure de multi tenants, donc avec de nombreuses database. Donc la vue d'une liste sélectionnable n'est pas terrible, et on prendra du temps de passer d'une base à l'autre. Que me conseilles tu ici ? Ou alors toujors une liste, mais input focus dessus, avec recherche pour ensuite n'appuyer que sur enter ? Et un tab qui fait passer le focus sur la recherche des tables ?

# Prochainement

Après avoir sélectionné une table, on passe à la vue sur celle ci. Comme dans l'extension que j'utilise actuellement (cweijan.vscode-mysql-client2), il faut lister les records, et un input au dessus de ceux-ci afin de faire des req SQL sur mesures.

- Raccourcis pour dev exp.
- Modifier les environnements (DEV, ACC, PROD) et y associer un code couleur. Sur chaque vue, mettre un banner au dessus avec l'environnement (container avec la couleur de celui ci).
- Rajouter la possibilité de mettre un read only sur un environnement.
- Auto complete dans le champ des REQ SQL au dessus des records d'une table (outil ?)
- Question : quelle est la version min. de mySQL pour que cette extension fonctionne (à partir de la 5, ou même avant?)

Règles immuables:

- Simple, élégant, minimaliste
- Developer experience first : raccourcis, navigation clavier (importante jusque la vue des résultats d'une table, ensuite moins important).

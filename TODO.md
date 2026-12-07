# Suite

- Auto complete et coloration syntaxique dans le champ des REQ SQL au dessus des records d'une table (outil ?). Auto complete basique. Question : est ce qu'il y a besoin d'une lib ici ? Réponds avant modification. -> partons donc sur CodeMirror 6 avec @codemirror/lang-sql.
- Connect in a new window : dans les 3 petits points, rajouter ceci. Question avant toute modification : est ce que cela va poser un probl. de "scope" ? Je vois que "session" a un scope qui est large. Ca ne va pas poser probl. car cela va ouvrir un nouveau panel, donc pas de conflit de "scope" ?

# Prochainement

Règles immuables:

- Simple, élégant, lisible
- Developer experience first : raccourcis, navigation clavier (importante jusque la vue des résultats d'une table, ensuite moins important).

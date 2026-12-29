# Sticky

Appli web installable (PWA) pour suivre des cultures : agenda, arrosages, engrais, graines, journal photo, récolte, curing, statistiques.

Toutes les données restent sur le téléphone (stockage du navigateur). Rien n'est envoyé ailleurs, sauf ce que l'utilisateur partage lui-même (copie de secours, image, résumé pour Jarvis).

## Résumé pour Jarvis (depuis la 0.99)

Réglages > Envoyer à Jarvis prépare un mail à soi-même, sujet `Sticky pour Jarvis AAAA-MM-JJ`. Le corps contient quelques lignes lisibles, puis un bloc entre les lignes `STICKY-JARVIS-1` et `FIN-STICKY`.

Pour le lire : prendre le texte entre les deux repères, enlever tous les blancs, décoder base64url, puis deflate-raw (`DecompressionStream('deflate-raw')`), puis JSON :

- `v` : 1 ; `envoi` : date et heure ISO ; `jour` : jour local de l'envoi ; `appli` : version
- `cultures[]` : `id`, `nom`, `debut`, `floraison`, `fin` (dates AAAA-MM-JJ, `floraison` et `fin` peuvent être `null`)
- `taches[]` : `id` (stable d'un envoi à l'autre), `d` (date), `c` (id de culture), `quoi`, `engrais[]` (facultatif, nom et dose), `fait`

Les tâches vont de 7 jours avant l'envoi à la fin de chaque culture (ouvertures de bocaux : 60 jours).

Lien pour valider : `https://dumontierquentin-png.github.io/sticky/#jour-AAAA-MM-JJ` ouvre les tâches du jour. Il ne coche rien tout seul et ne marche que sur l'appareil qui a les données.

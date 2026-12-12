# miss-2027
👑 Miss France 2027 – Tier list entre potes

Un petit site pour noter, à plusieurs, les 31 candidates de Miss France 2027. Chaque personne donne une note de 0 à 31 à chaque miss, et la moyenne du groupe est classée en tier list (S, A, B, C, D, E). Tout est synchronisé en direct pour tout le monde.

Site en ligne : https://miss-2027.onrender.com

Utilisation
Ouvre le site et tape ton prénom en haut, puis appuie sur Entrée.
Dans l’onglet Mes notes, règle le curseur de chaque miss (0 à 31). La note est enregistrée automatiquement. « Effacer ma note » la retire.
L’onglet Tier list montre le classement du groupe. Clique sur une miss pour voir la note de chaque votant.
L’onglet Participants montre qui a voté, combien de notes, et sa moyenne.

Pour retrouver et modifier tes notes, reprends exactement le même prénom (sans tenir compte des majuscules).

Les tiers (selon la moyenne du groupe)
Tier	Moyenne
S	26 et plus
A	21 à 25
B	16 à 20
C	11 à 15
D	6 à 10
E	0 à 5

Les misses que personne n’a encore notées restent dans une rangée « non notées ».

Structure du projet
.
├── server.js        # serveur Express + API
├── package.json
└── public/
    └── index.html   # toute l’interface (une seule page)
API
Méthode	Route	Rôle
GET	/api/votes	Renvoie les notes de tous les votants
PUT	/api/votes	Enregistre les notes d’un votant : { "name": "Prénom", "scores": { "m0": 18, "m1": 25 } }

Les notes sont indexées par miss (m0 à m30, dans l’ordre de la liste de la page). Le serveur n’accepte que des entiers entre 0 et 31 et limite le prénom à 24 caractères.

Les données sont stockées dans une table Postgres votes (créée automatiquement au démarrage).

Lancer en local

Il faut Node.js 18 ou plus et une base Postgres.

bash
npm install
DATABASE_URL="postgresql://utilisateur:motdepasse@localhost:5432/ma_base" npm start

Le site est alors disponible sur http://localhost:3000.

Déploiement sur Render

Le site tourne sur Render avec deux services, tous deux dans la région Frankfurt :

un Web Service (Node) relié à ce dépôt GitHub, avec comme commande de build npm install et comme commande de démarrage npm start ;
une base Postgres.

Variable d’environnement du Web Service :

Variable	Valeur
DATABASE_URL	l’Internal Database URL de la base Postgres

Le Web Service se redéploie automatiquement à chaque modification poussée sur la branche main.

À savoir
Plan gratuit : après un moment sans visite, le site s’endort et met une trentaine de secondes à se réveiller.
Base gratuite : elle expire le 11 janvier 2027. Passé cette date, il faut la remplacer ou changer de plan, sinon les notes sont perdues.
Pas de compte : n’importe qui avec le lien peut voter sous n’importe quel prénom. Ne partage le lien qu’avec le groupe.
Photos : elles sont chargées directement depuis le site d’Ozap. Si Ozap les bloque un jour, la page affiche les initiales de chaque miss à la place.
Sécurité : ne mets jamais le mot de passe de la base dans le code ou dans ce dépôt, uniquement dans les variables d’environnement de Render.
Sources

Liste et photos officielles des candidates : Puremédias (© Benjamin Decoin / Sipa / TF1).

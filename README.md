# LocaHome 4.0

Plateforme de location de logements et d'hébergements, construite avec React, Vite et Supabase.

## Démarrage
1. Copier `.env.example` vers `.env`.
2. Renseigner `VITE_SUPABASE_URL` et `VITE_SUPABASE_PUBLISHABLE_KEY`.
3. Installer : `npm install`.
4. Lancer : `npm run dev`.

La clé Supabase publishable peut être utilisée dans le navigateur avec RLS activé et vérifié. Ne jamais exposer une clé service_role ou secrète.

## État
Socle initial : accueil responsive, catégories, recherche par destination, lecture des annonces publiées et inscription/connexion e-mail. Les parcours hôte, réservations, messagerie, administration, uploads privés et vérifications de sécurité restent à implémenter et tester avant lancement.
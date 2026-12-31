# LocaHome

**LocaHome** est une plateforme de location de logements et d’hébergements construite avec React 19, Vite et Supabase. Le produit est centré sur la location (pas de parcours d’achat immobilier).

## Fonctionnalités du produit

- Recherche et découverte d’annonces publiées, filtres de destination et carte interactive.
- Comptes voyageurs et hôtes, profils et préférences multilingues (arabe/RTL, français, anglais, espagnol, allemand et italien).
- Gestion des annonces hôtes, galeries photos, disponibilité et périodes bloquées.
- Demandes de réservation soumises à l’approbation de l’hôte, avec contrôles de dates, capacité et prix recalculé côté serveur.
- Parcours hôtels et riads avec catégories de chambres, inventaire, disponibilités et informations demandées au voyageur.
- Tarifs saisonniers, TVA et frais locaux dans le calcul du prix.
- Messagerie, notifications, favoris, avis, signalements et assistance.
- Outils d’administration pour les vérifications d’identité, les demandes hôtes, les annonces et la modération.
- Modules LocaHome AI et fonctionnalités complémentaires.

Les parcours réels dépendent de la configuration Supabase, des migrations appliquées, des politiques RLS et des secrets d’intégration. Les tests automatisés ne remplacent pas un test de bout en bout avec des comptes de voyageur, d’hôte et d’administration.

## Stack technique

- React 19 et React DOM
- Vite 8
- Supabase JS 2 (Auth, PostgreSQL, Storage et Realtime selon les modules)
- Cloudflare Workers pour l’hébergement et le déploiement

## Développement local

1. Copier `.env.example` vers `.env`.
2. Renseigner les variables publiques :
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_PUBLISHABLE_KEY`
3. Installer les dépendances : `npm install`.
4. Démarrer le serveur : `npm run dev`.

## Vérifications

- Tests : `npm test`
- Build de production : `npm run build`
- Audit des dépendances : `npm audit --audit-level=high`
- Vérification du déploiement Cloudflare à blanc : `npx wrangler deploy --dry-run`

Le workflow GitHub Actions exécute les tests et le build. Le workflow de déploiement Cloudflare se déclenche sur les pushes vers `main` et utilise les secrets GitHub `CLOUDFLARE_API_TOKEN` et `CLOUDFLARE_ACCOUNT_ID`.

## Sécurité et données

- Utiliser uniquement la clé Supabase publishable côté navigateur, avec les politiques RLS correctement configurées.
- Ne jamais placer une clé `service_role`, un token privé ou un secret d’API dans le code frontend, le dépôt ou un fichier public.
- Les changements de schéma doivent être ajoutés sous forme de migrations versionnées dans `supabase/migrations/`.
- Ne pas supprimer les données existantes des utilisateurs, annonces, réservations, conversations ou médias lors des mises à jour.

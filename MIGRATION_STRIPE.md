# Sortie de Shopify — mise en service

État : le code est sur la branche `paiement-stripe`. Le site en ligne (`main`) vend toujours avec Shopify.

## 1. Variables à ajouter (`.env.local` en local, puis Vercel)

| Variable | Où la trouver |
|---|---|
| `STRIPE_SECRET_KEY` | Stripe → Développeurs → Clés API (`sk_test_…` pour tester, puis `sk_live_…`) |
| `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` | même page (`pk_test_…`, puis `pk_live_…`) |
| `STRIPE_WEBHOOK_SECRET` | Stripe → Développeurs → Webhooks (`whsec_…`) |
| `RESEND_API_KEY` | déjà sur Vercel |
| `RESEND_FROM_EMAIL` | `contact@wildtrail.fr` : chez Resend, `contact.wildtrail.fr` ne fait que **recevoir**, il ne peut pas envoyer |
| `RESEND_REPLY_TO` | `contact@contact.wildtrail.fr`, pour que les réponses arrivent dans Admin → Messages |
| `ORDER_NOTIFY_EMAIL` | votre adresse, pour être averti de chaque vente |
| `FIREBASE_SERVICE_ACCOUNT` | Vercel seulement : tout le contenu de `firebase-service-account.json` |

Ne jamais coller ces valeurs dans une conversation ni les committer.

## 2. Tableau de bord Stripe

- Moyens de paiement : activer **Cartes** et **PayPal**.
- Webhook : `https://www.wildtrail.fr/api/webhooks/stripe`, événement `payment_intent.succeeded`.
  Il faut en créer un en mode test et un en mode réel (secrets différents).

## 2 bis. Suivi automatique des colis (17TRACK)

1. Créer un compte sur `https://api.17track.net` et copier la clé de sécurité (Settings).
2. Ajouter la variable `TRACK17_API_KEY` (`.env.local` et Vercel).
3. Dans Settings, renseigner le webhook `https://www.wildtrail.fr/api/webhooks/tracking` (version v2.4),
   puis utiliser le bouton de test.

D'après leur documentation, un nouveau compte reçoit 200 numéros offerts **une seule fois** ; ensuite
c'est payant. Sans clé, les boutons d'étape de la fiche commande permettent d'envoyer les e-mails à la main.

Usage : Admin → Commandes → coller le numéro AliExpress → « Enregistrer le suivi et prévenir le client ».
E-mails automatiques : en transit, en cours de livraison, à retirer, livraison manquée, livré. Un incident
(retour, perte...) vous avertit, vous, sans écrire au client.

## 3. Test avant bascule

Carte de test `4242 4242 4242 4242`, date future, cryptogramme au choix. Vérifier : commande dans
Admin → Commandes, e-mail client reçu, avis vendeur reçu, panier vidé.
Les commandes de test sont écrites dans la vraie base : les supprimer ensuite depuis l'admin.

## 4. Le jour de la bascule

1. Recopier le catalogue si des prix ou textes ont changé dans Shopify depuis la dernière copie :
   `node --env-file=.env.local scripts/copier-catalogue-shopify.mjs --ecraser`
   (écrase les modifications faites dans la nouvelle fiche produit de l'admin).
2. Ajouter les variables « live » sur Vercel, puis mettre la branche en ligne.
3. Publier `firestore.rules` dans la console Firebase (un visiteur ne peut plus créer de commande).
4. Passer une vraie petite commande et la rembourser depuis Stripe.
5. Désactiver le pixel Google Ads dans Shopify : la vente est maintenant comptée par le site.

## 5. Avant de résilier Shopify

- Traiter toutes les commandes Shopify en cours et exporter commandes et clients (comptabilité).
- Les remboursements des anciennes commandes se font dans Shopify.
- Supprimer ensuite `app/api/webhooks/shopify` et les variables `SHOPIFY_*`.
- Les anciens e-mails « utiliser mon code » pointent vers Shopify : leur bouton ne marchera plus
  (le code, lui, reste valable sur le site).

# Worker de rappels DayFlow

Worker Cloudflare (aucune Cloud Function) : chaque minute, il cherche jusqu’à 100 tâches échues, envoie un message aux appareils activés, marque la tâche comme notifiée après un envoi accepté et efface les tokens dont FCM répond `UNREGISTERED`.

## Configuration Cloudflare

- `FIREBASE_PROJECT_ID` : variable d’environnement du Worker correspondant au projet Firebase de développement.
- `GOOGLE_SERVICE_ACCOUNT_JSON` : secret chiffré Cloudflare contenant le JSON du compte de service. Ne jamais l’écrire dans le dépôt, `.dev.vars`, le front ou les journaux.
- Compte de service : activer Firebase Cloud Messaging API et accorder les droits Firestore (lecture des tâches/tokens, suppression de token et mise à jour de `reminderSentAt`) ainsi que l’envoi FCM. Les requêtes Admin SDK/REST contournent les règles Firestore ; limiter les rôles et le périmètre du compte.
- Le cron `* * * * *` est dans `wrangler.toml` (heure UTC). Depuis la racine du dépôt : `npx wrangler deploy --config worker/wrangler.toml`.

Les tâches sans appareil enregistré restent en attente ; elles ne sont pas marquées avant l’envoi réussi. Les erreurs temporaires FCM sont réessayées à la minute suivante. Les tokens invalides sont supprimés.

## Essai local

Pour utiliser l’émulateur Firestore, définir `FIRESTORE_EMULATOR_HOST=127.0.0.1:18080` et `FIREBASE_PROJECT_ID` dans l’environnement du Worker. L’émulateur Auth/Firestore reste local. L’envoi push réel demande des identifiants et des appels Google externes : ne pas lancer ce chemin sur des données utilisateur réelles.

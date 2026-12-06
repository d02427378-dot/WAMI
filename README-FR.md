# WAMI 2.0 — édition complète de développement iOS

WAMI est une application iOS de navigation et de suivi de trajets conçue autour d'une Citroën Ami. Cette archive constitue une base complète de développement et de test, pas une publication certifiée ni un produit déjà validé sur route.

## Fonctionnalités présentes

- Carte interactive Leaflet et OpenStreetMap.
- Position GPS après autorisation.
- Démarrage/arrêt volontaire d'un trajet.
- Enregistrement automatique facultatif : détecte le départ après plusieurs points GPS en mouvement et clôt le trajet après 3 minutes à l’arrêt (permission « Toujours » requise).
- Suivi GPS en arrière-plan via `expo-location` + `expo-task-manager` quand iOS accorde la permission « Toujours ».
- Repli en suivi au premier plan si la permission arrière-plan est refusée.
- Filtrage élémentaire des points GPS aberrants.
- Historique local des trajets, distance estimée et vitesse GPS maximale.
- Recherche d'adresse et aperçu d'itinéraire.
- Signalements (danger, accident, travaux, ralentissement, fermeture, présence) avec expiration.
- Stockage local des signalements, plus synchronisation Supabase facultative si serveur configuré.
- Réglage manuel batterie/autonomie pour un calcul indicatif.
- Annonces vocales de début/fin et d'aperçu d'itinéraire.
- Interface sombre bleu nuit, cyan et vert menthe.

## Ce qui n'est PAS garanti / ce qui demande une phase supplémentaire

1. **Routage compatible Citroën Ami :** le service d'aperçu actuel est OSRM avec profil automobile standard. Il ne garantit pas les restrictions légales d'un quadricycle léger, les zones interdites, les routes rapides, ni la pertinence locale. Il n'est donc pas présenté comme un guidage Ami validé. Ne suis pas cet aperçu sans vérification indépendante des panneaux et règles locales.
2. **Navigation virage par virage :** l'app calcule un aperçu de route, mais ne fournit pas encore un guidage vocal dynamique complet, le recalcul automatique ni une base de limitations de vitesse routières.
3. **Kilométrage réel du véhicule :** le téléphone mesure une distance GPS estimée. Il ne lit pas le compteur réel de la voiture. La précision dépend du signal GPS, du téléphone et des conditions.
4. **Suivi en arrière-plan :** le projet demande les permissions iOS nécessaires. iOS peut suspendre le suivi et arrête certaines tâches si l'app est forcée à quitter. Il faut tester sur appareil réel. La documentation Expo précise ces limites.
5. **Signalements partagés :** hors configuration Supabase, ils restent sur l'iPhone. La configuration SQL fournie est une base de pilote publique, sans modération ni protection anti-spam de production. Pour ouvrir le service au public, ajoute une Edge Function avec validation, authentification, quotas et modération.
6. **Cartographie :** les tuiles publiques OpenStreetMap sont un service best-effort et soumis à une politique d'utilisation. Elles ne doivent pas être considérées comme un hébergement de tuiles garanti pour une application grand public. Configure un fournisseur de tuiles avec conditions adaptées avant diffusion publique.
7. **Autonomie :** l'estimation dépend uniquement des valeurs que tu saisis. WAMI ne lit pas le BMS de l'Ami.

Cette honnêteté est importante : un vrai produit de navigation doit être testé sur plusieurs trajets, iPhone, permissions, cas de perte réseau et conditions GPS avant d'être utilisé en circulation.

## Pré-requis Windows 11

- Node.js 22.13 ou supérieur.
- PowerShell.
- Compte Expo gratuit.
- Pour un IPA installable directement sur ton iPhone : adhésion Apple Developer Program active, iPhone enregistré dans le profil ad hoc et signature iOS valide.
- Connexion Internet pour les paquets npm, EAS, géocodage et cartographie.

## Installation simple

1. Décompresse `WAMI-FINAL.zip` dans un dossier simple, par exemple `C:\WAMI-FINAL`.
2. Installe Node.js depuis https://nodejs.org (22.13+).
3. Dans l'Explorateur, ouvre le dossier `scripts`.
4. Clique droit sur `INSTALLER-WINDOWS.ps1` et choisis « Exécuter avec PowerShell ». Si Windows bloque le script, ouvre PowerShell dans le dossier du projet et exécute :

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\INSTALLER-WINDOWS.ps1
```

5. Configure le projet Expo/EAS :

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\CONFIGURER-EAS-WINDOWS.ps1
```

6. Le script `eas init` relie le projet à ton compte Expo et ajoute `extra.eas.projectId`. Vérifie que cette valeur est bien conservée par `app.config.js`.
7. Vérifie le bundle identifier `com.velmostudios.wami` dans `app.json`. Il doit être unique dans ton compte Apple.

## Générer l'IPA pour ton iPhone

1. Enregistre l'iPhone :

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\ENREGISTRER-IPHONE-WINDOWS.ps1
```

2. Puis compile :

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\CREER-IPA-WINDOWS.ps1
```

3. EAS affiche un lien vers la compilation. Ouvre ce lien sur l'iPhone enregistré et installe l'application.

Pour l'Ad Hoc iOS, le profil de distribution contient la liste des appareils autorisés. Un appareil ajouté après compilation nécessite un nouveau build. Voir la documentation Expo sur la distribution interne : https://docs.expo.dev/build/internal-distribution/

## Configurer les signalements partagés (optionnel)

1. Crée un projet Supabase.
2. Ouvre SQL Editor et exécute `backend/supabase.sql`.
3. Copie `.env.example` vers `.env`.
4. Renseigne :
   - `EXPO_PUBLIC_SUPABASE_URL`
   - `EXPO_PUBLIC_SUPABASE_ANON_KEY`
5. Pour les tuiles, configure `EXPO_PUBLIC_MAP_TILE_URL` vers ton fournisseur. Si la variable reste vide, la démo utilise OpenStreetMap public.
6. Relance la compilation EAS afin d'inclure les variables dans l'application.

Ne mets jamais de clé `service_role` Supabase dans une application mobile. Seule la clé publique/anon est prévue pour l'app, avec RLS activée.

## Vérifications conseillées

```powershell
npx expo install --check
npx expo-doctor
```

Puis tests sur iPhone réel : autorisations GPS, trajet court, arrière-plan, retour au premier plan, perte réseau, signalements, suppression historique, et comportement batterie. Aucun build n'a été exécuté dans cette archive : la signature Apple/EAS et les essais sur iPhone restent à faire.

## Données et vie privée

- Les trajets et paramètres sont enregistrés localement sur l'appareil.
- La localisation est utilisée après autorisation, notamment pendant un trajet démarré.
- Si Supabase est configuré, les signalements publiés transmettent leur position et leur type au serveur communautaire.
- La recherche d'adresse et le calcul d'itinéraire envoient la destination et les coordonnées de départ aux services externes correspondants.
- Prévois une politique de confidentialité et un mécanisme de suppression des données avant toute diffusion publique.

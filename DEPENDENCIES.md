# Dépendances

Le projet cible Expo SDK 58 et React Native 0.88. Le script Windows installe les modules natifs avec `npx expo install` afin de sélectionner les versions compatibles avec le SDK courant, plutôt que de figer arbitrairement leurs versions.

Modules installés par le script :
- expo-location
- expo-task-manager
- expo-speech
- expo-haptics
- expo-status-bar
- react-native-webview
- @react-native-async-storage/async-storage
- expo-constants

- dotenv (lecture de la configuration locale au build)

# Assaut

Jeu de stratégie en temps réel compact, original, jouable au navigateur sur ordinateur et sur mobile (tactile).

_Nom de code du dépôt : kevfront. Les sauvegardes gardent leur clé interne `kevfront.save` pour rester compatibles._

La Ligue de l'Ambre affronte le Givre : récoltez l'ambre et le bois, bâtissez votre foyer, formez votre armée et menez six missions de campagne, ou affrontez l'IA en escarmouche sur trois cartes et quatre niveaux.

**Jouer : https://yankamkevin.github.io/kevfront/**

## Identité (version 1.4) : carte de campagne et sceaux de cire

Le menu est un objet du monde du jeu : la carte de l'état-major de la Ligue, posée sur la table.

- **Matière** : vélin de carte (carroyage, plis, courbes de niveau) aux **bords roussis**, cire bordeaux, laiton et fer. Tout est dessiné en CSS et SVG (`src/styles/`, bord calculé une fois par `src/ui/roussi.ts`), sans image ni filtre.
- **Lettrage** : Marcellus SC (OFL), embarquée dans `src/fonts/` avec sa licence ; aucun appel réseau.
- **Boutons** : des **ordres scellés** (dépêche pliée fermée d'un sceau de cire au numéro de la mission) ; les boutons secondaires sont des annotations à l'encre précédées du signe conventionnel d'une arme ; en bataille, les commandes sont des **pions d'état-major** posés sur un plateau de fer, coût écrit dessous.
- **Vocabulaire** : on **décachette** un ordre, on se met **en marche**, la pause est une **halte**.
- **Mouvement** : l'aiguille de la rose des vents cherche le nord (arrêtée en mouvement réduit).
- En bataille : ressources sur une bande de vélin (« état des magasins »), objectifs épinglés d'une punaise de laiton, consigne du premier geste sur un fanion de cire, dépêches sur bandes de fer.
- Palette : laiton `#C98A2B`, cire `#6B1F26`, vélin `#E9DCC0`, fer `#3D4044` ; contrastes et cibles vérifiés par `tests/palette.test.ts`, `tests/habillage.test.ts` et `e2e/habillage.spec.ts`.

## Prise en main (version 1.3)

- **Accueil à un seul gros bouton** sous le pouce (« Décacheter » l'ordre de la mission N, ou « Reprendre » quand une bataille attend) ; carte de campagne, escarmouche et réglages passent en boutons discrets.
- **Deux touchers avant de jouer** : le gros bouton, puis « En marche ! », toujours visible au bas de l'ordre de mission.
- **Premier geste guidé** dans la mission 1 : la carte s'assombrit, une main fantôme désigne un ouvrier puis l'ambre ; elle disparaît dès la première récolte et ne revient plus (drapeau `guideDone` de la sauvegarde v3).
- **Fin de bataille** : un titre de victoire qui varie, une phrase qui nomme la performance et la mission suivante, en file toutes les 300 ms ; la défaite dit pourquoi et se relance en un toucher (« Réessayer »).
- **Couleurs** : textes à 4,5:1 au moins, information jamais portée par la seule couleur (croix sur un emplacement refusé, « ! » sur la population pleine), palette vérifiée en simulation de daltonisme (`tests/palette.test.ts`) ; parcours « grille » mesuré sur téléphone (`e2e/grille.spec.ts`).

## Contrôles

- **Souris** : clic gauche pour sélectionner (glisser pour un cadre), clic droit pour déplacer, attaquer, récolter ou aider à bâtir.
- **Clavier** : A attaquer, S stop, H tenir la position, I ouvrier inactif, Ctrl+1–9 groupes, Espace recentrer, flèches pour la caméra, Échap pause. Les menus se parcourent entièrement au clavier (Tab, Entrée, Échap pour revenir).
- **Tactile** : toucher pour sélectionner et ordonner, glisser pour déplacer la vue, pincer pour zoomer, appui long pour sélection par cadre.

## Technique

- TypeScript strict, Vite, rendu Canvas2D avec cache de sprites et de tuiles (pensé pour le mobile).
- Simulation déterministe à pas fixe (20 Hz), entièrement sérialisable : pathfinding A*, combat pierre-feuille-ciseaux, économie, brouillard de guerre, IA à plusieurs niveaux.
- Sauvegarde versionnée avec somme de contrôle, copie de secours, migrations et autosauvegarde.
- Musique et effets sonores générés en direct (Web Audio).
- Tests : Vitest (simulation, IA, sauvegarde, campagne complète gagnée par le bot, matchs IA contre IA complets, rejeu déterministe d'un journal d'ordres, fuzz d'ordres avec invariants) et Playwright (bureau + mobile : parcours complet de la campagne via les vrais écrans, gestes tactiles dont la pose d'un bâtiment au doigt, onglet caché, mesure de performance avec 200 unités en bataille).
- Rendu sans allocation par image dans les boucles chaudes (liste d'affichage et particules recyclées), DPR plafonné, pause et sauvegarde quand l'onglet est caché.
- IA : l'IA difficile compare les armées avant d'attaquer (elle bat l'IA normale des deux côtés), ne pose jamais de comptoir au pied de l'ennemi et, quand elle joue le camp du joueur, envoie un éclaireur découvrir l'emplacement avant de bâtir.
- Accessibilité : focus visible au clavier qui suit les écrans, fenêtre de pause qui garde le focus (et défile sur téléphone couché), missions verrouillées annoncées, cibles tactiles d'au moins 44 px vérifiées sur sept tailles d'écran (du téléphone de 320 px à la tablette), carte de campagne agrandie et défilante sur téléphone debout, écran titre adapté au téléphone couché.
- Captures de référence de sept écrans (bureau et mobile) comparées à chaque modification.
- CI GitHub Actions bloquante : typage, lint (400 lignes max par fichier), tests unitaires avec seuils de couverture, build, e2e et captures, puis déploiement Pages.

```bash
npm install
npm run dev      # développement
npm run check    # typecheck + lint + tests (couverture) + build
npm run e2e      # tests de bout en bout (E2E_PORT=5xxx pour changer de port)
```

## Appli Android

Assaut existe aussi en appli Android (Capacitor) : plein écran, icône et écran de démarrage tirés de l'illustration du titre (l'étendard et la colonne en marche), polices embarquées (aucune connexion nécessaire).

- **Télécharger** : [kevfront.apk](https://github.com/yankamkevin/kevfront/releases/latest/download/kevfront.apk) (dernière version publiée).
- **Bouton retour** (`src/native/retour.ts`) : en bataille, il agit comme Échap (annule le mode en cours, puis la sélection, puis ouvre ou ferme la pause : la bataille n'est jamais quittée par mégarde) ; sur un menu, il ramène à l'écran précédent ; au titre, il quitte l'appli.
- **Arrière-plan** : la bataille se met en pause et elle est enregistrée, le son se coupe.
- **CI** (`.github/workflows/android.yml`) : construction de l'APK, puis parcours au doigt sur un émulateur Android (`e2e/android.mjs`, ouvrier sélectionné au doigt) ; à chaque fusion sur `main`, l'APK est publié dans les Releases (`android-v<version>`).

```bash
npm run mobile:sync     # build + contrôle de dist/ + copie dans android/
npm run mobile:icones   # icônes et écran de démarrage depuis public/art/titre.webp
npm run mobile:apk      # APK signé (clé fournie par KEV_KEYSTORE)
npm run mobile:test     # parcours au doigt sur un Android branché (adb)
```

Signature : `bash mobile/creer-cle.sh kevfront` crée la clé et l'enregistre dans les secrets GitHub (jamais dans le dépôt).

## Appli iOS

Le même jeu existe en appli iPhone et iPad (Capacitor), construite et lancée sur un simulateur iPhone à chaque PR (`.github/workflows/ios.yml`, `e2e/ios.mjs`).

- **Usages d'iOS** : plein écran sans barre d'état, indicateur d'accueil discret (un premier glisser du bas ne quitte pas la partie par mégarde), interface hors de l'encoche et de la barre d'accueil (`env(safe-area-inset-*)`), pas de rebond de la page. Le **glisser depuis le bord gauche** fait ce que fait le bouton retour d'Android ; l'appli ne se ferme jamais d'elle-même (règle de l'App Store). En arrière-plan, la partie se met en pause.
- **Icône et démarrage** : `npm run mobile:icones-ios` (même source que l'icône Android).
- **Version** : `npm run mobile:ios` reprend la version de `package.json` (et le numéro de build, comme le versionCode d'Android).

```bash
npm run mobile:ios      # jeu construit -> ios/ (Mac avec Xcode pour la suite)
open ios/App/App.xcodeproj
```

**Ce qu'il reste à faire de ton côté (Kevin)** : sans compte Apple Developer (99 $ par an), l'appli n'est pas signée ; elle tourne sur le simulateur mais ne s'installe ni sur un vrai iPhone, ni sur TestFlight, ni sur l'App Store. Avec le compte, il faudra créer l'identifiant `dev.kevin.kevfront` dans App Store Connect et ajouter aux secrets du dépôt le certificat de distribution et une clé d'API App Store Connect ; la CI pourra alors publier sur TestFlight.

## À décider par Kevin

- **IA difficile** : elle compare maintenant les armées avant d'attaquer (`WEIGHS_FORCES` dans `src/core/ai.ts`) et bat l'IA normale ; pour revenir à l'ancien comportement : `WEIGHS_FORCES.difficile = false`.
- **Aide de la pause** : elle liste souris, clavier et tactile sur tous les appareils ; n'afficher que les commandes de l'appareil utilisé ?

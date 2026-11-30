# Assaut

Jeu de stratégie en temps réel compact, original, jouable au navigateur sur ordinateur et sur mobile (tactile).

_Nom de code du dépôt : kevfront. Les sauvegardes gardent leur clé interne `kevfront.save` pour rester compatibles._

La Ligue de l'Ambre affronte le Givre : récoltez l'ambre et le bois, bâtissez votre foyer, formez votre armée et menez six missions de campagne, ou affrontez l'IA en escarmouche sur trois cartes et quatre niveaux.

**Jouer : https://yankamkevin.github.io/kevfront/**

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
- Accessibilité : focus visible au clavier qui suit les écrans, fenêtre de pause qui garde le focus, missions verrouillées annoncées, cibles tactiles d'au moins 44 px, écran titre adapté au téléphone couché.
- Captures de référence de sept écrans (bureau et mobile) comparées à chaque modification.
- CI GitHub Actions bloquante : typage, lint (400 lignes max par fichier), tests unitaires avec seuils de couverture, build, e2e et captures, puis déploiement Pages.

```bash
npm install
npm run dev      # développement
npm run check    # typecheck + lint + tests (couverture) + build
npm run e2e      # tests de bout en bout (E2E_PORT=5xxx pour changer de port)
```

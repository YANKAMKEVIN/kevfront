# Assaut (dépôt kevfront)

Jeu de stratégie en temps réel dans le navigateur : **TypeScript strict + Vite + Canvas 2D**, sans framework. Interface en DOM, sons et musique synthétisés en Web Audio. Jouable à la souris, au clavier et au doigt. Publié sur GitHub Pages à chaque fusion dans `main`.

**Kevin décide du game design.** Ne pas changer l'équilibrage, les unités, les missions, les cartes ni le comportement des IA sans son accord, sauf bug avéré (décrit dans le commit). Le comportement de l'IA difficile (elle compare les armées avant d'attaquer, `WEIGHS_FORCES` dans `src/core/ai.ts`) attend sa validation.

## Règles

1. Une tâche n'est finie que si `npm run check` est vert (types, lint, tests unitaires avec seuils de couverture, build) **et** `npm run e2e` (bureau + Pixel 7, captures de référence comprises). Avant une fusion, la CI GitHub doit être verte.
2. **Aucun fichier de plus de 400 lignes** (ESLint `max-lines`, bloquant) : découper par responsabilité.
3. **La simulation (`src/core/`) est pure et déterministe** : pas de DOM, pas de `Math.random`, pas d'horloge ; le hasard passe par `core/rng.ts`. Même graine + mêmes ordres = même partie (`tests/determinism.test.ts`).
4. **Sauvegarde** (`src/core/save.ts`) : tout changement de format incrémente `SAVE_VERSION` et ajoute une migration, avec un test. Somme de contrôle, copie de secours jamais écrasée par une sauvegarde abîmée, stockage interdit ou plein toléré.
5. **Pas d'allocation par image** dans les boucles chaudes du rendu (liste d'affichage et particules recyclées). DPR plafonné, pause et sauvegarde quand l'onglet est caché.
6. **Accessibilité** : tout écran se pilote au clavier (focus visible, Échap = retour, la pause piège le focus) et au doigt (cibles ≥ 44 px). Couvert par `e2e/clavier.spec.ts` et, pour les petits téléphones et la tablette, `e2e/petits-ecrans.spec.ts` (chaque bouton ≥ 44 px, dans l'écran et non recouvert) ; tout nouvel écran ou bouton y ajoute son cas.
7. Une évolution visible met à jour les captures de référence (`npx playwright test captures --update-snapshots`) ; relire les images de `e2e/captures/` avant de les committer.
8. Machine partagée : port au hasard (`E2E_PORT=5xxx`), jamais de réutilisation d'un serveur existant, 2 workers au plus.
9. Commits petits, en français. Ne jamais désactiver ni sauter un test pour obtenir du vert.

## Commandes

```bash
npm ci
npm run dev                      # jeu en local
npm run check                    # types + lint + couverture + build
npm run coverage                 # tests unitaires avec seuils (vite.config.ts)
npx vitest run tests/ai.test.ts  # un fichier de tests
npm run build && E2E_PORT=5741 npm run e2e        # bout en bout (bureau + mobile)
npx playwright test captures --update-snapshots   # régénérer les captures (changement VOULU)
```

Crochet de test dans la page : `window.__kev` (`src/platform/testhook.ts`) — état du monde, bot du joueur accéléré (`setAutoplay(true, turbo)`), conversions monde→écran, mesure des images.

## Tests

- `tests/` (Vitest, Node) : simulation, IA (placement, éclaireur, attaque), économie, combat, brouillard, chemin, sauvegarde et migrations, campagne complète gagnée par le bot, matchs IA contre IA, rejeu déterministe, fuzz d'ordres avec invariants.
- `e2e/` (Playwright) : écrans et partie (`jeu.spec.ts`), gestes tactiles (`tactile.spec.ts`, `construction-tactile.spec.ts`, CDP), clavier seul et téléphone couché (`clavier.spec.ts`), sept tailles d'écran du 320 px à la tablette (`petits-ecrans.spec.ts`), performance à 200 unités (`perf.spec.ts`), parcours complet de la campagne (`parcours.spec.ts`), captures de référence (`captures.spec.ts`, images dans `e2e/captures/<profil>/`, feuille de masquage `captures.css`).

## Arborescence

```
src/core/      simulation pure : monde, ordres, combat, économie, IA, brouillard, sauvegarde
src/data/      unités, bâtiments, missions et cartes (données)
src/render/    Canvas 2D : terrain, sprites, effets, mini-carte, caméra
src/ui/        écrans DOM, HUD, contrôles souris/clavier/tactile, accessibilité (a11y.ts), habillage (habillage.ts, roussi.ts)
src/styles/    feuilles de style par responsabilité : jetons, matière (vélin, sceau, pions), titre, menus, HUD, petits écrans
src/fonts/     Marcellus SC (OFL) embarquée, avec sa licence
src/audio/     effets et musique synthétisés
src/platform/  stockage robuste, crochet de test
```

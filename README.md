# NgBlays – AnimeTracker (v2)

Extension Edge / Chromium (Manifest V3) qui suit en local les animés regardés sur ton PC.
TypeScript strict · Preact · Tailwind CSS v4 · Vite → `dist/`.

## Démarrage

```bash
npm install
npm run build        # typecheck + build de production → ./dist
npm run dev          # build + watch

# ou

docker compose run --rm dev npm run build     # build 
```

Puis dans Edge : `edge://extensions` → **Mode développeur** → **Charger l'extension décompressée** → dossier `dist/`.
En mode `dev`, recharge l'extension (bouton ⟳) après chaque rebuild.

Les données de la v1 (IndexedDB `animeTracker`) sont migrées automatiquement (v2 → v3) au premier lancement.
Exporte quand même une sauvegarde depuis l'ancienne version avant de la remplacer.

## Architecture

```
options / popup / content  ──►  background (router)  ──►  db (IndexedDB)
                                     │
                                     └─ journal centralisé (APP_LOG)
```

```
src/
  shared/        types, protocole de messages typé, bridge, logger, settings, validation, formats
  background/    index (listener), router (handlers typés), tracking, sessions, log-store, db/
  content/       index, tracker (événements <video>), page-reporter, indicator (Shadow DOM), extractors/
  popup/         popup 380 px (lecture en cours, derniers épisodes, pause du suivi)
  options/       bibliothèque (par animé / par épisode), stats, journal, réglages
  ui/            composants et hooks partagés
manifest.config.ts   manifest généré (permissions et content scripts dérivés de src/shared/sites.ts)
scripts/build.ts     build Vite en 4 sorties : pages, background.js, content.js, manifest.json
```

### Protocole de messages

Tout est décrit dans `src/shared/protocol.ts` : une table `type → { req, res }`.
`request('FIND_EPISODES', input)` et `call(...)` en déduisent les types de la requête **et** de la réponse ;
le router du background est un `HandlerMap` exhaustif (un message sans handler ne compile pas).

### Journal centralisé

Chaque contexte (content scripts, popup, options, service worker) crée un logger (`createLogger`) dont le
transport envoie `APP_LOG` au background. Le background garde un tampon de 500 entrées dans
`chrome.storage.session`, les affiche dans la console du service worker et les expose dans la page **Journal**.
Les logs `debug` ne sont ni envoyés ni stockés tant que le mode debug est désactivé.

### Suivi sans `setInterval`

`VideoTracker` écoute les événements de la balise `<video>` :
`playing` / `timeupdate` (limité à 1 envoi par `reportIntervalMs`), `pause`, `ended`, `pagehide`.
Vidéo en pause : aucun événement, aucun envoi. La page (VoirAnime) n'envoie ses métadonnées que
lorsqu'elles changent (MutationObserver), et le background relie page et lecteur via l'onglet (`sender.tab.id`).

### Ajouter un site

1. Ajouter ses match patterns dans `src/shared/sites.ts` (le manifest se met à jour tout seul).
2. Écrire un extracteur dans `src/content/extractors/` (`PageExtractor` ou `PlayerExtractor`) et l'enregistrer dans `registry.ts`.

## Changements notables par rapport à la v1

- Recherche « contient » (`%valeur%`), insensible à la casse et aux accents, sur anime + épisode + site. Plus de recherche exacte.
- Pagination par animé ou par épisode, filtres complets, tri sur 8 critères (épisodes) / 5 critères (animés).
- `updatedAt` est rafraîchi quand on revoit un épisode ; `progression` reste le point le plus avancé.
- Import : validation, aperçu, fusion ou remplacement, dates conservées. Export versionné.
- Permissions : `storage` uniquement ; `host_permissions` limitées aux sites implémentés ; `all_frames` conservé.
- Les textes scrapés ne passent plus par `innerHTML`.

# Option A maintenance and rollback

The production site is in `public/`. The [homepage](https://sadiulchyon.github.io/global-sand-watch/#/) and [archive](https://sadiulchyon.github.io/global-sand-watch/#/archive) share a map. The chart-first version is still available through a switch. Prototypes and screenshots on the original Mac are historical. Do not run the old preview servers against production code or publish the prototype directory. In particular, the prototype forced street tiles off.

## Restore the previous layout

1. From the repository root, inspect `git status -sb`. Work on a clean, current `main` after `git pull --ff-only origin main`. Preserve any unrelated edits. If needed, use a clean worktree.
2. In `public/index.html`, change only `data-home-atlas="on"` to `data-home-atlas="off"`. This disables the home map, transition, new sidebar and stylesheet. The previous homepage chart and original archive remain available. For reactivation, change the value back to `on`.
3. Run `node scripts/check.mjs` and `node scripts/build-pages.mjs`. Preview locally using `node scripts/serve.mjs` at http://127.0.0.1:4173/. With the switch off, check the chart beside the headline, then open Archive and select India. Confirm Street is on, the ranking list is visible and the new sidebar is absent.
4. When rollback is requested, inspect `git diff -- public/index.html`, stage only the switch and commit it. Push the reviewed commit to main. The Pages workflow deploys automatically. Verify the published HTML switch, homepage and archive after deployment. Compare the live `data/archive.json` record count with the current local build.
5. Keep the latest archive and other work intact. Never force-push, reset main to an old commit or disable the Pages site just to reverse this layout.

## Implementation

- `public/app.js` loads `public/home-atlas.js` on Home and Archive when enabled, activates `public/home-atlas.css`, and retains the original page templates. Both modes use the same map renderer, archive controls, URL parameters, source records and dialog.
- `public/home-atlas.js` mounts the map, animates the projected view, and displays the first 15 matches in the current sort order. The full list remains below the filters. The sidebar links to the original rankings or evidence breakdown. Exact river searches frame named sites without excluding other text matches.
- Street is the default in `archivePage()`. Keep explicit basemap choices, including `base=off`, intact. Tile thresholds and attribution are in `public/map.js`. A country with insufficient zoom may need a closer view. Dots are approximate, grouped by coordinate. Some research papers name multiple sites. Records without a point still contribute to country totals.
- The switch is read at page load. The production build hashes CSS and JavaScript. The release immediately before Option A was `7ab73e6`. Locate the implementing commit with `git log --oneline -- public/home-atlas.js`.

## Regression check

Use Node 22+ and Python 3. From a clean checkout, run the same build steps as `.github/workflows/pages.yml`. Sync can change timestamps in generated data. Review those changes separately and never edit generated JSON by hand.

```sh
node scripts/sync.mjs
node scripts/check.mjs
node scripts/build-policy.mjs
node scripts/build-pages.mjs
python3 -m http.server 4191 --bind 127.0.0.1 --directory _site
```

With the switch on, run `node redesign-by-gpt/verify.cjs` in another terminal with Playwright on the Node module path and Chrome installed. This optional browser test uses the local build, checks navigation, layers, results, filters, timeline, mobile layout and reduced motion, then simulates the off switch in the browser. It writes QA screenshots in the current directory. Keep them out of commits. It checks street tile references and attribution. Confirm actual tile display separately in a normal browser. Finally check the Pages workflow for the exact pushed commit and confirm the live asset version matches the built index.

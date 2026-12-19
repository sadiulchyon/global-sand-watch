# Global Sand and Gravel Watch maps and feed

The production site is in `public/`. The [homepage](https://sadiulchyon.github.io/global-sand-watch/#/) and [archive](https://sadiulchyon.github.io/global-sand-watch/#/archive) share a map. The chart-first version is still available through a switch. Prototypes and screenshots on the original Mac are historical. Do not run the old preview servers against production code or publish the prototype directory. In particular, the prototype forced street tiles off.

## Roll back only the feed

Both switches are attributes of the opening `<html>` tag in `public/index.html`. The homepage and feed can be released independently. The feed needs Option A.

| `data-home-atlas` | `data-evidence-feed` | Result |
|---|---|---|
| on | on | Homepage map and interactive evidence feed |
| on | off | Homepage map and original Option A sidebar with 15 records and rankings |
| off | either | Chart-first homepage and original archive |

1. Preserve local changes. Check `git status -sb` and update clean main with `git pull --ff-only origin main`.
2. For a feed-only rollback, leave `data-home-atlas="on"` in place and change **only** `data-evidence-feed="on"` to `data-evidence-feed="off"`. Reverse this one edit to restore the feed. The previous sidebar is still in `public/home-atlas.js`. The pre-feed release was `0c2d430`.
3. Run the build below. Preview Home and select India. Confirm that the map transition, street basemap, 15-item sidebar, rankings, record details and filters remain available, and that the feed tabs are absent.
4. On the owner's rollback request, review `git diff -- public/index.html`, stage only this edit, commit and push to main. Verify the exact commit's Pages workflow, live switch values, asset version, archive count and country view. Keep later records, unrelated changes and Pages itself intact.

## Feed behavior and maintenance

- `public/app.js` loads `public/evidence-feed.js` and enables `public/evidence-feed.css` only for an enabled archive. The original sidebar is the fallback if the module fails to load. The archive renderer, basemap defaults, timeline, filters and URL state remain in the original modules.
- Latest uses publication date. The complete results list below the map honors the chosen sort. Panning and zooming narrow the feed to mapped records in the current area. Lock feed freezes that geographic scope. Changing the selected country, region, river, site, basin or query resets the lock. Coverage retains the full selection and original rankings. Most studied counts research papers by country or basin and region. A paper can count in more than one group.
- After 1.6 seconds of idle time, Latest scrolls continuously at 12 pixels per second. Adjust `idleDelay` and `pixelsPerSecond` in `public/evidence-feed.js`. A soft ripple around the status dot identifies autoplay. Pause or reduced motion leaves the dot still. It stops at the end of the loaded entries. Pause and Play are local preferences (`gsw-feed-paused`). Reduced motion starts paused. Hovering, reading a record, keyboard focus in the list and leaving the viewport interrupt movement. The archive timeline affects the map only.
- Last collected is the greatest valid collection date in the archive. Publication dates are per record. Daily collection is scheduled separately in `.github/workflows/collect.yml` and can yield no new records. Do not label a deployment timestamp as a new report.
- `scripts/build-pages.mjs` emits `_site/data/feed-version.json` and a matching revision in the built HTML, derived from record content. Visible archive sessions check the small file every five minutes and on return to the tab. A changed revision offers a refresh without replacing an active selection. The raw `public/` preview skips these checks. Do not use the prototype's local revision endpoint.

## Restore the chart-first layout

1. From the repository root, inspect `git status -sb`. Work on a clean, current `main` after `git pull --ff-only origin main`. Preserve any unrelated edits. If needed, use a clean worktree.
2. In `public/index.html`, change only `data-home-atlas="on"` to `data-home-atlas="off"`. This disables the home map, transition, new sidebar and stylesheet. The previous homepage chart and original archive remain available. For reactivation, change the value back to `on`.
3. Run `node scripts/check.mjs` and `node scripts/build-pages.mjs`. Preview locally using `node scripts/serve.mjs` at http://127.0.0.1:4173/. With the switch off, check the chart beside the headline, then open Archive and select India. Confirm Street is on, the ranking list is visible and the new sidebar is absent.
4. When rollback is requested, inspect `git diff -- public/index.html`, stage only the switch and commit it. Push the reviewed commit to main. The Pages workflow deploys automatically. Verify the published HTML switch, homepage and archive after deployment. Compare the live `data/archive.json` record count with the current local build.
5. Keep the latest archive and other work intact. Never force-push, reset main to an old commit or disable the Pages site just to reverse this layout.

## Implementation

- `public/app.js` loads `public/home-atlas.js` on Home and Archive when enabled, activates `public/home-atlas.css`, and retains the original page templates. Both modes use the same map renderer, archive controls, URL parameters, source records and dialog.
- `public/home-atlas.js` mounts the map, animates the projected view, and supplies the original 15 matches in the current sort order when the feed is off. The full list remains below the filters. The sidebar links to the original rankings or evidence breakdown. Exact river searches frame named sites without excluding other text matches.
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

With both switches on, run `node redesign-by-gpt/verify.cjs` in another terminal with Playwright on the Node module path and Chrome installed. This optional browser test uses the local build, checks navigation, layers, results, filters, timeline, mobile layout and reduced motion, then simulates feed-only and full rollback in the browser. It also tests automatic scrolling, pause, map interactions and a changed archive notification. It writes QA screenshots in the current directory. Keep them out of commits. It checks street tile references and attribution. Confirm actual tile display separately in a normal browser. Finally check the Pages workflow for the exact pushed commit and confirm the live asset version matches the built index.

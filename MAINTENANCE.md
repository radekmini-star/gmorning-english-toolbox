# GMorning! Lesson Studio

Public site: https://gmorning-english-toolbox.onrender.com/

This is a static, framework-free application. The Render static site `gmorning-english-toolbox` serves `app/` from branch `main` of `radekmini-star/gmorning-english-toolbox`. Auto-deploy is disabled. Verify the deployed commit and public site after a manual deployment.

The Render build checks the home and winter materials and rewrites a legacy hostname. Keep production URLs correct in source even without that rewrite. Use root-relative navigation and absolute HTTPS sharing metadata for `/ferie/` and `/off-duty/`. Run `node --test tests/public-links.test.cjs` after changing these URLs.

Only the exact production origin may contact CountAPI. Both landing pages load `visits.js` with `data-track-only` to share the 30-minute visit window with the home page. The daily count uses Europe/Warsaw. Keep the existing visit keys, localStorage markers and PDF key prefix across deployments. The old service identifier in the keys preserves the shared history.

## Structure

- `app/index.html`: sections and navigation, Polish interface, desktop and responsive layouts.
- `app/theme.css`: shared illustrated style from the owner’s HTML reference: navy type, white surfaces, yellow, sky-blue and lavender accents; loaded last with `media="screen"`. Keep semantic warning/error colours and user-selected whiteboard text colours. Printed materials use their existing styles.
- `app/assets/brand/`: original illustrations extracted unchanged from the owner’s HTML reference. `hello.webp` is the hero, `sun.webp` the logo, `0.webp` preschool/zero, and `1.webp`–`8.webp` the respective grade illustrations.
- `app/studio.js`: router, catalog and speaking cards. Scripts for other tools are independent modules.
- `app/search.js`: public catalog, games, speaking, unit bank and tool index. It does not index personal teacher data.
- `app/data/catalog.json`: validated external offers on ZlotyNauczyciel. Preserve exact offer URLs. Free status comes from the source snapshot; do not infer that a priced item is free.
- `app/data/thumbnails-N.json`: maps product IDs to WebP data URLs. These contain covers, not paid worksheet content.
- `app/data/speaking.json`: original speaking prompts with stable IDs, grades, type, topic, question, hint and instruction. Do not remove IDs referenced by locally saved favorites.
- `app/data/units.json`: original exercise banks linked to verified textbook topics; top-level `updatedAt`, `units`, `gaps`. Each unit has stable `id`, `textbook`, `unit`, `title`, grades, `sourceUrls`, and `content` containing vocabulary, keyed gap sentences, speaking questions and a role-play. Read existing shapes before editing. Preserve IDs and source-backed mapping. Do not invent a textbook unit topic or copy textbook exercises.
- `app/reveal/current.json`: current original watercolor speaking scene. Contains stable scene `id`, ISO local `date`, inline `imageData` (`data:image/webp;base64,...`), neutral `altCovered`, descriptive `altRevealed`, `revealedTitle`, `teacherInstruction`, `questions` with `question`, `hint`, `level`, and `exampleAnswers`. Generate a new original scene, inspect it, and base questions/answers on what is visibly present. Never disclose the scene in the covered title or alt text. The app checks for updates on entry and every five minutes while the scene is visible.
- `app/games/*.html` and `app/data/games.json`: self-contained GMorning games and their search metadata.
- Retired game URLs `app/games/job-detective.html` and `app/games/job-detective-tablica.html` contain only redirects to `../#gry`. Keep these retired URLs out of `games.json`; the redirect pages prevent old bookmarks from opening the removed games.
- `app/assets/game-previews/*.jpg`: real screenshots of the corresponding games, captured in a fresh browser without teacher or pupil data. Each game catalog entry has a local `thumbnail` path, descriptive Polish `thumbnailAlt`, and the image's actual `thumbnailWidth` / `thumbnailHeight`. Update the screenshot when changing a game's appearance; preserve the full game frame. The Games and search cards show these images and open an enlarged preview.
- `app/games/e8-challenge.html`: standalone, offline-capable E8 team challenge for grades 7–8 with 30 original tasks, explanations and teacher-controlled scoring; local progress uses `gmorning.e8-challenge.v1`.

## Latest releases (#nowosci)

The newest ten public materials and games are selected at runtime in `app/studio.js` from `app/data/catalog.json` and `app/data/games.json`. Set `addedAt` once for a new entry (ISO 8601 UTC timestamp at first publication in the Toolbox). Keep this value on corrections, preview updates and reordering. Existing timestamps come from the first catalogue commit containing each ID. For equal times games follow source order, materials reverse source order. The legacy fallback is the record's snapshotDate, then the source updatedAt. A game and a PDF with the same ID are distinct publications. Test the home shortcut, desktop and mobile menus, and the ten dated links after adding materials. No separate list or scheduled job is required.

## PDF download counters

`app/downloads.js` adds a shared `Pobrano` count below direct PDF links in the catalogue, search and latest items; `app/downloads.css` styles the row. `GMorningDownloads.attach(link, container)` only accepts same-origin files under `/downloads/`. Counts start on 13 December 2026 and measure clicks in the Toolbox, not completed downloads, unique people or visits to a PDF's direct URL.

The existing CountAPI service stores one counter per stable PDF filename, prefixed with `gmorning_toolbox_srv_dca3j48m7kps739tnufg_downloads_v1_`. Preserve filenames to preserve counts. Read with GET; only a trusted download click sends a non-blocking POST hit. Repeated activation within 1.5 seconds is ignored. Never increment on rendering, retry an uncertain hit or seed historical counts. Test hit operations only with a clearly separate test key. A missing key displays 0; a failed/invalid response displays an em dash. Statistics never prevent the native PDF download. Only the production hostname contacts the API; no pupil or teacher records are sent.

## Personal information

Classes, calendar, whiteboard, saved worksheets, reward history and activity plan are saved only in the current browser's localStorage. There are no teacher accounts or cloud synchronization. Class/calendar/worksheet JSON exports allow manual backups and transfer. Never upload pupil lists or calendar notes to this repository. Preserve stable IDs on imports so calendar-class links survive transfer.

## Updating and verifying

1. Read the current `main` head and relevant files before changing them.
2. Keep the existing application and personal storage schemas. Update related search data when adding a game or material.
3. Check JavaScript syntax, JSON parsing, IDs and local asset paths. Check answers, age suitability and unit/source mapping for educational content.
4. Commit related changes atomically, retaining the current tree. Use an expected branch head to avoid overwriting concurrent edits. Inspect any conflicting head before retrying.
5. Trigger a Render deploy only when auto-deploy remains disabled. Wait for `live`, verify its commit, then check the public page and changed tool. A successful commit alone does not publish the site.
6. Describe actual results and failures honestly. Do not label scheduled future content as already refreshed.

PDF export uses the browser print dialog (`Zapisz jako PDF`). Answer keys and teacher controls are omitted from learner printouts. Sound requires a prior user click; silent/muted devices cannot be overridden.

The December 2026 initial content snapshot contains 98 catalog links (12 marked free), 104 speaking cards, 25 mapped units, 5 standalone games and 3 live worksheet templates. These counts will change as the owner adds material.


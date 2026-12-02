# Pixel Blade — Multiplayer Arena

Browser-based Three.js fantasy action RPG. This migration extracts the existing inline code into folders while preserving original script order and gameplay logic.

## Local testing

Serve the repository over HTTP (not `file://`), e.g. `python -m http.server 8000`, then open `http://localhost:8000`.

## Structure

- `index.html`: markup and ordered script/style entry points.
- `css/game.css`: all original CSS blocks, concatenated in their original cascade order.
- `js/vendor/three.bundle.js`: original bundled Three.js build.
- `js/core.js`: original main game, classes, combat and multiplayer code.
- `js/effects/spell-vfx.js`: spell VFX and procedural audio extension.
- `js/world/living-world.js`: kingdoms, NPCs, quests and profiles.
- `js/systems/graphics-manager.js`: graphics quality manager.
- `js/systems/respawn-picker.js`: multiplayer respawn/class picker.
- `manifest.json`, `sw.js`, `js/pwa-register.js`: PWA metadata and offline shell.
- `assets/`: future audio, models, textures and icons.
- `docs/`: architecture and changelog.

## Compatibility decision

The extracted files deliberately remain **classic scripts**, not ES modules. The original game shares global Three.js objects, functions and lexical declarations, and later scripts wrap earlier functions. Keeping classic script semantics and the exact original execution order avoids a risky rewrite. New isolated systems can use ES modules once their interfaces are defined.

PeerJS remains on its original pinned CDN URL. Solo play does not depend on PeerJS; online rooms require network access.

When changing the offline shell, bump `CACHE_NAME` in `sw.js` to ensure installed clients receive updated files.

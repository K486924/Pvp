# Architecture

## Runtime order

1. `js/vendor/three.bundle.js` establishes the global `THREE`.
2. PeerJS 1.5.4 loads from the existing pinned CDN URL.
3. `js/core.js` initializes the game and shared globals.
4. `js/effects/spell-vfx.js` installs spell VFX/procedural audio extensions.
5. `js/world/living-world.js` installs kingdom, NPC, quest and profile extensions.
6. `js/systems/graphics-manager.js` installs graphics controls.
7. `js/systems/respawn-picker.js` installs multiplayer respawn selection.

The order mirrors the original HTML. Do not add `type="module"`, `async` or `defer` to these scripts without auditing dependencies.

## Migration strategy

The original ~980 KB HTML contained a tightly coupled main game plus extension scripts that wrap/replace functions. This first pass extracts those exact blocks without rewriting their internals. Future subsystem extraction should be incremental, with explicit dependency boundaries and gameplay testing.

## Test checklist

- [ ] Menu and game startup
- [ ] Solo combat and all classes
- [ ] Mage and Necromancer spells
- [ ] Multiplayer create/join and synchronization
- [ ] NPC dialogue, quests and kingdom events
- [ ] Respawn class picker
- [ ] Mobile touch controls and graphics settings
- [ ] PWA installation and offline reload after first successful load

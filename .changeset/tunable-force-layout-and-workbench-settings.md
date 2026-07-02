---
'graph-grammar-react': minor
---

Add tunable force-layout controls and a serialisable workbench-settings file.

The force simulation's repulsion is now a runtime knob: a new **Layout** section in the left rail exposes Repulsion (charge), Link distance, and Collision radius sliders, so dense diagrams can be spread out without code changes. The force layout applies tuning live (`ForceLayout.setForceParams`), and a layout swap inherits the current tuning.

Also adds **per-label colour overrides**: node colours are normally a hash of the label, which can collide so two distinct labels look identical. Each swatch in the Stats legend is now a colour picker — pick a colour to recolour every node with that label, with a one-click reset back to the automatic colour. Overrides only replace the fallback label colour, so an app-supplied `nodeStyle` resolver's explicit fills still win.

These plus the existing display toggles (engine, labels, match preview, reflow, respread) are now first-class **workbench settings** on `AppState`: they live outside undo/redo, auto-persist to `localStorage` so adjustments stick across reloads, and serialise to a portable JSON file via **File ▸ Export / Import / Reset settings**. New public API: `WorkbenchSettings` (incl. `labelColors`), `ForceParams`, `defaultSettings`, `clampSettings`, `mergeSettings`, `serializeSettings`, `parseSettings`, `FORCE_BOUNDS`, the `LayoutSettings` component, and the `settings` AppState event with `setSettings` / `resetSettings` / `importSettings` / `exportSettings`. Imported values are clamped/sanitised (force ranges, valid hex colours only), and parsing tolerates partial / hand-edited JSON.

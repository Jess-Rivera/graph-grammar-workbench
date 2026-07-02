---
'graph-grammar-react': minor
---

Toggle label visibility straight from the Stats legend.

Each chip in the Stats legend is now a switch: click the chip body to hide or show every node with that label, with the hidden ones dimmed and struck through. The colour swatch stays a separate control, so picking a colour never flips visibility.

The legend and the graph filter popover now share one hidden-label set, so toggling in either place keeps the other in sync. That set moved into the (persisted, serialisable) workbench settings — `WorkbenchSettings` gains `hiddenNodes` / `hiddenEdges` (label-name arrays), the renderer self-applies them off the `settings` event, and they survive reloads and round-trip through settings export/import (sanitised on the way in).

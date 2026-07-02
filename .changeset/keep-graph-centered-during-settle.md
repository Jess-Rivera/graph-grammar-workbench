---
'graph-grammar-react': patch
---

Keep the graph framed within the viewport while a reheated layout settles, instead of only re-fitting once it comes to rest. Flipping between seeded batch runs (or loading a new graph) now stays centred the whole time the force layout spreads the nodes out, rather than briefly showing an off-centre or clipped graph mid-settle. Manual pan/zoom still cancels the auto-fit as before.

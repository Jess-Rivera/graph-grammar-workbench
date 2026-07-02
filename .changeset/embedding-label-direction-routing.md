---
'graph-grammar': minor
---

Embedding: a deleted node may now carry multiple embedding rules, selected per dangling edge by `edgeLabelFilter` and a new `directionFilter` (`'incoming' | 'outgoing'`). This lets one node route its boundary edges to different RHS targets by label and orientation (e.g. reconnecting a chain's incoming vs. outgoing edges to the correct endpoints). Fully backward compatible: a single embedding rule behaves exactly as before.

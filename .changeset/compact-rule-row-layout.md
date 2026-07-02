---
'graph-grammar-react': patch
---

Make rule rows more compact. Row actions (drag handle, duplicate, delete) now float as a hover-revealed cluster at the top-right instead of taking a dedicated row, and the LHS/RHS size chips are combined into a single `1n/0e → 2n/1e` chip so the meta no longer wraps in the narrow rail. This shortens each rule row by roughly a quarter without losing any information or controls.

---
'graph-grammar-react': patch
---

Fix "Add grammars…" replacing the active grammar instead of composing onto it. A grammar loaded outside the module system (from the Examples menu, a single import, or the initial grammar) is now seeded as the primary module on the first add, so subsequent additive loads keep it and union their rules over its start axiom. Backed by seeding logic in `AppState.addGrammarModule`.

---
'graph-grammar-react': minor
---

Add drag-to-reorder across the workbench. Modules in the Modules sidebar can be dragged to reorder them (changing which one is primary and supplies the start axiom, and the rule composition order); rule-group sections in the Rules panel can be dragged to move all of their rules together; and individual rule rows can be dragged to reorder within the list, replacing the old ▲▼ buttons. Backed by new `AppState.reorderModules` / `AppState.reorderRuleGroups` / `AppState.reorderRules`.

# CLAUDE.md, this fork

Start every session by reading `working/HANDOFF.md`: what this fork is for, what Jess is building, and the open items.
Rewrite that file at the end of a session.

- Fork only: nothing goes upstream to Kiberon. Never touch the Rust port (`packages/graph-grammar-native`).
- Build what Jess asks directly; no plan-then-approve step here.
- See Jess's live workspace in `working/live.grammar.json` and `working/live.graph.json`, and their last script runs in `working/live.generated.json` and `working/live.populated.json` (written by the dev server).
- No em-dashes in prose.
- Commit messages carry no "Co-Authored-By" line and no AI signature.

## Jess's coding level, and how much help to give

From a 10-question quiz answered from memory on 2026-12-23, plus the 2026-12-22 sessions. Update it as gaps close.

- **Planning: strong.** Knows what the code should do and can write it as pseudocode. Small slips in the details.
- **Reading: good.** Follows `filter`, `find`, `?.` and `??`.
- **Simple loops, ifs, setting props, arrow functions: good.** Can write these from memory.
- **Loops inside loops, and small functions that take an input: good.** Written in `generate.js` on 2026-12-23.
- **Adapting their own code: strong.** Sometimes copies a line that does not belong.
- **Knows the idea, cannot type it from memory:** `sort`, and building a table with changing keys (`table[key]`).
- **Gaps:**
  - `const a = team[0]` is the same object, not a copy; `{ ...team[0] }` copies.
  - `filter` gives a list, `find` gives one item.
  - `for...of` walks a list; `Object.keys` is for tables.
  - A `let` inside a loop restarts every time. Gets this right when writing, missed it when reading.

How to help with `working/generate.js` and `working/populate.js`:

- Jess writes it. Never edit it without a clear yes.
- List the whole feature as numbered pieces first, then name the function of theirs to copy from for each one.
- Words only for anything they can already write. One example line for new syntax, or a skeleton with TODOs when several new things come at once.
- Then work through one small piece at a time: what it is for, a real example from their map, then the code step. Several pieces at once lost them.
- Only point to code that is in the saved file now, and prefer their real names over made-up ones in examples.
- Let Jess plan first, then check the plan by tracing real values.
- When a gap comes up, say why in a sentence; do not just fix it.
- "Too much" or "too little" moves the help one step, not to the other extreme.
- Never ask Jess to grade themselves. Judge from the saved code.

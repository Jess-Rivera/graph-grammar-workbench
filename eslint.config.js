import neostandard, { resolveIgnoresFromGitignore } from 'neostandard'
import reactHooks from 'eslint-plugin-react-hooks'
import prettierConfig from 'eslint-config-prettier/flat'

// House style: ESLint v9 flat config + neostandard (the `standard` lineage —
// no semicolons, 2-space indent, single quotes).
//
// DEVIATION from house default ("neostandard is the formatter, no Prettier"):
// neostandard/standard deliberately ships NO max-line-length rule and cannot reflow
// long lines, but we want a hard line-length cap. Prettier (printWidth 120, no-semi,
// single-quote — matching the standard aesthetic) is therefore added to do the wrapping
// neostandard can't. `eslint-config-prettier` turns OFF the neostandard STYLE rules that
// would fight Prettier, so Prettier owns formatting and ESLint owns code quality. The one
// style rule we keep is `@stylistic/max-len` (re-enabled below Prettier's config) as the
// explicit hard cap — Prettier auto-wraps code to satisfy it.
export default [
  // Global ignores: scratch dirs and git worktrees under .claude/ hold duplicate copies of
  // source that would otherwise be double-linted (they're git-ignored outside .gitignore, so
  // resolveIgnoresFromGitignore() doesn't catch them).
  { ignores: ['.claude/**'] },
  ...neostandard({
    // Lint .ts/.tsx/.d.ts in addition to JS; JSX rules are on by default.
    ts: true,
    // Reuse .gitignore so build output (dist/, .astro/, _site/) is skipped.
    ignores: resolveIgnoresFromGitignore(),
  }),
  // React Hooks rules for the editor package's components.
  {
    files: ['**/*.{jsx,tsx}'],
    plugins: { 'react-hooks': reactHooks },
    rules: {
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'warn',
    },
  },
  // Turn off the neostandard STYLE rules that conflict with Prettier (Prettier now owns
  // formatting — indentation, quotes, commas, spacing, line wrapping). Must come AFTER
  // neostandard so it wins; the max-len cap below is re-enabled AFTER it.
  prettierConfig,
  // The hard line-length cap, as a lint-level backstop to Prettier's printWidth. Strings,
  // template literals, comments, URLs and regex literals are EXEMPT: Prettier reflows all the
  // *structural* density (objects, args, arrays) under 120, but it will not break an unbreakable
  // long string/comment — and forcing those to wrap (string `+` concatenation) reads worse than
  // a slightly-long prose line. So this rule fails on over-long CODE structure (which should not
  // happen post-Prettier); `prettier --check` is the real formatter gate in CI.
  {
    rules: {
      '@stylistic/max-len': [
        'error',
        {
          code: 120,
          tabWidth: 2,
          ignoreComments: true,
          ignoreUrls: true,
          ignoreStrings: true,
          ignoreTemplateLiterals: true,
          ignoreRegExpLiterals: true,
        },
      ],
    },
  },
]

# GOZI engineering workflow

- Resume from git status, the latest checkpoint, relevant documentation and focused tests. Compare with remote main before pushing. Preserve existing edits and history.
- Treat owner UAT findings as acceptance cases. Reproduce the issue before editing. Reuse the existing Graphite components, analytical contracts, SQLite and rendering adapters. Keep changes local to the affected features.
- Preserve observation cutoffs, common sessions, missing values, sample sizes and uncertainty. Check numerical changes with deterministic fixtures. Separate historical descriptions from performance claims.
- Keep Personal data and exports outside Git. Test Personal only on loopback with isolated profiles. Capture only explicitly synthetic screens. Verify the public artifact allowlist.
- Run focused browser checks, build, regressions and parity checks appropriate to risk. Inspect the staged diff. Verify publication using the deployed revision and live navigation check.
- Record tested behavior, blockers and the next reproducible step. Avoid repeated setup, broad research, unrelated dependencies and product scope expansion.

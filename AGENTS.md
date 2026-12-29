# Agent instructions

- English: code, identifiers, comments, commits, docs.
- Read: this file, `PROGRESS.md`, `PROBLEMS.md`, `FILE_MAP.md`, relevant roadmap/design/architecture/requirements sections. Use requirement IDs. Inspect dependencies + tests before editing; open implementation files only as needed.
- Preserve architecture, typed interfaces, ownership. No large frameworks, unrelated rewrites, public-contract changes without recorded decision.
- One scoped task, measurable acceptance. Parallel agents: disjoint paths or coordinate shared contracts first. Never overwrite uncommitted work.
- Main game stays runnable; features integrate into main world. Small fixtures OK; separate playable test worlds only if justified.
- Measured performance, correct behavior, stable tile boundaries, clean resource ownership. Never trade gameplay correctness for FPS silently.
- Original/properly licensed assets only; verify redistribution rights. No proprietary GTA assets.
- Run relevant tests/typecheck/build; report actual results + anything not run. Log blockers; never invent success.
- Docs terse. Roadmap = queue/status; architecture/editor = current contracts; progress = recent outcomes; problems = live blockers/baselines; decisions/requirements = stable IDs. Avoid duplicate logs. Compress completed history with immutable Git links; keep constraints and open acceptance.
- Update `PROGRESS.md` (done + next), `PROBLEMS.md` (unresolved), `FILE_MAP.md` (added/renamed/repurposed; descriptions exactly four English words). Update requirements/decisions on approved changes.
- Never drop requirements silently. Flag conflicts/undefined choices; consequential changes need owner approval. `ORIGINAL_NOTES.txt` unchanged.
- Done = acceptance met, tests recorded, no known unintended regression, docs current, reviewable diff. State tool/execution limits explicitly.

## Sequential feature workflow (mandatory)
1. Read PROGRESS, PROBLEMS, FEATURE_ROADMAP, relevant design/architecture/requirements; FILE_MAP before implementation files.
2. First pending eligible feature, queue order. Blocked: explain, ask before reordering. Present ID/scope/dependencies/paths/tests; wait for owner approval before editing. Direct owner instruction to implement that feature = approval.
3. Mark in progress; approved scope only; tests/typecheck/build + main-world checks; record actual results.
4. Mark [x] only after acceptance passes; else pending/in progress/blocked + problem logged. Update PROGRESS/PROBLEMS/FILE_MAP; retain completed rows + IDs. Stop; report next feature, do not start without approval.
5. New features: new permanent IDs + placement/dependency rationale. No silent scope changes or overwriting others' work. Git history = durable evidence.

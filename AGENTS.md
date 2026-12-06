# Agent instructions

Use English for code, identifiers, comments, commits and documentation. Read this file, then `PROGRESS.md`, `PROBLEMS.md`, `FILE_MAP.md` and the relevant phase and architecture sections. Use the requirements IDs to maintain traceability. Read only relevant implementation files after consulting the index, but inspect dependencies and tests before editing.

- Preserve the existing architecture, typed interfaces and ownership boundaries. Do not add large frameworks, rewrite unrelated systems or change public contracts without a recorded decision.
- Work on one scoped task with measurable acceptance criteria. Parallel agents must own disjoint paths or coordinate shared contracts first. Never overwrite another agent's uncommitted changes.
- Keep the main game runnable; integrate features into the main world. Small automated fixtures are allowed; avoid separate playable test worlds unless explicitly justified.
- Favor measured performance, correct behavior, stable tile boundaries and clean resource ownership. Never silently trade gameplay correctness for FPS.
- Use original or properly licensed assets; verify redistribution permission before committing third-party content. Do not copy proprietary GTA assets.
- Run relevant tests, typecheck and build; report actual results and anything not run. If a blocker remains, log it rather than inventing success.
- Update `PROGRESS.md` with the latest completed work and next step, `PROBLEMS.md` with unresolved issues, and `FILE_MAP.md` for added/renamed/repurposed files. Keep file descriptions to four English words. Update requirements/decisions when approved changes occur.
- Do not silently drop requirements. Flag conflicting or undefined design choices and request owner approval for consequential changes. Keep `ORIGINAL_NOTES.txt` unchanged.
- Definition of done: scoped acceptance criteria met, tests recorded, no known unintended regression, docs current, and reviewable diff. If tools or execution are unavailable, explicitly state limitations.

## Sequential feature workflow (mandatory)
1. Read PROGRESS.md, PROBLEMS.md, FEATURE_ROADMAP.md and relevant design/architecture/requirements; consult FILE_MAP.md before opening implementation files.
2. Select first pending eligible feature in queue order. If blocked, explain and ask before reordering. Present ID, scope, dependencies, expected paths and tests; wait for explicit owner approval before editing. A direct owner instruction to implement that identified feature counts as approval.
3. Mark in progress, implement only approved scope, run relevant tests/typecheck/build and main-world checks. Record actual results; do not invent evidence.
4. Mark [x] only after acceptance checks pass; otherwise leave pending/in progress or blocked and record problem. Update PROGRESS.md, PROBLEMS.md and FILE_MAP.md; retain completed rows and IDs. Stop and report next proposed feature rather than starting it without approval.
5. New features receive new permanent IDs and an explicit placement/dependency rationale. Do not silently change approved scope or overwrite another agent's work. Use Git history for durable evidence.

# Git

## Commit line

- `type(scope): description`, per Conventional Commits.
- Types: `feat`, `fix`, `refactor`, `docs`, `test`, `chore`. `test` is for changes to `tests/` alone; a behavior change and its test go in one `feat` or `fix`.
- Scope names the area changed:
  - docs: the `docs/` subfolder (`decisions`); files directly in `docs/` take none;
  - code: the folder under `src/lib/` (`model`, `storage`, `state`, `ui`, `effects`, `capture`), or `components`, `newtab`, `background`;
  - `claude` for `.claude/`.
  - Root files, and changes spanning several areas, take no scope.
- Description in English, imperative, lowercase, no terminal period.
- `!` marks a change that breaks existing data, e.g. a backup format older Tabula versions cannot read.
- No trailer or co-author line.

## Commit body

1–2 sentences on what changed beyond the line.

## Workflow

- Work goes straight to `main`; no branches.
- One logical change per commit. A first version is enough; the work need not be complete.
- Before every commit: `bun run format && bun run check`.
- Claude commits each agreed, finished change and pushes to `origin` when a piece of work is done, without asking.
- Never commit real personal data. The owner's real links live outside the repo.

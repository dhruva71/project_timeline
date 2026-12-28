# Project Status

- **Generated:** 2026-12-28 12:59:14 IST (UTC+05:30)
- **Model:** Claude Sonnet 5.6 (`claude-sonnet-5-6`), via Claude Code

## Summary

**Timeline** is a collaborative task board app with a Gantt chart, built with React (Vite), Node (Express) and SQLite (`node:sqlite`). The initial working version is committed. Its features are in place according to the README and source, but the app was not run for this report.

## Repository

| Item | State |
|---|---|
| Branch | `master` (the only local branch; no `main`) |
| Remote | None configured |
| Last commit | `1671591` "Initial working version" (2026-12-19) |
| Working tree | Clean before this file was added |
| Source size | About 1,400 lines across `server/` and `client/src/` |

## Features (from README and source)

- User registration and login (JWT, bcrypt password hashes)
- Boards shared by email, with owner, editor and viewer roles
- Tasks with dates, status, categories and drag-to-reprioritise
- Gantt chart with drag to move or resize, Day/Week/Month scales and zoom
- Category colours
- Standalone HTML report export
- Auto-refresh every 5 seconds

## Checks

| Check | Result |
|---|---|
| Server syntax (`node --check`) | Pass (3 files) |
| Installed dependencies (`npm ls`) | Top-level packages listed with no errors |
| Client build | `client/dist` dated 2026-12-19; no client source file is newer |
| `TODO` / `FIXME` markers | None in `server/` or `client/src/` |
| Automated tests | None in the repository |
| Lint and CI | No configuration tracked |
| App run, fresh build, `npm audit` | Not done |

## Gaps and risks

1. **No tests.** Permission checks, date validation and task reordering are good first targets.
2. **No remote.** No off-machine copy of the repository is configured.
3. **No login rate limiting** in `server/index.js`, so passwords can be guessed repeatedly if the app is exposed.
4. **Tokens accepted in the URL.** The `auth` function in `server/index.js` accepts `?token=`, which can end up in logs or browser history. The client's report download does not appear to need it.

## Environment notes

- Node 22.5 or later is required. Node v24.11.1 is installed through nvm, but `node` and `npm` were not on the `PATH` of the non-interactive shell used here.
- Data is stored in `server/data/` (ignored by git). Set `JWT_SECRET` in production.

## Suggested next steps

1. Add a remote and push.
2. Add API tests for authentication and board permissions.
3. Remove the `?token=` fallback and add login rate limiting.

# Project guidelines

For the recorded OpenCode, MCP and local development setup, see [docs/opencode-setup.md](docs/opencode-setup.md).

Project requirements: [semester-project.md](docs/semester-project.md). Grading criteria: [rating matrix](docs/BIF5-SWEN3_RatingMatrix.xlsx).

- Keep changes minimal; no unrelated refactoring, features or new frameworks.
- Reuse existing patterns and libraries. Backend/API/workers live in `src/`, backend tests in `tests/`, the web app in `frontend/`, and the Expo app in `mobile/`.
- Never commit real credentials, API keys, `.env`, generated native projects or build outputs. Mock external AI services in automated tests.
- Do not overwrite unrelated work. Do not commit, push or merge unless the user asks.

## Verification

From the repository root, run the relevant checks in PowerShell:

```powershell
.\scripts\check.ps1 -Scope backend
.\scripts\check.ps1 -Scope frontend
.\scripts\check.ps1 -Scope mobile
```

- For changes across multiple applications, use `-Scope all` (also the default).
- Add `-Install` for a fresh checkout or changed npm dependencies; this runs `npm ci` in the selected JavaScript applications. Do not share `node_modules` between Windows and WSL.
- Add `-Docker` when container/build configuration changes. This validates Compose and builds images, but does not start services or delete volumes.
- Use .NET 10 and Node.js 24 LTS. Windows PowerShell 5.1 is supported; the script uses `npm.cmd` on Windows.
- For mobile UI/authentication changes, also verify the affected flow on a running emulator with `npm.cmd run android` in `mobile/`. The check script does not launch an emulator or prove a native APK works.
- Use the existing integration/smoke tests when a task changes cross-service behavior. Do not run paid Gemini calls just to pass routine checks.

Before reporting completion, state what passed and what was not tested. Never describe a mocked test or a JavaScript bundle as a successful device/end-to-end test.

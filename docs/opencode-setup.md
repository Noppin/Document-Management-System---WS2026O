# OpenCode development setup

Recorded during DMS-79/DMS-80 on 2026-11-30. This is a sanitized setup description,
not an export of personal configuration or a guarantee that every connector is authenticated.

## Agent and harness

- **OpenCode:** CLI version `v2.2.5` observed in the WSL environment.
- **Model used for this work:** GPT-6.1 Sol, `openai/gpt-6.1-sol`. This does not assert a global default for other sessions.
- **Working rules:** [`AGENTS.md`](../AGENTS.md).
- **Checks:** [`scripts/check.ps1`](../scripts/check.ps1), wrapping existing builds and tests. No additional agent framework or orchestration.

## MCP inventory

These connectors were exposed to this coding session. Availability of a tool is
not proof that its underlying account is connected.

| Server | Purpose | Usage in this project |
| --- | --- | --- |
| `atlassian` | Jira and Confluence | Verified: read DMS tickets and updated the DMS-80 description through the existing Atlassian connection. |
| `composio` | Connector discovery and access to supported apps | Discovery was used; Jira work then used the existing direct Atlassian connection. Individual app connections are separate and are not assumed here. |

Git commits and pushes used **local Git over SSH**, not a GitHub MCP. OpenCode's
file, shell and session-management tools are separate from these external connectors.

Check your own current connections with `opencode mcp list` or `/mcps` in OpenCode.
The session inventory above was not confirmed by the separate CLI listing during
documentation, so do not treat it as a ready-to-import MCP configuration. If a
server needs OAuth sign-in, use `/mcps`; keep authentication outside the repository.

## Local environment

- Windows host with Docker Desktop; the coding session runs in Linux/WSL against the checkout on the Windows drive.
- Run Android builds and the emulator from **Windows**, using Windows PowerShell 5.1 and Windows Node/npm, not WSL Node.
- Project tooling: **.NET 10** and **Node.js 24 LTS** recommended. The recorded Windows device test also succeeded with Node `26.13.1` and JDK 17.
- Mobile: Android Studio SDK/emulator, JDK 17; tested on a Pixel 8 AVD with Android 17 / API 37 (`x86_64`).
- Default Windows SDK location: `%LOCALAPPDATA%\Android\Sdk`; `ANDROID_HOME` points there. Machine-specific `local.properties` remains ignored.
- Do not share `node_modules` between Windows and WSL. Run `npm.cmd ci` from Windows when switching to Windows tooling.
- The mobile launcher handles long Windows build paths with its own short native build cache. Source files remain in the checkout.

See [`mobile/README.md`](../mobile/README.md) for installation, emulator networking,
the opt-in mobile Docker Compose configuration and Keycloak setup. The mobile
Compose override uses MinIO console port **9002**, leaving older environments on 9001 untouched.

## Verification workflow

From the repository root in PowerShell:

```powershell
.\scripts\check.ps1 -Scope mobile
.\scripts\check.ps1 -Scope frontend
.\scripts\check.ps1 -Scope backend
```

Use `-Scope all` for all three applications, `-Install` to run `npm ci`, and
`-Docker` to validate Compose and build images. The script does not start services,
launch an emulator or prove a native/end-to-end flow. Report those checks separately.

## Configuration and secrets

Personal OpenCode settings, MCP endpoints/launch commands and credentials remain
locally managed. This documentation does not add, replace or enable servers.
Never commit OAuth tokens, API keys, account exports, `.env` files or private
configuration. If shared configuration is needed later, add only reviewed,
sanitized settings with environment-variable references; each developer authenticates locally.

OpenCode V2 references: [configuration](https://opencode.ai/v2/docs/config) and
[MCP servers](https://opencode.ai/v2/docs/mcp-servers).

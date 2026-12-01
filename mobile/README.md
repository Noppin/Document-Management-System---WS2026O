# DMS Mobile — DMS-79

React Native / Expo SDK 58 application for Android and iOS. This ticket covers
the mobile foundation: browser-based Keycloak login/logout, secure session
storage and renewal, document list/detail screens, navigation and REST access.
**DMS-80** adds the minimal AI-summary display described below; mobile upload,
download, deletion, Collections and search are outside this scope. Final
cross-service end-to-end testing belongs to **DMS-81**.

## Prerequisites

- Node.js 24 LTS, npm (use the same Node version for installation and builds).
- The backend stack running through Docker Compose.
- Android: Android Studio, an emulator, Android SDK and JDK 17. A physical
  Android phone with USB debugging is also supported.
- iOS: macOS, Xcode and an iOS simulator/device. iOS builds cannot run on Windows.

Use a **development build**, not Expo Go: OAuth requires this application's
registered `dms-mobile://oauth/callback` scheme. No Expo account or paid build
service is required for a local Android build.

## 1. Configure reachable server addresses

From `mobile/`:

```powershell
npm.cmd ci
Copy-Item .env.example .env
```

Use `npm.cmd`, not `npm`: on a default Windows setup the execution policy
blocks `npm.ps1`. To use plain `npm`, run
`Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` once. In Git Bash or WSL
use `npm ci` and `cp .env.example .env`.

| Target | API URL | Keycloak URL |
| --- | --- | --- |
| Android Studio emulator | `http://10.0.2.2/api` | `http://10.0.2.2:8180` |
| Physical phone | `http://<computer-LAN-IP>/api` | `http://<computer-LAN-IP>:8180` |
| iOS simulator | `http://localhost/api` | `http://localhost:8180` |

The phone and computer must share a network. Allow ports 80, 8180 and Metro's
8081 through the local firewall on private networks only. `localhost` on a phone
means the phone itself, not the server. Inside WSL2, run the Android tooling and
Metro from Windows if the emulator/SDK are installed on Windows; do not mix
Linux and Windows `node_modules`. For LAN access use the Windows host's LAN IP.

If Gradle reports **SDK location not found** on Windows, set the SDK location
after installing Android Studio (the default location is shown here):

```powershell
$env:ANDROID_HOME = "$env:LOCALAPPDATA\Android\Sdk"
[Environment]::SetEnvironmentVariable('ANDROID_HOME', $env:ANDROID_HOME, 'User')
```

Reopen other PowerShell windows afterwards. Alternatively put
`sdk.dir=C:/Users/<your-user>/AppData/Local/Android/Sdk` in
`mobile/android/local.properties`. This machine-specific file is intentionally
ignored along with the generated native project. Use Windows Node/npm for a
Windows emulator; if dependencies were previously installed under WSL, run
`npm.cmd ci` from Windows before building.

All `EXPO_PUBLIC_*` values are public application configuration, **not secrets**.
There is no mobile OAuth client secret. Never put API keys or service tokens here.

## 2. Start Keycloak with the same public hostname

From the repository root (Android emulator defaults):

```sh
docker compose -f docker-compose.yml -f docker-compose.mobile.yml up -d --build
```

For a phone, set the public hostname to the **same** URL as
`EXPO_PUBLIC_KEYCLOAK_URL` before running Compose:

```sh
export DMS_MOBILE_KEYCLOAK_URL=http://192.168.1.50:8180
docker compose -f docker-compose.yml -f docker-compose.mobile.yml up -d --build
```

PowerShell: `$env:DMS_MOBILE_KEYCLOAK_URL = 'http://192.168.1.50:8180'`.
For the iOS simulator use `http://localhost:8180` instead. This affects the
shared development Keycloak issuer; do not switch it while teammates use the
same running instance. Use the same public address when accessing its web login.
The normal localhost configuration is unchanged without this override file.

The mobile override exposes the MinIO console at `http://localhost:9002` to
avoid conflicts with older sprint environments on port 9001. Override
`DMS_MOBILE_MINIO_CONSOLE_PORT` if needed. The API still uses MinIO's internal
port 9000. Docker Compose 2.24.4+ is required for the port-list override.

The API continues to discover signing keys through `http://keycloak:8080`
inside Docker. Keycloak advertises the configured public issuer, matching the
mobile token. The app calls nginx at `/api/documents`; nginx removes `/api`
before forwarding to the API's `/documents` route. No additional API port or
browser CORS changes are needed for a native app.

### Existing Keycloak realm

`keycloak/realm-export.json` now includes public client **dms-mobile** with:

- Authorization Code flow, mandatory PKCE S256; implicit/password grants disabled.
- Valid redirect URI and post-logout redirect URI: `dms-mobile://oauth/callback`.
- Access-token audience mapper: `api`.

Keycloak's startup import **does not update an existing realm**. If this realm
already exists, add the client via the Keycloak Admin Console → realm `dms` →
Clients → Import client, using the `dms-mobile` object from the realm export
(save that object as a temporary JSON file outside the repo), or enter the above
settings manually. Client authentication must be OFF. Do not delete the realm
or volumes to update a client. Fresh instances import the client automatically.

Development login: `alice` / `password` (existing realm fixture). These are local
demo credentials only. Keep Keycloak and all default-password services off the
public Internet.

## 3. Build and run

Start an Android emulator in Android Studio first. From `mobile/`:

```powershell
npm.cmd run android
```

This generates the ignored native `android/` directory, installs the development
build on the emulator/device and starts Metro. To resume development with the
installed build later:

On Windows, `npm.cmd run android` also detects the default Android SDK directory.
For deeply nested checkouts, it synchronizes a dedicated native build cache at
`C:\dms-build-<hash>` (on the checkout's drive, one per checkout) to avoid CMake/Ninja path-length failures
(`build.ninja still dirty after 100 tries`). Gradle resolves SUBST/junction paths
back to the long path, so a physical build cache is necessary. Only this marked
cache directory is mirrored; original files stay untouched. Metro serves the
original checkout, so live editing still works. The helper builds a debug APK
for x86_64 emulators and arm64 phones. Source/native configuration changes are
synchronized on the next `npm.cmd run android`.
The helper also limits generated C++ object paths through a Gradle init script.
If the drive root is not writable, set `DMS_ANDROID_BUILD_DIR` to another **very
short**, writable path before starting. Never point it at an existing work folder:
the helper only accepts its own marker-protected build cache.

```powershell
npm.cmd start
```

For a USB-connected phone, `adb devices` should show an authorized device;
select that target with `npx expo run:android --device`. For iOS on macOS use
`npm run ios`. When changing `.env`, restart Metro with
`npx expo start --dev-client --clear`. Native scheme/plugin changes require
rebuilding with `npm.cmd run android` or `npm run ios`.

The native config permits **HTTP for local development**. For a production
build, use HTTPS endpoints, remove Android's `usesCleartextTraffic` override and
iOS's `NSAllowsArbitraryLoads` setting. Configure appropriate production
Keycloak redirect URIs; do not ship the development realm/passwords.

## Verification

### AI summaries (DMS-80)

Open a document to see its `aiSummary` from the existing document API. If it is
missing, null or blank, the card displays a clear unavailable hint. **Refresh
document** reloads both metadata and the summary after background processing.
No additional endpoint, dependency or GenAI processing is added to the app.
The summary-card tests inspect its stateless JSX output with native primitives
mocked; the API test verifies that the field is preserved.

DMS-80 verification (2026-11-30): TypeScript and all 32 tests passed. On the
Pixel 8 emulator, the missing-summary hint, document refresh and back navigation
were verified against the running API. That local API still predates DMS-75 and
omits `aiSummary`; use the current `dev` backend to receive actual summaries.
Available-summary rendering is covered by the automated card/API tests; a live
Gemini-to-mobile end-to-end run is not claimed here and belongs to DMS-81.

```powershell
npm.cmd run typecheck
npm.cmd test
npx expo install --check
npx expo-doctor
npm.cmd run export:android
```

The export checks Metro bundling, not installation on an actual device. Unit
tests cover bearer authorization, endpoint paths, 401/404/server/network errors,
request cancellation, token expiry/rotation, concurrent refreshes and logout
races. They do not contact a real Keycloak or backend.

Implementation checks (2026-11-30): TypeScript passed, all 25 unit tests passed,
Expo's 20 project checks passed, Android Metro/Hermes export succeeded and
`expo prebuild --platform android --no-install` successfully generated the native
project and OAuth scheme. The native directories and export output are ignored;
they are reproducible from the checked-in configuration and lockfile.

`npm audit` currently reports three moderate transitive findings in the chain
`expo → @expo/fingerprint → minimatch` (glob-pattern denial of service), with
no high or critical findings. This is development/fingerprinting tooling, not
the document API or OAuth implementation. No unsupported major-version override
or forced SDK downgrade was applied; recheck for an upstream fix before release.

Native device verification (2026-11-30): debug APK built successfully under
Windows/JDK 17 for x86_64 and arm64-v8a, installed and launched on the **Pixel 8
AVD, Android 17 / API 37, x86_64**. Keycloak browser login as the local demo user
Alice returned to the native app successfully; five existing documents loaded
from the real authenticated API. Opening `sample.pdf` displayed its metadata,
and the Android back button returned to the list. Metro runs against the original
checkout via localhost/ADB reverse. These checks cover installation, launch,
authentication, API connectivity and basic navigation; the additional expiry,
offline/retry and logout scenarios below are not claimed as device-tested.

### Device acceptance test (required before marking DMS-79 Done)

1. Start the full server stack and install the development build on an Android
   emulator or smartphone. Verify the app opens without a red error screen.
2. Tap **Sign in with Keycloak**. Verify login opens in the system browser and
   `alice` can log in; the redirect returns to the app.
3. Verify the document list loads. If empty, upload a PDF using the web app and
   pull down to refresh. Tap the document to open its metadata; navigate back
   using the header or Android back button.
4. Open **Account** and verify the configured API/Keycloak addresses. Restart
   the app and confirm the session restores. Leave it open past access-token
   expiry, then refresh; requests should continue via refresh tokens.
5. Stop the API temporarily and refresh: an actionable error and **Try again**
   appear. Restart the API and retry. A removed document should show a controlled
   not-found error rather than crash.
6. **Account → Sign out** clears the stored session and opens Keycloak logout.
   Protected screens must no longer be accessible via the back button. Cancel
   a subsequent login and confirm the app stays signed out.

Record device/OS, commit or working-tree state, date and pass/fail for these
steps in the ticket. A successful bundle or unit test is not a device-test proof.

### Keycloak integration check performed during implementation

The updated realm was imported into an isolated, disposable Keycloak **26.0.7**
container on localhost port 18180 (not the existing application stack). An HTTP
test exercised the real Alice login form, Authorization Code + S256 PKCE code
exchange, exact custom-scheme callback and state, `api` token audience, issuer,
refresh-token grant and end-session endpoint. All checks passed. The test
container was stopped and removed afterwards. This verifies the server-side
OAuth configuration, **not** the native browser-to-app handoff or a full mobile
API end-to-end run.

## Structure and security

- `App.tsx`: authenticated navigation (list → detail, account).
- `src/auth/`: Authorization Code + PKCE through Expo AuthSession, tokens in
  Expo SecureStore, single-flight refresh and browser logout. No passwords,
  tokens or document contents are logged.
- `src/api/`: centralized authenticated REST client; unauthorized responses clear
  the session. Tokens are never included in URLs or handed to an external viewer.
- `src/screens/`: loading/empty/error states, retry and abort-on-unmount.
- `src/config.ts`: public environment-based configuration.

## AI coding tool usage

Implemented with **OpenCode / GPT-6.1 Sol** on branch
`feature/DMS-79-mobile-app`. User instruction: implement the complete DMS-79
ticket, without committing or pushing. The AI inspected the existing API routes,
nginx proxy, frontend document DTO, Compose setup and Keycloak realm, then
generated the Expo application, PKCE session handling, native navigation,
automated tests and this setup guide. No AI provider is called by this app.
Human review and the device acceptance test above remain necessary; AI-generated
code and passing automated checks alone do not prove device compatibility.

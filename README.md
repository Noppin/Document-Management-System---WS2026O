# Document Management System

React frontend + ASP.NET Core Web API for document uploads, with PostgreSQL for
metadata and Keycloak for authentication.

Sprint-4 hardening, migration precautions and isolated integration-test commands:
[DMS-49 progress](docs/DMS-49-progress.md).

## Project management

Tickets and task tracking are managed in Jira:
<https://nipponlama.atlassian.net/jira/software/projects/DMS/boards/1>

## Smartphone application (DMS-79)

The React Native / Expo app lives in [`mobile/`](mobile/README.md). It provides
Keycloak sign-in, authenticated document browsing and native stack navigation.
See the mobile README for Android emulator/phone setup, the opt-in Compose
configuration, tests and the AI-assisted implementation record.

## Requirements

- .NET 10 SDK
- Docker (Docker Desktop running)

## Restore and build

From the repository root:

```powershell
dotnet restore DocumentManagementSystem.sln
dotnet build DocumentManagementSystem.sln
dotnet test DocumentManagementSystem.sln
```

`dotnet test` runs the unit tests of every layer. They are split by project:
`tests/DocumentManagementSystem.Application.Tests`,
`tests/DocumentManagementSystem.Persistence.Tests`,
`tests/DocumentManagementSystem.Api.Tests`,
`tests/DocumentManagementSystem.Messaging.Tests` and
`tests/DocumentManagementSystem.OcrWorker.Tests`; shared test fixtures live in
`tests/DocumentManagementSystem.TestHelpers`. The Application and Persistence
tests run against an in-memory database, the other projects use mocked
collaborators.

## Start with Docker Compose

Docker Desktop must be running. From the repository root:

```powershell
docker compose up -d --build
```

`docker compose build` on its own is the required final check before a sprint is
handed in: every container image (`api`, `ocr-worker`, `indexing-worker`, `frontend`) has to build
successfully.

This starts PostgreSQL, MinIO, RabbitMQ, Elasticsearch, Logstash, Kibana, the REST
API, the OCR worker, the indexing worker, the React frontend and Keycloak (see
[Sprint 4](#sprint-4-minio-ocr-and-elasticsearch-search)). Wait about a minute on the
first start (Keycloak imports the realm, Elasticsearch becomes healthy), then open:

```text
http://localhost/
```

nginx serves the frontend and proxies `/api/*` to the API container, so no host or
port has to be configured on the client. The `api` and `postgres` containers are
not published to the host; the local `docker-compose.override.yml` maps the API to
`http://localhost:8080` and PostgreSQL to `localhost:5433` for debugging.

Check the running services:

```powershell
docker compose ps
Invoke-WebRequest http://localhost/api/health -UseBasicParsing
```

The expected health response is `200 OK` with `{"status":"ok"}`.

The PostgreSQL container keeps the `postgres-data` volume, so uploaded documents
remain available after a restart.

Stop the containers (keeps the database volume):

```powershell
docker compose down
```

Remove the database volume as well:

```powershell
docker compose down -v
```

## Login (Keycloak)

The REST API is protected with OAuth2 / OpenID Connect; authentication is
delegated to the Keycloak service, so the user database lives in Keycloak. The
frontend logs the user in (`login-required`), stores the access token and sends it
as a `Bearer` token to the API, which validates it against the `dms` realm and the
`api` audience. The `documents` and `collections` endpoints return `401` without a
token; `GET /health` is public.

Test users:

| User    | Password   | Role        |
| ------- | ---------- | ----------- |
| `alice` | `password` | user        |
| `admin` | `admin`    | admin, user |

Keycloak admin console: <http://localhost:8180> (`admin` / `admin`). The realm and
test users are versioned in
[keycloak/realm-export.json](keycloak/realm-export.json).

### Call the API with a token

```bash
TOKEN=$(curl -s -X POST \
  http://localhost:8180/realms/dms/protocol/openid-connect/token \
  -d grant_type=password -d client_id=frontend \
  -d username=alice -d password=password | jq -r .access_token)

curl -H "Authorization: Bearer $TOKEN" http://localhost/api/documents
```

## Sprint 3: OCR pipeline

Sprint 3 adds asynchronous OCR processing. The REST API stores the uploaded
document and publishes an `DocumentUploadedMessage` to RabbitMQ; a separate
.NET worker service consumes that message and will run the OCR later.
**Sprint 3 originally stopped after queue consumption. Sprint 4 extends this worker with MinIO retrieval, Ghostscript rendering and Tesseract OCR.**

```text
POST /api/documents
        │
        ▼
DocumentService ── persist ──► PostgreSQL
        │ publish DocumentUploadedMessage
        ▼
RabbitMQ ── dms.document.ocr ──► OcrWorker (hosted service) ── log + ack
```

### Services

| Compose service | Image / build              | Purpose                                     |
| --------------- | -------------------------- | ------------------------------------------- |
| `postgres`      | `postgres:17-alpine`       | document metadata and file content          |
| `rabbitmq`      | `rabbitmq:4.1-management`  | OCR job queue with management UI            |
| `api`           | `src/DocumentManagementSystem.Api`     | REST API, publishes OCR jobs    |
| `ocr-worker`    | `src/DocumentManagementSystem.OcrWorker`| consumes OCR jobs             |
| `keycloak`      | `keycloak:26.0.7`          | OAuth2 / OIDC authorization server          |
| `frontend`      | `frontend/Dockerfile`      | nginx serving the React build               |

### Queue configuration

The publisher and the consumer read the same `RabbitMq` configuration section.

| Setting       | Environment variable (`docker-compose.yml`) | Default                |
| ------------- | ------------------------------------------- | ---------------------- |
| Host          | `RabbitMq__HostName`                        | `rabbitmq`             |
| Port          | `RabbitMq__Port`                            | `5672`                 |
| User          | `RabbitMq__UserName`                        | `dms`                  |
| Password      | `RabbitMq__Password`                        | `dms`                  |
| Queue name    | `RabbitMq__QueueName`                       | `dms.document.ocr`     |

The queue is durable and non-exclusive. The API declares the topic exchange and
publishes with publisher confirmations; the worker declares the queue, its
binding and the dead-letter exchange and queue (`dms.events.dlx`,
`dms.document.ocr.dead`).

RabbitMQ management UI: <http://localhost:15672> (`dms` / `dms`).

### Layer-specific exception handling

| Layer       | Type                       | Behaviour                                                              |
| ----------- | -------------------------- | ---------------------------------------------------------------------- |
| Messaging   | `DocumentQueueException`   | wraps any publish error, already logged by `RabbitMqDocumentQueuePublisher` |
| Application | `DocumentService`          | deletes the persisted document when publishing fails, re-throws        |
| API         | `DocumentQueueExceptionHandler` | `503 Service Unavailable` with ProblemDetails, no RabbitMQ internals leaked |
| API         | `ValidationExceptionHandler` / `ArgumentExceptionHandler` | `400 Bad Request`                          |
| Worker      | `OcrMessageProcessingException` | reject without requeue (invalid payload)                            |
| Worker      | any other exception        | log and requeue the message                                             |

### Logging locations

Every log entry carries the document ID, so a document can be traced from the
REST upload through RabbitMQ into the worker:

| What                                  | Logger / file                          | Container   |
| ------------------------------------- | -------------------------------------- | ----------- |
| Upload persisted (document id, name)  | `DocumentService`                      | `api`       |
| Queue publish and publish failure     | `RabbitMqDocumentQueuePublisher`       | `api`       |
| Rollback after a failed publish       | `DocumentService` (warning)            | `api`       |
| Queue failure answered with 503       | `DocumentQueueExceptionHandler`        | `api`       |
| Worker startup and queue connection   | `Program.cs`, `OcrQueueWorker`         | `ocr-worker`|
| Received message (document id, name)  | `OcrMessageProcessor`                  | `ocr-worker`|
| Processing failures                   | `OcrQueueWorker`                       | `ocr-worker`|

```bash
docker compose logs api ocr-worker | grep <document-id>
```

### Sprint-3 smoke test

```bash
./scripts/ocr-smoke-test.sh
```

Uploads the bundled `http/sample.pdf` through the REST API, reads the created
document ID from the response and then proves the whole pipeline: the API
published the upload event and the OCR worker consumed the message, both
matched by the document ID in the container logs. Exits non-zero on failure.

## Frontend

nginx serves the production build on port `80`. The Vite development server is not
required in production.

```bash
cd frontend
npm ci
npm run dev     # dev server on http://localhost:5173, proxies /api to :8080
npm run build   # type-check and production build into dist
npm test        # run the test suite once
```

On Windows PowerShell use `npm.cmd` instead of `npm` (the default execution
policy blocks `npm.ps1`), or allow local scripts once with
`Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`.

## Run the API locally (Swagger)

```powershell
docker compose up -d postgres keycloak
dotnet run --project src\DocumentManagementSystem.Api\DocumentManagementSystem.Api.csproj --environment Development
```

Swagger: <http://localhost:5000/swagger>.

## Endpoints

`documents`/`collections` require a Keycloak access token; `GET /health` is public.
The API applies pending EF Core migrations automatically on startup
(`Database.Migrate()`), so the PostgreSQL schema is created and kept up to date.

To try the API in Swagger, click **Authorize**, paste a Keycloak access token (see
[Call the API with a token](#call-the-api-with-a-token)) and use the endpoints.
Uploads must be non-empty PDFs with the `application/pdf` content type and a
`%PDF-` header.

## Manual API testing

- [http/paperless.http](http/paperless.http) — REST Client requests; the first
  request fetches a Keycloak token and the rest reuse it.
- `./scripts/upload-document.ps1` / `./scripts/upload-document.sh` — upload the
  bundled `http/sample.pdf` (defaults to `http://localhost/api`).
- `./scripts/ocr-smoke-test.sh` — upload the PDF and follow it through the OCR
  pipeline (see [Sprint-3 smoke test](#sprint-3-smoke-test)).

## Smoke test

```bash
./scripts/smoke-test.sh
```

Verifies the Compose setup end to end: services running, nginx serves the build,
SPA routes, protected endpoints answer `401` without and `200` with a token,
Keycloak serves the `dms` realm and PostgreSQL accepts connections. Exits non-zero
on failure.

## CI & Releases

GitHub Actions in [.github/workflows](.github/workflows):

- `ci.yml` builds and tests backend and frontend on pushes/PRs to `dev` and `main`.
- `sprint-release.yml` creates a release when a `sprint-<n>` tag is pushed. The
  tagged commit must be on `main`; GitHub then attaches the source zip.


## Sprint 4: MinIO, OCR and Elasticsearch search

Sprint 4 completes the asynchronous processing pipeline:

```text
React upload
    |
    v
REST API ---- PDF ----> MinIO
    |
    | DocumentUploadedMessage
    v
RabbitMQ (dms.document.ocr)
    |
    v
OCR worker -- fetch PDF --> MinIO
    |
    | Ghostscript renders PDF pages
    | Tesseract recognizes text
    v
OcrCompletedMessage
    |
    v
RabbitMQ (dms.document.index)
    |
    v
Indexing worker
    |
    v
Elasticsearch <---- GET /api/search?query=Hello ---- React dashboard
```

Additional services:

| Compose service | Purpose |
| --- | --- |
| `minio` | S3-compatible storage for original PDF documents |
| `ocr-worker` | Downloads PDFs from MinIO, renders with Ghostscript and runs Tesseract |
| `indexing-worker` | Consumes OCR results and indexes text into Elasticsearch |
| `elasticsearch` | Full-text OCR index |
| `logstash` | ELK pipeline container required by the Sprint-4 stack |
| `kibana` | Elasticsearch inspection UI on port 5601 |

MinIO console: `http://localhost:9001` (`dms` / `dmsminio123`)

RabbitMQ management: `http://localhost:15672` (`dms` / `dms`)

Kibana: `http://localhost:5601`

### Sprint-4 MUST-HAVE verification

Build and start the complete application:

```bash
docker compose build
docker compose up -d
docker compose ps
```

Then run:

```bash
./scripts/sprint4-smoke-test.sh
```

On Windows (Git Bash), where the checkout has CRLF line endings, run
`bash -o igncr scripts/sprint4-smoke-test.sh` instead.

The script uploads `http/HelloWorld.pdf`, waits for the OCR and indexing workers,
and executes `GET /api/search?query=Hello`. The test succeeds only when
`HelloWorld.pdf` is returned by the search endpoint.

The same required flow can be checked through the UI:

1. Open `http://localhost/`.
2. Upload `HelloWorld.pdf`.
3. Search for `Hello` in the dashboard full-text search.
4. `HelloWorld.pdf` must appear as a search result.

## Sprint 5: GenAI summaries and smartphone app

Sprint 5 adds a GenAI worker that consumes OCR-completed events, asks Google
Gemini for a summary and stores it through the REST API. The summary is shown in
the web UI and in the Expo smartphone app from DMS-79/DMS-80.

Flow: `upload → MinIO → OCR → RabbitMQ (document.ocr.completed) → genai-worker →
Gemini → PUT /documents/{id}/summary → PostgreSQL → web/mobile UI`.

### Services

| Service | Responsibility |
| --- | --- |
| `genai-worker` | Consumes OCR results, calls Gemini, persists the summary |
| `api` | Validates the service token and stores the summary in PostgreSQL |
| `mobile` | Displays `aiSummary` in the document detail view (not a Compose service) |

### Configure the Gemini API key and service token

Both values live in `.env` at the repository root. The file is ignored by Git.

```bash
cp .env.example .env
```

Then set:

```dotenv
GEMINI_API_KEY=<your Google AI Studio API key>
GEMINI_MODEL=gemini-2.5-flash
SUMMARY_SERVICE_TOKEN=<a long random value you generate>
```

Generate the service token locally, for example:

```bash
openssl rand -hex 32
```

Notes:

- `SUMMARY_SERVICE_TOKEN` authenticates the worker against the
  `PUT /documents/{id}/summary` endpoint. The API reads it as
  `SummaryService__Token`, the worker as `GenAi__ServiceToken`; both come from the
  same `.env` value and **must match**. The smoke test checks this.
- `GEMINI_MODEL` is optional and defaults to `gemini-2.5-flash`.
- Never commit `.env`, the API key or the service token. `.env.example` only
  contains empty placeholders.
- Changing `.env` requires recreating the containers:
  `docker compose up -d` (no rebuild needed for environment-only changes).

### Without a key

If `GEMINI_API_KEY` or the service token is empty, `genai-worker` does **not**
crash. It logs
`GenAI credentials missing; processing disabled until configured and restarted`
and idles. Upload, OCR, indexing and search keep working; only summaries stay
empty. The mobile app then shows
`No AI summary available yet. Try refreshing after processing.`

### Start and verify

```bash
docker compose build
docker compose up -d
docker compose ps
./scripts/sprint5-smoke-test.sh
```

On Windows (Git Bash) with CRLF line endings, run
`bash -o igncr scripts/sprint5-smoke-test.sh` instead.

The script:

1. verifies the API key and service token are configured (without printing them),
2. verifies all Sprint-5 containers are running,
3. authenticates with Keycloak (`alice` / `password`),
4. uploads `http/HelloWorld.pdf` through the REST API,
5. waits for `GET /api/documents/{id}` to return a non-empty `aiSummary`,
6. reads `documents."AiSummary"` directly from PostgreSQL,
7. checks the `genai-worker` logs for the document ID,
8. fails if the API key appears in the worker logs.

Use `WAIT_SECONDS=300` for a slower Gemini response.

### Smartphone app

The mobile client is documented in [`mobile/README.md`](mobile/README.md). To
verify the Sprint-5 MUST-HAVE on a device/emulator:

1. Start the app against the same API (`cd mobile && npm.cmd run android`).
2. Sign in as `alice` / `password`.
3. Open the uploaded document; the AI summary appears under **AI summary**.
4. Press **Refresh document** if processing was still running when the list loaded.

Android builds must run from Windows (Android SDK/JDK 17), not from WSL.

### Failure handling and logging

| Situation | Behaviour |
| --- | --- |
| Empty/missing API key | Worker logs a warning and pauses processing; no crash |
| Gemini HTTP error, timeout or rate limit | Retried through the bounded retry policy, then dead-lettered |
| Invalid summary payload | Rejected permanently (NACK without requeue) |
| Summary API rejects the token | Treated as a permanent failure and logged |
| Successful processing | `Summary persisted for document <id>`, then ACK |

The worker never logs the API key or the document text.

### Manual API check

```bash
TOKEN=$(curl -s -X POST \
  -d "grant_type=password&client_id=frontend&username=alice&password=password" \
  http://localhost:8180/realms/dms/protocol/openid-connect/token | \
  sed -n 's/.*"access_token":"\([^"]*\)".*/\1/p')

curl -s -H "Authorization: Bearer $TOKEN" \
  http://localhost/api/documents/<document-id>
```

`aiSummary` is `null` until the GenAI worker has finished, then contains the
generated paragraph.

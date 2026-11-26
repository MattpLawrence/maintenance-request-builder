# WorkOrder Express

A local, synthetic-data facilities maintenance reporting prototype built with
Next.js, TypeScript, Tailwind CSS, SQLite, and Drizzle. Employee reporting and
read-only coordinator screens, AI evaluations, and integration verification
are implemented using synthetic data.

`POST /api/interpret` is implemented. It accepts `{ description, answers: [] }`
for initial free text and returns a validated ready draft, a fixed clarification,
or a fixed non-report/out-of-scope message. Button answers also supply the
previous draft and do not call AI. Recognized typed building/room names and aliases
also resolve without an AI call. Drafts retain a nullable `buildingId` separately
from `areaCandidateIds`, so a known building is not lost when its room is unknown.
Reporter fields are rejected on this endpoint.
AI failure returns HTTP 503 with `AI_UNAVAILABLE`; input errors return HTTP 400
with field-level errors.

`POST /api/requests` validates reviewed fields and saves confirmed requests,
returning `{ request }` with a display ID such as `WO-000001`. Validation errors
are HTTP 400; SQLite write failures are HTTP 500 with `SAVE_FAILED`.
`GET /api/requests` returns `{ requests }`, newest first.
`GET /api/requests/[id]` returns `{ request }` or HTTP 404, accepting an integer
or display ID. There are no update or delete routes. `/` provides the employee
flow; `/coordinator` lists saved requests and links to read-only detail screens.
`GET /api/reference` supplies the synthetic reference data used by the forms.

## Setup

Use Node.js 24 and npm 12.2.3. Native TypeScript database scripts require Node.js
22.18 or later. Run these commands from the project root in PowerShell:

```powershell
npx --yes npm@12.2.3 ci
Copy-Item .env.example .env
```

Edit `.env` before proceeding. All five variables are required:

The install command uses the tested npm version without updating global npm.
With npm 10.8.3, clean installation incorrectly attempted a native
`better-sqlite3` build and required an unavailable Visual Studio C++ toolset;
the npm 12.2.3 clean installation and database tests passed using prebuilt
binaries.

| Variable | Value |
| --- | --- |
| `OPENAI_API_KEY` | Your OpenAI API key; keep it server-side and out of source control. |
| `OPENAI_MODEL` | `gpt-4.1` is the template model; configurable, required, and no silent fallback is assumed. Historical evaluation results are described below. |
| `ALLOWED_EMAIL_DOMAINS` | Comma-separated domain names, not full email addresses; keep `example.com` allowed for this demo. Compared case-insensitively. |
| `EMERGENCY_NOTICE_TEXT` | Site-provided emergency notice, including "not monitored for emergencies" and site emergency procedures. |
| `DATABASE_PATH` | SQLite file path; `./data/workorders.sqlite` is the demo default. |

The application fails at startup with variable names if configuration is
missing or invalid. `.env` and local databases are ignored by Git; the
environment template is trackable. Never put real employee data in this demo.

Reporter emails must be valid and match the demo's `@example.com` pattern, as
well as the configured domain list. Different local parts and plus-addresses
are accepted; other domains and subdomains such as `plant.example.com` are not,
even if added to the domain list. Configure `example.com`, not `demo@example.com`.
This restriction applies when creating requests, not when reading historical ones.

```powershell
npm run db:migrate
npm run db:seed
npm run dev
```

Open http://localhost:3000. Stop the server with Ctrl+C.
The database parent directory is created automatically. The seed defines one
synthetic site, 4 buildings, 20 areas, 60 assets, and 8 categories. Rerunning the
seed does not duplicate reference rows or modify submitted requests. It refreshes
aliases on existing seeded areas, including `Build C`/`Bldg C` for Building C and
`bathroom`/`washroom` for restrooms. Uncatalogued floor details remain in the
employee's report; they do not require new floor-specific area records.

### Production demo

Stop an existing server with Ctrl+C before rebuilding, then run:

```powershell
npm run db:migrate
npm run db:seed
npm run build
npm run start
```

`npm run start` requires a successful production build. Rebuild after source
changes, restart after environment changes, and reload the browser to discard
old in-memory drafts. Open http://localhost:3000 for reporting and
http://localhost:3000/coordinator for the read-only coordinator view.

## Reporting conversation

Clarification keeps the report, fixed questions, and employee replies visible
as chat messages. Employees can type or use compact suggested replies:

In the initial report and chat reply boxes, Enter sends the message and
Shift+Enter adds a new line. Enter during text composition does not send.
Review description editing remains multiline and does not submit on Enter.

1. If needed, "What building is this in?"
2. If still needed, "What room or area is this in?" with choices from that
   building only, plus "Other / general area".
3. An editable structured review, followed by explicit confirmation.

Known information is not requested again. A break-room report may need only a
building reply; a report already identifying the Building C bathroom needs
neither location question. A building-only report still asks for the room:
choosing "Other / general area" explicitly resolves it, with no required landmark.
This label refers to the building's existing general-area record, not a new room,
and is shared by review and coordinator screens.

Landmark always starts blank on review, even if AI extracts location details.
Employees can enter it manually or leave it empty; existing saved landmarks
are unchanged.

Recognized quick replies and unambiguous typed names/aliases require no model
call. Unresolved free text uses interpretation again and may incur a model call.
Only fixed reporting questions are shown, never AI-generated repair advice.
On failure, history and the pending reply remain available for retry or manual
review. The transcript exists only in browser memory; typed clarification details
are appended to the editable request description without silent truncation.

## Development checks

The OpenAI client uses a forced strict function tool with `temperature: 0`,
parallel tool calls disabled, a 15-second timeout, and no automatic retries.
A live `gpt-4.1-mini` interpretation of "The restroom faucet in Building B is
leaking." returned a valid `ready` draft with the Building B restroom, plumbing
category, and seeded faucet asset in 2.28 seconds. This single smoke check does
not establish evaluation accuracy or p95 latency targets.

```powershell
npm run lint
npm run typecheck
npm test
```

Generate a migration after an intentional schema change with `npm run db:generate`;
apply committed migrations with `npm run db:migrate`. Tests use temporary or
in-memory databases, not the configured demo database.

## AI evaluations

These commands make paid OpenAI calls using `.env`. Use only synthetic reports.
No database migration or running web server is required for evaluations.

```powershell
npm run eval -- --smoke
npm run eval
```

The smoke option runs one case; the current full run contains 39 synthetic cases,
including building-only/unknown-room reports, explicit general area, and the
bathroom/build-c/floor-4 regression.
Promptfoo calls the application's interpreter, sharing its prompt builder,
strict tool schema, configured model, timeout, and retry policy. Caching,
telemetry, update checks, and cloud sharing are disabled. Raw draft IDs are
graded before application filtering. The strict tool enumerates valid IDs from
the current reference data; application grounding still handles invalid IDs
defensively. Local summaries, raw synthetic drafts, expected values, model and
prompt fingerprints are saved under the ignored `eval-results` directory.
Timestamped reports preserve individual runs. To run only named cases:

```powershell
npm run eval -- --cases=ambiguous-break-room,missing-area
```

Focused runs do not establish full-suite accuracy and never overwrite the
latest full-suite report. Each invocation makes one call per selected case;
there are no automatic retries.

Targets are 100% for structured/no-advice output, request-type classification,
clear production exclusion, valid raw IDs, and grounded landmarks; at least
90% for building/area and clarification accuracy; at least 85% for category accuracy;
and nearest-rank p95 latency of at most 5 seconds. Inapplicable area/category
and production checks are excluded from their denominators. Missing or failed
responses fail checks and latency verification. A nonzero exit indicates a
missed aggregate target; individual Promptfoo rows may fail while an allowed
aggregate accuracy target is still met.

### Historical validated full run

The full 36-case `gpt-4.1` suite passed from a fresh isolated setup, with no
retries. Every measured accuracy dimension was 100%, including raw IDs,
request type, production exclusion, area, clarification, category, and landmark
grounding. Nearest-rank p95 latency was 1.68 seconds against the 5-second target.
These results describe the earlier 36-case synthetic evaluation set, not a
production guarantee or verification of the revised chat/location contract.

The template still selects `gpt-4.1`, but the prompt, strict schema, reference
aliases, and evaluation expectations have changed. The new draft includes a
separate building identifier and no longer silently selects general areas for
building-only reports. Offline verification does not establish current live-model
accuracy. Do not run a new paid full suite without an explicit call budget.
The detailed local report is `eval-results/latest.json`.

### Current focused check

The revised prompt/schema passed the exact bathroom/build-c/floor-4 report with
`gpt-4.1`: Building C, its restroom, doors/access category, no invented asset,
and a grounded landmark containing "floor 4". The single call took 2.03 seconds
with no retries and used the remaining previously authorized location-check call.
Its report is `eval-results/focused.json`. This is one passing regression case,
not a full 39-case run or a full-suite latency measurement.

### Earlier model experiments

The single-case Promptfoo integration check passed in 1.91 seconds. The first
full 36-case run completed without retries but did not meet all targets:

| Metric | Measured | Target |
| --- | --- | --- |
| Structured/no-advice output | 100% | 100% |
| Request type | 97.22% | 100% |
| Clear production exclusion | 100% | 100% |
| Raw IDs / expected unknown-asset handling | 97.22% | 100% |
| Grounded landmarks | 100% | 100% |
| Area | 88.46% | 90% |
| Clarification | 91.67% | 90% |
| Category | 100% | 85% |
| p95 latency | 1.93 seconds | At most 5 seconds |

Failing cases were `ambiguous-break-room`, `missing-area`, `unclear-machine`,
`breaker-advice`, and `lockers`. These failures initially blocked task 9.3.
Offline tests cover scoring boundaries, raw-ID validation, extra output fields,
unsupported landmarks, and the synthetic case inventory.

After valid-ID tool constraints and prompt refinements, a fresh clean-setup run
achieved 100% raw-ID validity, 97.22% request type, 88.46% area, 94.44%
clarification, 100% category, and 1.58-second p95. It still failed overall.
Five authorized individual retries with further location/classification
guidance corrected four cases; `ambiguous-break-room` still included the
cafeteria and locker room. At that point evaluations were paused; results from
different prompts were not combined into an artificial passing score.

A subsequent prompt revision further separated location resolution from asset matching:
area names/aliases determine candidates, explicit buildings restrict them, and
similar rooms or shared assets cannot broaden an exact room-name match. The
model was still `gpt-4.1-mini`. The initial offline checks passed. One authorized live check of
`ambiguous-break-room` returned both break rooms plus the locker room, but no
longer the cafeteria. It still failed exact area matching (2.78-second latency).
No retry or full-suite run was performed for this revision.

After changing the local configuration to `gpt-4.1`, the same prompt passed
the single break-room case in 1.63 seconds, returning only the two break rooms.
This used one paid call with no retries. The subsequent full run is summarized
under Historical validated full run above.

## Integration and accessibility verification

The chat follow-up is recorded separately in
[verification evidence](verification/results.json). It uses the running app,
actual routes/SDK/SQLite, an isolated database, and a loopback synthetic AI
provider. It covers building/room sequencing, skipped questions, typed aliases,
general area, scope/observation, retry without duplicate replies, manual recovery,
editable review, explicit saves, reporter validation, and coordinator labels.
Keyboard checks and full-document axe scans passed ten states at 375 x 812 with
zero violations. No separate screen-reader product test is claimed.
All 104 offline tests in 13 files, lint, type-checking, and the production build
passed. A production-server smoke walkthrough also verified building/room quick
replies, review, keyboard confirmation, and a saved receipt using synthetic AI,
with no extra AI call for either location reply.

### Original MVP evidence (historical)

[Recorded scenario evidence](verification/results.json) covers all 59 capability
scenarios using the running app, real routes/SQLite, and a loopback synthetic AI
provider. The initial walkthrough recorded two related break-room failures.
The full `gpt-4.1` evaluation and a production-app replay of its captured
break-room draft resolved those failures. All 59 original scenario records passed
for that version; changed location scenarios are verified in the chat follow-up.
The replay used actual routes, the SDK, and SQLite, showed only the two break
rooms, and advanced to review after keyboard selection without another paid call.

Keyboard walkthroughs and full-document axe-core scans at 375 x 812 passed
entry, area/scope clarification, review, receipt, coordinator list, and detail.
All eight scanned states had zero violations after giving the shared notices
a named landmark. This does not claim separate testing with a screen-reader
product.

Clean installation with npm 12.2.3, migrations, seeding, lint, all 91 tests, and
type-checking passed. Adding Promptfoo makes Drizzle discover its transitive
libSQL driver; database URLs are explicitly prefixed with `file:` so both
relative paths and absolute Windows paths keep working. A fresh setup also
passed the production build and full `gpt-4.1` evaluation.

## Hosting boundaries

Run locally or on a single host with persistent disk. SQLite is not suitable
for serverless or multi-instance deployment here. Coordinator access will be
unauthenticated and demo-only; this is not a production access-control system.
AI will receive synthetic reference data and report content, never reporter
name or email fields.

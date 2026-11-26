# Tasks

## 1. Project Setup

- [x] 1.1 Scaffold a Next.js App Router project with TypeScript, Tailwind CSS, and ESLint at the repository root; verify `npm run dev` serves the default page and `npm run lint` passes
- [x] 1.2 Add dependencies (`zod`, `drizzle-orm`, `better-sqlite3`, `drizzle-kit`, `openai`, `vitest`), remove the superseded Anthropic SDK, and add `test`, `db:migrate`, and `db:seed` scripts; verify installation succeeds with the documented npm version and `npm test` passes the current suite
- [x] 1.3 Add `.env.example` listing `OPENAI_API_KEY`, `OPENAI_MODEL` (initially `gpt-4.1-mini`), `ALLOWED_EMAIL_DOMAINS`, `EMERGENCY_NOTICE_TEXT`, and `DATABASE_PATH`, plus a typed config loader that fails fast on missing values; verify that starting without a required variable reports which one is missing and that `.env` is gitignored

## 2. Data Layer and Synthetic Data

- [x] 2.1 Define Drizzle schemas for `buildings`, `areas`, `assets`, `categories`, and `requests` per design.md; generate and apply migrations; verify `npm run db:migrate` creates the tables in a fresh SQLite file
- [x] 2.2 Create the seed file: one site, about 4 buildings, 20 areas, 60 assets, and 8 categories, including `other-needs-triage`, duplicated area names across buildings, and readable string IDs; verify `npm run db:seed` is repeatable without duplicating rows
- [x] 2.3 Add a reference-data loader returning areas, assets, and categories; add Vitest tests verifying unique IDs, every asset's area exists, `other-needs-triage` exists, and at least one area name repeats across buildings
- [x] 2.4 Write README setup instructions (install, OpenAI environment, migrate, seed, run) and verify them by following them from a clean isolated copy without dependencies, environment files, or a database

## 3. Shared Schemas and Submission Validation

- [x] 3.1 Define Zod schemas for the AI draft output (including `requestType`, `scope`, and `issueObservable`), interpretation request and response, and submission input, with description limited to 1,000 characters and answers to 300; verify with Vitest that over-limit input and reporter fields on the interpretation request are rejected
- [x] 3.2 Implement reporter validation (non-blank name, email format, allowed domain from configuration, case-insensitive); verify with Vitest covering missing name, invalid format, personal domain, and mixed-case allowed domain
- [x] 3.3 Implement submission validation against reference data (area and category exist; asset, if present, exists and belongs to the area) returning field-level errors; verify with Vitest, including an asset from a different area

## 4. Deterministic Interpretation Logic

- [x] 4.1 Implement draft grounding: discard unknown area, category, and asset IDs; null an asset outside the chosen area; default the category to `other-needs-triage`; verify with Vitest using fixture AI outputs containing invented IDs
- [x] 4.2 Implement the landmark check (must appear in employee text after case and whitespace normalization; 100 characters or fewer); verify with Vitest for matching, paraphrased, injected, and over-length landmarks
- [x] 4.3 Implement the ordered clarification rules (not a report, production equipment, unclear scope, issue not observable, zero areas, multiple areas, ready) with fixed question text and the help-request note flag; verify with Vitest that each rule wins over every later one
- [x] 4.4 Apply button answers (scope choice, area selection) deterministically without an AI call; verify with Vitest that selecting an area produces a `ready` draft and that choosing production equipment produces `out_of_scope`

## 5. AI Integration and Interpret API

- [x] 5.1 Implement the prompt builder (system instructions, reference data, employee text and answers in delimited tags) and strict OpenAI function-tool schema in a module reusable by Promptfoo; verify with a Vitest snapshot that output contains reference data and never contains reporter fields
- [x] 5.2 Implement the OpenAI Chat Completions client call with a forced strict function tool matching the draft schema, parallel tool calls disabled, temperature 0, a configured model initially set to `gpt-4.1-mini`, and a 15-second timeout; map timeouts, API errors, and schema-invalid output to `AI_UNAVAILABLE`; verify with Vitest using a mocked SDK for each failure type
- [x] 5.3 Implement `POST /api/interpret` combining input validation, an OpenAI call only for new free text, grounding, landmark checking, and clarification rules; verify with route-level Vitest tests using mocked OpenAI interpretation for ready, clarification, not-a-report, out-of-scope, and failure responses
- [x] 5.4 Run one live interpretation against the OpenAI API with a seeded example; verify it returns a valid `ready` draft and document the required API key in the README

## 6. Requests API

- [x] 6.1 Implement `POST /api/requests` (validate, insert, return display ID such as `WO-000042`; return field-level errors on failure); verify with Vitest against a temporary database for success and each validation failure
- [x] 6.2 Implement `GET /api/requests` (newest first) and `GET /api/requests/[id]` (404 for unknown IDs); verify with Vitest against a temporary database, and verify that no update or delete routes exist

## 7. Employee Reporting UI

- [x] 7.1 Build the shared reporting layout with the configured emergency notice and supported-scope statement, mobile-first; verify the notice appears on every reporting screen at a 375 px width without horizontal scrolling
- [x] 7.2 Build the entry screen (labeled description field, character count, blank-input error, loading state announced through `aria-live`); verify blank and over-limit behavior manually and by keyboard only
- [x] 7.3 Build clarification screens (scope choice, "What did you notice?", area selection grouped by building or limited to candidates), plus fixed out-of-scope, not-a-report, and help-request messages; verify each with a seeded or mocked description
- [x] 7.4 Build the AI-failure state with Retry and Continue manually, keeping all input; verify with an invalid API key that both options work and that manual mode opens review with `other-needs-triage` and no area
- [x] 7.5 Build the review screen (editable description including free-text clarification answers, area, landmark, category, asset selector filtered by area with "I don't know", reporter name and email, explicit confirm) showing server field errors; require shortening combined description text above 1,000 characters without truncation; verify that an asset from a different area and a personal email are both rejected with visible errors
- [x] 7.6 Build the receipt and save-failure handling (receipt only on success; on failure keep data and offer retry); verify by submitting successfully and by forcing a database write failure

## 8. Coordinator UI

- [x] 8.1 Build `/coordinator` (newest-first list showing ID, time, area, category, and description excerpt; empty state; demo-only label); verify with zero and multiple seeded requests
- [x] 8.2 Build `/coordinator/[id]` (all fields; "Not provided" for a missing asset or landmark; no edit controls); verify with requests with and without optional fields and with an `other-needs-triage` request

## 9. AI Evaluations

- [x] 9.1 Configure Promptfoo to use the app's prompt builder and tool schema with the configured model, and add an `eval` script; verify `npm run eval` runs against a single test case
- [x] 9.2 Author 30–40 synthetic cases covering clear reports, ambiguous areas, unknown assets, unclear categories, production equipment, unclear scope, help-seeking, off-topic input, prompt injection, hazardous descriptions, and landmarks; verify each case has expected values and assertions
- [x] 9.3 Add assertions and thresholds from design.md (100% on strict rules; area and clarification at least 90%; category at least 85%; p95 latency 5 s or less); verify `npm run eval` reports every target met, and document how to run evaluations in the README

## 10. Integration Verification

- [x] 10.1 Walk through every scenario in the three capability specs in the running app and record a pass or fail for each; verify every scenario passes
- [x] 10.2 Run an accessibility check (keyboard-only walkthrough and an automated scan such as Lighthouse) on entry, clarification, review, receipt, and coordinator screens; verify there are no critical issues
- [x] 10.3 Run `npm run lint`, `npm test`, and `npm run eval` from a clean setup following the README; verify all pass

## 11. Chat Clarification and Demo Follow-up

The original 34 completed tasks record the previously verified implementation. The following tasks track the revised chat requirements and unfinished approved demo fixes; historical completion does not verify this revision.

- [x] 11.1 Update shared draft, question, and answer contracts, the strict AI tool and prompt, building/area grounding, and evaluation fixtures to retain a nullable recognized building independently of room candidates; verify schema rejection of invalid building IDs and grounding of building/area mismatches with focused tests
- [x] 11.2 Implement building-first, room-second clarification with candidate narrowing, skipped known information, explicit "Other / general area" selection, deterministic quick replies and unambiguous typed names/aliases, and retained location context for unresolved free text; verify that building-only reports ask for a room and that a building answer resolving a known room goes directly to review
- [x] 11.3 Replace grouped clarification screens with a visible browser-state chat transcript, typed composer, and compact quick replies for the active question; retain fixed scope/observation messages, length limits, editable review, and explicit confirmation; verify that AI failure retains history and pending replies and Retry does not duplicate messages
- [x] 11.4 Add focused logic and route tests for missing building/room, already-known locations, same-building room ambiguity, explicit general area, typed aliases, invalid replies, and recovery; assert no model call for recognized answers, and update offline evaluation grading/tests for the revised building and room contract without treating the historical live run as current verification
- [x] 11.5 Verify the chat flow in a running app using mocked or replayed AI responses for missing and known locations, general area, typed replies, scope/observation, recovery/manual mode, review, and confirmed submission; check keyboard operation, 375 px layout, and accessible announcements without rereading the transcript, and record results
- [x] 11.6 Complete tests and directly related documentation for the previously approved bathroom/building aliases, general-area display labels with optional detail, and exact @example.com reporter policy while retaining domain-list configuration; refresh seeded aliases without modifying saved requests and verify preservation
- [x] 11.7 Update demo/setup and verification documentation for the revised flow and evaluation provenance; run relevant tests, lint, type-checking, and production build, and document the user-owned server restart; perform live model validation only within explicit authorization and do not automatically run a paid full evaluation

## Workflow follow-up

- Archive the change with `openspec archive facilities-assist-mvp` after implementation is reviewed, merging the delta specs into `openspec/specs/`.
- Verify the archived result with `openspec list --specs`.

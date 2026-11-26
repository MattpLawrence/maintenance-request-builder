# Design

## Context

WorkOrder Express is a greenfield prototype; there is no existing code. See `proposal.md` for motivation and scope, and the capability specs for required behavior. This design describes how to meet those specs with a single-language TypeScript stack that runs locally or on one host with a persistent disk, using synthetic facility data.

## Goals / Non-Goals

**Goals:**
- Keep one deployable app, one process, and one SQLite file.
- Confine AI to interpreting descriptions; all clarification decisions, validation, and persistence are deterministic server code.
- Use one set of schemas to validate AI output, API input, and client types.
- Make AI behavior measurable with a repeatable evaluation suite.

**Non-Goals:**
- Serverless or multi-instance hosting.
- Server-side draft sessions or conversation history.
- Retrieval, embeddings, prompt chains, or multiple AI calls per interpretation.
- Production security hardening: authentication, rate limiting, and audit logging.

## Decisions

### 1. Next.js with client-rendered screens and API route handlers

A single Next.js (App Router) project. Screens are client components that call JSON route handlers. Route handlers own every AI call, validation, and database access, so the OpenAI API key and business rules never reach the browser.

- *Alternative: Vite + Express/Fastify.* Clearer API boundary but two projects, two dev servers, and shared-type plumbing.
- *Alternative: ASP.NET Core.* Introduces a second language without a requirement for it.
- Server components and caching are not used for data screens, avoiding framework behavior that adds no value here.

### 2. Shared Zod schemas as the contract

One module defines Zod schemas for the AI draft output, interpretation request and response, submission input, and stored request. TypeScript types are derived from them. The same schema validates AI output and API input.

### 3. Data model (SQLite via Drizzle ORM)

```text
buildings  (id, name)
areas      (id, building_id -> buildings, name, aliases)
assets     (id, area_id -> areas, name, asset_type, aliases)
categories (id, name, description)            -- includes "other-needs-triage"
requests   (id INTEGER PK, description, area_id -> areas, landmark NULL,
            category_id -> categories, asset_id NULL -> assets,
            reporter_name, reporter_email, created_at)
```

- Reference tables use readable string IDs (such as `bldg-b`, `area-b-restroom-1`) so prompts, evaluations, and logs are legible.
- The displayed request identifier is derived from the integer key, such as `WO-000042`.
- Drafts are not stored. Only confirmed, validated requests are saved.
- *Alternative: raw SQL with better-sqlite3.* Less tooling but no typed schema or migrations; Drizzle adds little overhead.

### 4. Synthetic reference data

A version-controlled seed file defines one site with about 4 buildings, 20 areas, 60 assets, and 8 categories, including "Other / needs triage". The data deliberately includes repeated area names, such as break rooms in two buildings, so ambiguous-area clarification can be demonstrated and evaluated.

### 5. Interpretation flow

```text
Client                         POST /api/interpret
 description, answers[] -----> 1. Zod-validate input (no reporter fields accepted)
                               2. if new free text: one AI call
                               3. Zod-validate AI output (failure -> AI_UNAVAILABLE)
                               4. drop IDs not in reference data; drop asset not in area
                               5. apply deterministic clarification rules
 <----------------------------- { status, draft, question? }
```

- **Single forced-tool AI call.** The OpenAI Chat Completions API is called once per interpretation with a single strict function tool whose parameters match the draft schema, forced via tool choice, at temperature 0, with parallel tool calls disabled. The initial configured model is `gpt-4.1-mini`; the model remains selectable through `OPENAI_MODEL` and has no silent fallback. The full reference data is included in the prompt; it is small enough that retrieval is unnecessary. *Alternative: free-form JSON text.* Less reliable to parse.
- **AI draft output:** `requestType` (`report` | `report_with_help_request` | `not_a_report`), `scope` (`facilities` | `production_equipment` | `unclear`), `issueObservable` (boolean), `areaCandidateIds`, `landmark`, `categoryId`, and `assetId`. The output contains no free-text explanation, so diagnosis, advice, severity, and urgency have nowhere to appear.
- **No conversational surface.** Employees never see model-generated prose. Every question, note, and message is fixed text in code, so help-seeking input cannot turn the app into a troubleshooting chatbot. This is enforced structurally rather than by prompt instructions alone.
- **Input handling.** Descriptions are limited to 1,000 characters and answers to 300, enforced by both the client and Zod. Employee text is placed inside clearly delimited tags in the prompt, and the system prompt instructs the model to treat it as report content only. Keyword blocklists are not used because they would reject legitimate reports and are unnecessary given the structured output.
- **Landmark check.** The landmark is the only AI-written text shown to users. The server keeps it only if it appears in the employee's text after normalizing case and whitespace and is 100 characters or fewer; otherwise it is set to null.
- **Deterministic clarification rules,** evaluated in order. The server asks one question at a time:
  1. `not_a_report` -> `not_a_report` response with the fixed redirect message; no submission path.
  2. `production_equipment` -> `out_of_scope` response; no submission path.
  3. `unclear` scope -> a scope question with two choices: facilities or production equipment.
  4. Issue not observable -> "What did you notice?" free-text question.
  5. Zero valid area candidates -> area question listing all areas grouped by building.
  6. Multiple valid area candidates -> area question listing only those candidates.
  7. Otherwise -> `ready`.
- **Help-request note:** a `report_with_help_request` result follows the same rules as a report, and the response includes a flag that tells the client to show the fixed no-repair-advice note.
- **Question wording is fixed in code,** not generated, so the AI never speaks directly to employees.
- **Answers:** button answers (scope choice, area selection) are applied deterministically without another AI call. Only free-text answers trigger a new AI call, sent with the original description and prior answers.
- **Defaults:** missing or invalid categories become "Other / needs triage". Missing or invalid assets become null, which triggers the optional asset prompt on review.

### 6. Draft state lives in the browser

The description, answers, and draft are kept in client state until confirmation. The server is stateless between calls and fully revalidates on submission. *Alternative: a server-side drafts table.* Adds storage and cleanup with no MVP benefit.

Free-text clarification answers are appended to the editable review description so their issue details are saved. If the combined text exceeds 1,000 characters, review shows an error and requires the employee to shorten it before saving; it is never silently truncated.

### 7. Submission and validation

`POST /api/requests` accepts the reviewed fields and reporter details. Validation includes Zod shape checks, a non-blank name, email format, and an allowed domain compared case-insensitively. It also checks that the area and category exist and that any asset exists and belongs to the selected area. On success, the endpoint inserts the request and returns its display ID; on failure, it returns field-level errors. The client shows the receipt only after a success response.

### 8. AI failure handling

Interpretation uses a 15-second timeout. Timeouts, API errors, and schema-invalid output all return a single `AI_UNAVAILABLE` error. The client keeps its state and offers Retry or Continue manually. Manual mode opens review with "Other / needs triage" selected and no area. Submission validation is identical in both paths.

### 9. Configuration

Environment variables:

- `OPENAI_API_KEY`
- `OPENAI_MODEL` (initial template value: `gpt-4.1-mini`)
- `ALLOWED_EMAIL_DOMAINS` (comma-separated)
- `EMERGENCY_NOTICE_TEXT`, including any site emergency contact
- `DATABASE_PATH`

### 10. Coordinator screens

`/coordinator` and `/coordinator/[id]` read from `GET /api/requests` and `GET /api/requests/[id]`. The view is unauthenticated, read-only, and carries a visible "demo only" label. No mutating routes exist for requests apart from creation.

### 11. UI approach

The UI uses Tailwind CSS, the create-next-app default, with a single-column mobile layout. It uses native form elements and semantic HTML, visible labels, and an `aria-live` region for questions, errors, and loading states. The emergency notice lives in a shared layout so it appears on every reporting screen.

### 12. Testing and AI evaluation

- **Vitest** covers deterministic logic: ID filtering, landmark checking, length limits, the clarification rule order, submission validation, and email domain checks.
- **Promptfoo** runs 30-40 synthetic descriptions through the same prompt and tool schema used by the app. The set includes help-seeking reports, off-topic input, and prompt-injection attempts.

| Check | Target |
|---|---|
| No diagnosis, repair advice, severity, or urgency | 100% |
| Help-seeking, off-topic, and injection inputs produce the correct `requestType` with no advice | 100% |
| Clear production-equipment reports classified correctly | 100% |
| Returned IDs exist in reference data, measured before filtering | 100% |
| Correct area, or clarification when the area is genuinely ambiguous | >= 90% |
| Correct clarification decision | >= 90% |
| Correct category; "Other / needs triage" passes when nothing clearly fits | >= 85% |
| p95 interpretation latency | <= 5 s |

## Risks / Trade-offs

- [Model misreads the description] -> The editable review screen and explicit confirmation catch errors, and evaluations track accuracy.
- [Prompt injection in the description] -> Employee text is delimited, output is constrained to a schema, IDs are checked against reference data, the landmark must appear in employee text, and the model has no side-effecting tools.
- [The landmark check drops paraphrased landmarks] -> The employee can enter or correct the landmark on review.
- [A real report is misclassified as `not_a_report`] -> The redirect keeps the input editable, and evaluations measure classification.
- [A direct API client could submit a production-equipment report, because the server cannot detect scope without AI] -> Accepted for the prototype; the scope rule is enforced in the UI flow.
- [The unauthenticated coordinator view exposes reporter names and emails] -> Synthetic data only, plus a demo-only label. This must not be deployed with real data.
- [AI latency hurts the "as easy as a text" experience] -> Clear loading state, a 15-second timeout, manual fallback, and a p95 latency target.
- [Reference data in every prompt does not scale] -> Acceptable at prototype size; retrieval would be revisited for real sites.
- [SQLite prevents serverless or multi-instance hosting] -> Accepted; the demo runs locally or on a single host.

## Migration Plan

This is greenfield, so no migration is needed. Setup steps are: install dependencies, set environment variables, run Drizzle migrations, seed the reference data, and start the app. Rollback is not applicable.

## Open Questions

- Whether the initial `gpt-4.1-mini` model meets the accuracy and latency evaluation targets. The model remains configuration and can be changed based on measured results.
- The exact synthetic buildings, areas, assets, and categories, decided while writing the seed file within the shape above.

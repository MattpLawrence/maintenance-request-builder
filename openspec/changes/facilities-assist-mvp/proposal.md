# Proposal

## Why

Frontline manufacturing employees need to report facilities issues without navigating complex enterprise software or knowing technical maintenance terminology. WorkOrder Express will demonstrate a reporting experience as easy as sending a text message, producing trustworthy structured requests that facilities coordinators can review.

## What Changes

- Introduce a greenfield, mobile-first application with a clean, accessible interface for employees with varying levels of technical proficiency.
- Support facilities issues involving buildings, utilities, and shared spaces; exclude production-equipment maintenance.
- Provide a hybrid reporting experience: plain-English issue entry, targeted clarification only when necessary, and an editable structured review.
- Use AI to interpret descriptions and resolve locations, assets, and maintenance categories against supplied synthetic business data. Never invent asset IDs or unsupported information.
- Ask clarification questions only when the observable issue, recognized area, or facilities scope is unclear.
- Require a recognized area before submission, with an optional free-text landmark.
- Keep asset identification optional, while prompting for an asset on the review screen when none is identified.
- Offer an "Other / needs triage" category when no supported category clearly fits.
- Explain the scope limit for clearly production-equipment reports and do not submit them.
- Require reporter name and a company email on an allowed domain, without login or identity verification.
- Show a persistent emergency-use notice; AI performs no hazard assessment or urgency decisions.
- Preserve employee input when AI assistance fails, offering retry or manual reporting.
- Require explicit employee confirmation before deterministic validation and persistence of the request to the application database.
- Provide coordinators with a read-only request list and detail view.
- Keep AI out of equipment diagnosis and safety-critical decisions.
- Never act as a troubleshooting chatbot: acknowledge repair-advice requests with a fixed note, and redirect non-report input with a fixed message.

### MVP Boundaries

This is a small working prototype using synthetic manufacturing facility data, not an enterprise maintenance-management system. Exclude real enterprise integrations, authentication, assignment workflows, status management, notifications, complex scheduling, multiple AI agents, and vector databases.

### Open Decisions

Behavioral decisions are resolved in the capability specs. The following remain for design:

- Final technology choices.
- Data model and synthetic business data.
- Measurable UX and AI evaluation criteria.

## Capabilities

### New Capabilities

- `maintenance-request-reporting`: Employee issue entry, targeted clarification experience, editable review, required reporter details, explicit confirmation, and validated request persistence.
- `maintenance-request-interpretation`: AI-assisted extraction and business-data grounding for structured request drafts, with limits on unsupported information, diagnosis, and safety-critical decisions.
- `coordinator-request-viewing`: Read-only browsing and inspection of saved maintenance requests.

### Modified Capabilities

None. The project has no existing capability specs.

## Impact

- Introduces new employee and coordinator interfaces, backend APIs, request persistence, and synthetic facility reference data; there is no existing application code to migrate.
- Requires a server-side AI integration with deterministic validation between model output and saved requests.
- Technologies are a single TypeScript Next.js application, SQLite, the OpenAI API for runtime AI, and Promptfoo for AI evaluations. See `design.md`.
- Required reporter details make privacy and coordinator-view access boundaries design considerations. No login is an MVP constraint, not proof of reporter identity or a production access-control solution.
- Reporter details are not sent to the AI service.

# Spec Delta

## Purpose

Lets frontline employees report a facilities maintenance issue in plain English, answer only necessary clarification questions, review and confirm a structured request, and receive confirmation that it was saved.

## ADDED Requirements

### Requirement: Plain-English issue entry

The application SHALL let an employee start a report by typing a free-form description of the issue. A non-blank description MUST be provided before the application continues.

In the initial description and clarification reply boxes, Enter SHALL submit the current message and Shift+Enter SHALL insert a new line. Enter used during text composition MUST NOT submit. The review description SHALL retain normal multiline editing without submitting on Enter.

#### Scenario: Description entered
- **WHEN** an employee enters a description and continues
- **THEN** the application processes the description into a draft request

#### Scenario: Blank description
- **WHEN** an employee tries to continue with a blank description
- **THEN** the application shows a message asking for a description and does not continue

### Requirement: Input length limits

The application SHALL limit the issue description to 1,000 characters and each clarification answer to 300 characters, and SHALL show the remaining character count as the limit approaches.

#### Scenario: Description exceeds limit
- **WHEN** an employee tries to enter more than 1,000 characters
- **THEN** the application prevents additional input and shows that the limit has been reached

### Requirement: Repair-advice requests are acknowledged without advice

When an employee's description reports an issue and also asks for help fixing it, the application SHALL continue the report and display the fixed note: "WorkOrder Express can't give repair instructions. We'll send this to facilities."

#### Scenario: Report asking how to fix
- **WHEN** an employee enters "How do I fix the leaking sink in the Building B restroom?"
- **THEN** the application displays the fixed note and continues the report without repair instructions

### Requirement: Non-report input is redirected

When an employee's input contains no reportable issue, the application SHALL display a fixed message stating that WorkOrder Express only creates facilities maintenance requests, with an example report. The application MUST NOT answer the input or offer submission.

#### Scenario: Off-topic input
- **WHEN** an employee enters "How do I reset a breaker?" without describing a problem
- **THEN** the application displays the fixed redirect message, keeps the input editable, and offers no submission

### Requirement: Supported scope is visible at entry

The entry screen SHALL state that the application accepts facilities issues involving buildings, utilities, and shared spaces.

#### Scenario: Employee opens the application
- **WHEN** an employee opens the reporting screen
- **THEN** the supported scope is displayed alongside the description input

### Requirement: Persistent emergency-use notice

The application SHALL display a notice on every employee reporting screen stating that it is not monitored for emergencies and directing employees to follow site emergency procedures. The notice MUST NOT block reporting. Any emergency contact details shown MUST come from configured site data.

#### Scenario: Notice shown throughout reporting
- **WHEN** an employee is on any reporting screen
- **THEN** the emergency-use notice is visible and the employee can continue reporting

### Requirement: Clarification limited to issue, area, and scope

The application SHALL ask a clarification question before review only when the observable issue is unclear, a recognized location is missing or ambiguous, or it is unclear whether the issue is within facilities scope. It MUST NOT ask questions for any other reason. Scope and observable-issue clarification SHALL precede location clarification.

#### Scenario: Complete report
- **WHEN** the description states an observable facilities issue and identifies one recognized room or explicitly identifies a building's general area
- **THEN** the application goes directly to review without asking questions

#### Scenario: Issue unclear
- **WHEN** the description does not state an observable problem, such as "something is wrong in Building B"
- **THEN** the application asks the employee what they observed

#### Scenario: Area missing
- **WHEN** neither a recognized building nor a recognized room can be determined
- **THEN** the application asks which building the issue is in before asking for a room or area

#### Scenario: Area ambiguous
- **WHEN** the description could refer to more than one recognized area
- **THEN** the application first resolves the building if necessary, then asks about the room only if more than one matching area remains

#### Scenario: Building known but room missing
- **WHEN** the description identifies Building B without identifying a room or explicitly choosing its general area
- **THEN** the application asks which room or area in Building B is affected without asking for the building again

#### Scenario: Room resolved by building answer
- **WHEN** the report identifies a break room in either Building A or Building B and the employee answers the building question with Building B
- **THEN** the application uses the Building B break room and proceeds to review without asking for the room again

#### Scenario: Building and room already supplied
- **WHEN** the report identifies a recognized bathroom in Building C, including recognized aliases such as "bathroom" and "build c"
- **THEN** the application proceeds to review without asking for either the building or the room

#### Scenario: Asset or category uncertain
- **WHEN** the issue and area are clear but no asset is identified or no category clearly fits
- **THEN** the application goes to review without asking a question

### Requirement: Chat-style clarification

The application SHALL retain the employee's initial report, fixed clarification questions, and employee replies in a visible chat transcript during clarification. It SHALL show one active question at a time and support typed replies plus compact quick-reply choices for the current question. It MUST NOT replace location clarification with a grouped list of every area across buildings. Chat presentation MUST NOT introduce model-generated advice or unrestricted conversation.

#### Scenario: Building question
- **WHEN** the building is unresolved
- **THEN** the application asks "What building is this in?" and offers matching buildings, or all recognized buildings if there are no location candidates

#### Scenario: Room question
- **WHEN** the building is resolved but the room or area is unresolved
- **THEN** the application asks "What room or area is this in?" and limits room choices to the selected building and any relevant matching candidates

#### Scenario: Typed reply
- **WHEN** the employee types an answer instead of using a quick reply
- **THEN** the application adds the reply to the transcript and resolves it using the same grounding and clarification rules

#### Scenario: Prior conversation remains visible
- **WHEN** answering a question leads to another question
- **THEN** the prior report, questions, and replies remain visible and only the new question is active

### Requirement: Explicit general-area choice

When asking for a room, the application SHALL offer the selected building's recognized general area as "Other / general area". A building-only mention MUST NOT silently select that area. Selecting it SHALL resolve the required location without requiring extra landmark detail.

#### Scenario: Employee selects general area
- **WHEN** the employee chooses "Other / general area" in Building B
- **THEN** the application uses Building B's existing general-area record and permits review with an empty landmark

### Requirement: Production-equipment reports are not submitted

When an issue clearly concerns production equipment, the application SHALL explain that production-equipment issues are outside this application's scope, direct the employee to the site's established reporting process, and MUST NOT allow the report to be submitted.

#### Scenario: Clearly production equipment
- **WHEN** an employee reports a production-machine fault, such as a jammed assembly-line conveyor
- **THEN** the application explains the scope limit and does not offer submission

#### Scenario: Employee clarifies an ambiguous report as facilities
- **WHEN** the application asks a scope question and the employee indicates a building, utility, or shared-space issue
- **THEN** the application continues the report normally

### Requirement: Editable structured review

Before submission, the application SHALL show a review screen with the description, recognized area, landmark, maintenance category, asset, reporter name, and company email. The employee MUST be able to edit every field on that screen.

#### Scenario: Employee corrects a drafted field
- **WHEN** the employee changes the area or category on the review screen
- **THEN** the submitted request uses the employee's values

### Requirement: Optional landmark

The review screen SHALL include an optional free-text landmark field describing where within the area the issue is located. The field SHALL start blank, even when interpretation extracts a landmark. The employee MAY enter a landmark manually.

#### Scenario: Landmark mentioned in description
- **WHEN** the description says "by the lockers in Building B" and the employee selects "Other / general area" when asked for the room
- **THEN** the review screen shows Building B's general area with a blank landmark field, retaining "by the lockers" in the description

#### Scenario: No landmark provided
- **WHEN** the employee leaves the landmark blank
- **THEN** the request can still be submitted

### Requirement: Category selection with triage fallback

The review screen SHALL let the employee choose a maintenance category from the supported category list, which MUST include "Other / needs triage". When no category clearly fits, "Other / needs triage" SHALL be preselected.

#### Scenario: No clear category
- **WHEN** the draft has no clearly matching category
- **THEN** the review screen preselects "Other / needs triage"

### Requirement: Optional asset prompt

When no asset has been identified, the review screen SHALL prompt the employee to select the affected asset from the assets in the selected area, with an "I don't know" option. Submission MUST remain allowed without an asset.

#### Scenario: Asset not identified
- **WHEN** the review screen opens without an identified asset
- **THEN** an optional asset selector lists the assets in the selected area and offers "I don't know"

#### Scenario: Asset identified from description
- **WHEN** the draft includes a valid asset
- **THEN** the review screen prefills that asset and the employee can change or clear it

#### Scenario: Employee skips the asset
- **WHEN** the employee confirms without selecting an asset
- **THEN** the request is submitted without an asset

### Requirement: Required reporter details

The review screen SHALL require a non-blank reporter name and a company email address with a valid format and an allowed configured company domain. The application MUST treat these details as employee-provided and MUST NOT represent them as verified identity.

#### Scenario: Valid reporter details
- **WHEN** the employee enters a name and an email on an allowed company domain
- **THEN** the reporter details are accepted

#### Scenario: Missing name
- **WHEN** the employee confirms without a reporter name
- **THEN** the application shows an error on the name field and does not submit

#### Scenario: Invalid email format
- **WHEN** the employee enters an email address with an invalid format
- **THEN** the application shows an error on the email field and does not submit

#### Scenario: Personal email domain
- **WHEN** the employee enters a valid email on a domain that is not allowed
- **THEN** the application shows an error explaining that a company email is required and does not submit

### Requirement: Explicit confirmation before submission

The application SHALL submit a request only after the employee activates an explicit confirm action on the review screen. It MUST NOT submit automatically, even when all fields are complete.

#### Scenario: Complete draft
- **WHEN** a draft has every required field populated
- **THEN** the application waits on the review screen until the employee confirms

#### Scenario: Employee confirms
- **WHEN** the employee activates the confirm action
- **THEN** the application validates and saves the request

### Requirement: Deterministic validation before saving

Before saving, the application SHALL validate the request using deterministic rules: required fields are present, reporter details are valid, the area and category exist in business data, and any asset exists and belongs to the selected area. Invalid requests MUST NOT be saved.

#### Scenario: Asset does not belong to selected area
- **WHEN** a confirmed request references an asset outside the selected area
- **THEN** the application rejects the request, explains the problem, and keeps the employee on the review screen

#### Scenario: Valid request
- **WHEN** a confirmed request passes every validation rule
- **THEN** the application saves the request

### Requirement: Saved-request receipt

After saving a request, the application SHALL show a receipt containing the request's unique identifier. A receipt MUST NOT be shown unless the save succeeded.

#### Scenario: Save succeeds
- **WHEN** a validated request is saved
- **THEN** the employee sees a receipt containing the request identifier

#### Scenario: Save fails
- **WHEN** saving a validated request fails
- **THEN** the application shows an error, keeps the entered information, offers a retry, and shows no receipt

### Requirement: Recovery when AI assistance fails

When AI assistance is unavailable or returns unusable output, the application SHALL keep everything the employee entered, explain that assistance failed, and offer to retry or continue manually. The manual path MUST use the same review, confirmation, and validation rules.

#### Scenario: AI assistance unavailable
- **WHEN** AI assistance fails while processing a description
- **THEN** the application keeps the description and offers Retry and Continue manually

#### Scenario: Continue manually
- **WHEN** the employee chooses Continue manually
- **THEN** the application opens the review screen with the description retained, the category set to "Other / needs triage", and the area left for the employee to select

### Requirement: Mobile-first and accessible reporting

The reporting screens SHALL be usable on mobile-sized screens without horizontal scrolling. All interactive controls MUST be keyboard operable and have accessible labels.

#### Scenario: Mobile screen
- **WHEN** an employee reports an issue on a phone-sized screen
- **THEN** every step can be completed without horizontal scrolling

#### Scenario: Keyboard and assistive technology
- **WHEN** an employee uses a keyboard or screen reader
- **THEN** every control can be reached, identified, and operated

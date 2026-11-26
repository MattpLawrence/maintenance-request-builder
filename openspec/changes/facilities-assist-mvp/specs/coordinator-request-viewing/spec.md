# Spec Delta

## Purpose

Lets facilities coordinators browse and inspect submitted maintenance requests, showing that WorkOrder Express produces structured, actionable requests without adding maintenance-management workflows.

## ADDED Requirements

### Requirement: Request list

The application SHALL show coordinators a list of saved requests, newest first. Each entry SHALL show the request identifier, submission time, area, category, and an excerpt of the description.

#### Scenario: Requests exist
- **WHEN** a coordinator opens the request list
- **THEN** every saved request is listed with its summary fields, newest first

#### Scenario: No requests
- **WHEN** a coordinator opens the request list and no requests are saved
- **THEN** the application shows a message that no requests have been submitted

### Requirement: Request detail

The application SHALL show the full details of a selected request: identifier, submission time, description, area, landmark, category, asset, reporter name, and company email.

#### Scenario: Request with an asset
- **WHEN** a coordinator opens a request that includes an asset
- **THEN** the detail view shows the asset

#### Scenario: Request without optional details
- **WHEN** a coordinator opens a request without an asset or landmark
- **THEN** the detail view labels each missing value as not provided

#### Scenario: Triage category
- **WHEN** a coordinator opens a request categorized as "Other / needs triage"
- **THEN** the detail view shows that category

### Requirement: Read-only coordinator view

The coordinator view MUST NOT allow editing, deleting, assigning, changing status, or adding notes to requests.

#### Scenario: Coordinator views details
- **WHEN** a coordinator views a request
- **THEN** no controls are available to change the request

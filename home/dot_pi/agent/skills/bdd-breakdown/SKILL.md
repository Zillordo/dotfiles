---
name: bdd-breakdown
description: Use only when manually invoked for a specific Atlassian Jira or Confluence task that needs FE-only BDD capability documentation and frontend scenario task planning.
disable-model-invocation: true
---

# BDD Breakdown

This skill is manually invoked only. Do not self-activate it from normal user requests; use it only when the user explicitly invokes the skill or explicitly asks to use this skill.

Use this skill to fetch an Atlassian source story/task and turn it into a living behaviour-driven specification plus a frontend-only, incremental, reviewable task breakdown.

The governing principles are:

- Capability is the primary planning unit and must be named after a user goal.
- Rule captures stable business constraints and expectations.
- Scenario is the primary specification unit, must use Given / When / Then, and must illustrate a concrete example of a Rule.
- Scenario task is the primary engineering delivery and review unit.
- Done is verified observable behaviour, not artifacts produced.
- We only implement frontend code. Delivery should be planned as complete frontend-visible behaviour slices, not as separate component, route, hook, state, API-client, styling, or test-only tasks.
- Backend/API/data dependencies may be captured as assumptions, blockers, contract needs, mocks, or risks, but not as implementation tasks for this breakdown.

## Required input

The user must provide an Atlassian source identifier:

- Jira issue key
- Jira issue URL
- Confluence page URL
- another Atlassian URL that contains the source story/specification

If no Atlassian task id or link is provided, ask for one before proceeding.

## Required workflow

### 1. Fetch the source from Atlassian

Use the Atlassian MCP to retrieve the source story/specification from the provided task id or link.

Fetch enough context to understand the behaviour, including where available:

- title and description
- acceptance criteria
- comments or discussion that clarify behaviour
- linked issues/pages
- attachments or referenced documentation summaries
- status, priority, labels, and ownership metadata if useful

If the Atlassian MCP is not authenticated or cannot fetch the source, stop and tell the user what is needed. Do not invent missing source material.

### 2. Normalize the source and understand user value

Create a normalized source analysis that extracts behaviourally relevant information:

- what main behaviour the work appears to enable
- user roles/personas
- added user value
- happy paths
- business rules
- permissions and access conditions
- defaults
- calculations
- formatting expectations
- persistence expectations visible to the user
- validation constraints
- empty, loading, unavailable, and error states
- dependencies and assumptions
- unresolved questions or contradictions
- implementation details that should not leak into the BDD spec

After analyzing the source and identifying the likely main behaviour, ask clarifying questions from a higher-level product and behaviour perspective before writing the final Capability, Scenarios, or task breakdown.

Do not start task breakdown before the Capability and core Scenarios are clear.

### 3. Clarification and interview protocol

Interview the user relentlessly until there is shared understanding of the behaviour.

Rules for clarification:

- Ask one question at a time.
- For each question, provide your recommended answer and briefly explain why.
- Walk down the design tree branch by branch, resolving dependencies between decisions before moving on.
- Focus first on main behaviour and user value, then rules, then edge cases, then implementation dependencies.
- If a question can be answered by exploring the Atlassian source, linked documentation, current codebase, or available project documentation, do that instead of asking the user.
- Do not ask the user to answer questions that are already answered by the source material.
- Continue asking clarifying questions until the Capability and core Scenarios are clear enough for a Product Owner, QA engineer, and frontend engineer to understand without translation.

Good clarification topics include:

- What user goal is this really enabling?
- What observable outcome proves the work is valuable?
- What is the smallest useful version of the behaviour?
- Which states are in scope for first delivery?
- Which defaults, permissions, copy, formatting, or validation rules are stable?
- What should happen in empty, loading, unavailable, and error states?
- Which behaviours are P1 value, P1 risk, P1 policy, P2, P3, or Later?
- Which backend/API/data behaviours are assumed to exist versus blocked or uncertain?

### 4. Identify or reframe the Capability

Create one Capability statement:

```text
Capability: <user-goal name>

  As a:    <user or role>
  I want:  <goal they want to accomplish>
  So that: <why it matters>
```

Capability naming rules:

- Prefer user outcomes, e.g. `Balance Chart`, `Export Account Statement`, `Approve Payment Batch`.
- Avoid page, route, component, endpoint, or technical names, e.g. `Dashboard`, `Transactions Page`, `Header Filter Panel`, `GET /balances`.
- If the `So that` line is weak or unclear, flag that the Capability may be at the wrong abstraction level.

If the source contains multiple unrelated user goals, split into multiple candidate Capabilities and ask the user which one to plan first unless the separation is obvious.

### 5. Extract Rules before Scenarios

Rules describe stable behavioural policy without implementation detail.

Capture rules for:

- defaults
- permissions and access conditions
- validation constraints
- formatting expectations
- calculations or formula-driven behaviour
- persistence expectations visible to the user
- policy or compliance constraints
- empty, loading, unavailable, or error conditions when stable

Format:

```text
Rule: <rule name>
- <observable business constraint>
- <observable business constraint>
```

Rules should not describe database tables, backend services, API internals, components, Redux state, events, or internal architecture unless those details are directly user-observable contractual behaviour.

### 6. Write Scenarios

Write concrete independent Scenarios using Given / When / Then as examples of Rules.

Every Scenario must be nested under, or explicitly linked to, the Rule it illustrates. If a Scenario touches multiple Rules, choose one primary Rule and note any secondary Rules.

Use the clarification protocol from section 3 for any Scenario whose behaviour is unclear. Do not finalize unclear Scenarios.

Scenario ID policy:

- Assign Scenario IDs once, in creation order.
- Never renumber Scenario IDs.
- Never reuse deleted Scenario IDs; deleted Scenarios leave gaps.
- Ordering in the specification is independent of Scenario numbering.
- Priority changes must not force Scenario renumbering.

Format under each Rule:

```text
Rule: <rule name>
- <observable business constraint>

[S1] Scenario: <short behaviour name> `<priority>`
Illustrates: <primary Rule name>
  Given <starting situation using the normalized persona name when a persona is involved>
  When  <one user or system event>
  Then  <observable outcome>
  And   <additional observable outcome, if needed>
```

Scenario rules:

- A Scenario should have at most 3-5 steps and one meaningful business event.
- `When` contains exactly one user or system event.
- Use `And` only in `Given` and `Then`.
- `Then` describes what the user, QA, or Product Owner can observe.
- Use the exact normalized role/persona names consistently in the Capability and Scenario `Given` steps; do not rename personas unless clarified.
- Do not use `Then` for database state, API response, internal event, queue message, implementation status, or hidden side effect.
- Every Scenario must be independent; it must not rely on another Scenario having run first.
- Cover happy paths, common variations, edge cases, permission boundaries, and error states where relevant.
- Prefer representative examples over enumerating every permutation.
- Split large Scenarios by rule, state variation, permission boundary, or error case.

Quality bar: a Product Owner, manager, frontend engineer, and QA engineer should all understand expected behaviour without translation.

### 7. Tag and prioritize Rules and Scenarios

Prioritization happens at the Rule level first and the Scenario level second.

Add tags where useful:

- `P1 value` — core user outcome
- `P1 risk` — high-risk or high-uncertainty behaviour
- `P1 policy` — permissions, controls, compliance, or critical constraints
- `P2` — common variations
- `P3` — edge cases and lower-value permutations
- `Later` — nice-to-have behaviour

Keep the specification grouped by Rules. Do not flatten File 2 into a priority-sorted Scenario list. Keep priority tags on Rules and Scenarios, and let File 3 task ordering carry delivery priority.

Recommended delivery order for File 3 tasks:

1. smallest usable happy path
2. default behaviour
3. high-risk rules and high-cost failure cases
4. permission or policy boundaries
5. common variations
6. error states and edge cases
7. lower-value permutations and nice-to-have behaviour

### 8. Break into frontend Scenario tasks

Before creating tasks, count the Scenarios. If the Capability has more than 10-12 Scenarios, propose splitting it into smaller Capabilities before writing tasks. Ask the user to confirm the split or explicitly keep the Capability together.

Create frontend engineering tasks scoped to Scenarios, not technical layers.

Grouping rules:

- Use one Scenario per task when the Scenario is self-contained or has unique Given state.
- Group 2-3 Scenarios only when they are tightly related, releasable together, and do not create dependency on unfinished work.
- A task must deliver end-to-end frontend-observable behaviour for the selected Scenario(s).
- A task must not end in a hidden, untestable, or unreleasable intermediate state.
- Do not create separate tasks for `build component`, `wire API`, `add state`, `add route`, `add tests`, or similar frontend layers unless they are framed under a Scenario task as implementation notes.
- If backend/API/data support is needed, capture it as a dependency, assumption, mock requirement, contract question, or risk. Do not create backend implementation tasks.
- Each task must include a status tag so finished and unfinished tasks can be tracked directly in the tasks document.
- Use one of these status tags only: `todo`, `in-progress`, or `done`.
- New breakdowns should normally start every task as `todo` unless the user or source material clearly indicates a different status.
- Do not duplicate Given / When / Then text in the task file. Tasks must reference Scenario IDs from the single specification in File 2.

Task format:

```text
Task <n>: [Sx] <task title>
Status: <todo | in-progress | done>
Priority: <priority tag>
Scenarios: [Sx], [Sy if grouped]
Specification references:
- Primary Scenario: [Sx] in `02-capability-rules-scenarios.md`
- Rule(s): <Rule name(s)>
Goal: <short user-value outcome>
Frontend scope:
- <frontend behaviour included>
Out of scope:
- <nearby behaviour intentionally deferred>
Dependencies / assumptions:
- <API/data/design/copy/permission/analytics dependency>
Implementation notes:
- <optional FE notes, without replacing behaviour-based scope>
Review / QA reference:
- Verify the referenced Scenario(s) in `02-capability-rules-scenarios.md`; do not duplicate Given / When / Then here.
Definition of done:
- Referenced Scenario passes end to end in the target frontend environment
- QA can verify the referenced Given / When / Then manually from File 2
- Product Owner can confirm the referenced Then matches expectation
- No regressions to previously delivered Scenarios in this Capability
```

## Output format

Always create a stable capability documentation folder using a relative path from the current working directory:

```text
docs/capabilities/<capability-slug>/
```

Slugify the Capability name with lowercase words separated by hyphens. These files are stable project documentation, not temporary working files.

Create exactly four markdown files:

```text
docs/capabilities/<capability-slug>/01-normalized-source.md
docs/capabilities/<capability-slug>/02-capability-rules-scenarios.md
docs/capabilities/<capability-slug>/03-scenario-tasks.md
docs/capabilities/<capability-slug>/04-open-questions-risks-tech-debt.md
```

### File 1: normalized source

`01-normalized-source.md` must include:

```markdown
# Normalized source: <Capability name or source title>

Original source: <Atlassian link or issue key>
Fetched at: <date/time if available>

## Source summary
- ...

## Main behaviour
- ...

## Added user value
- ...

## Behaviourally relevant details
- ...

## Source implementation details to avoid leaking into BDD
- ...

## Ambiguities or contradictions found in source
- ...
```

### File 2: capability, rules, and scenarios

`02-capability-rules-scenarios.md` must include the full specification grouped by Rule. Keep priority tags on Rules and Scenarios, but do not sort the specification as a flat priority list.

```markdown
# Behaviour-driven breakdown: <Capability name>

## Capability
Capability: <name>

  As a:    <role>
  I want:  <goal>
  So that: <benefit>

## Scenario ID policy
- Scenario IDs are assigned once in creation order.
- Scenario IDs are never renumbered or reused.
- Deleted Scenarios leave gaps.
- Specification ordering is independent of Scenario numbering.

## Rules and Scenarios
### Rule: <name> `<rule-priority>`
- ...

#### [S1] Scenario: <name> `<scenario-priority>`
Illustrates: <Rule name>
  Given ...
  When  ...
  Then  ...

#### [S2] Scenario: <name> `<scenario-priority>`
Illustrates: <Rule name>
Secondary Rules: <optional>
  Given ...
  When  ...
  Then  ...
```

### File 3: scenario tasks

`03-scenario-tasks.md` must include frontend Scenario tasks sorted by delivery priority:

```markdown
# Frontend Scenario tasks: <Capability name>

## Task 1: [S1] <task title>
Status: todo
Priority: ...
Scenarios: ...
Specification references:
- Primary Scenario: [S1] in `02-capability-rules-scenarios.md`
- Rule(s): ...
Goal: ...
Frontend scope:
- ...
Out of scope:
- ...
Dependencies / assumptions:
- ...
Implementation notes:
- ...
Review / QA reference:
- Verify the referenced Scenario(s) in `02-capability-rules-scenarios.md`; do not duplicate Given / When / Then here.
Definition of done:
- ...
```

### File 4: open questions, risks, and tech debt

`04-open-questions-risks-tech-debt.md` must include:

```markdown
# Open questions, risks, and tech debt: <Capability name>

## Open questions
### Blocking before scenario starts
- [Sx] ...

### Non-blocking / can continue
- ...

## Risks and anti-pattern checks
- ...

## Technical debt considerations
- Existing frontend debt that may affect this Capability: ...
- New debt risk introduced by shortcuts or deferred work: ...
- Debt that should be addressed before or during Scenario delivery: ...
- Debt intentionally accepted and why: ...
```

After creating the files, reply with:

- the folder path
- the four file paths
- a concise summary of the recommended first Scenario task
- the next clarification question if any behaviour is still unresolved

## Refinement mode

When the user asks to refine the breakdown:

1. Preserve Scenario IDs exactly: never renumber, never reuse deleted IDs, and assign new Scenarios the next unused ID.
2. Explain what changed and why.
3. Keep Rules and Scenarios aligned; every Scenario must remain linked to the Rule it illustrates.
4. Keep task files as references to Scenario IDs only; do not copy Given / When / Then into tasks.
5. Re-run the anti-pattern checks.
6. Re-check the capability sizing signal; if the Scenario count grows beyond 10-12, propose splitting the Capability before adding more tasks.
7. Update task grouping if Scenario scope changes.
8. Update task status tags when the user reports progress or completion.
9. Update the four stable capability documentation files rather than creating a duplicate capability folder, unless the user asks for a new version.

If the user provides feedback like `too technical`, `too broad`, `not reviewable`, or `not user-facing`, rewrite toward observable user behaviour and smaller frontend behaviour slices.

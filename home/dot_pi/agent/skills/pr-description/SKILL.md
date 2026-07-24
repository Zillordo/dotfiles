---
name: pr-description
description: Generate Bitbucket-ready pull request descriptions by comparing two git branches, defaulting to current branch against fxdev. Use when drafting PR descriptions, summarizing branch changes, explaining why/user value, high-level technical changes, low-level architecture/design, testing, risks, and optional diagrams.
compatibility: Requires a git repository. Optional diagram rendering depends on Bitbucket Cloud/Data Center plugins or image links.
---

# PR Description

Use this skill when the user asks for a PR description, PR summary, Bitbucket PR text, or a branch comparison summary.

## Defaults and inputs

- Default comparison: checked-out branch (`HEAD`) against `fxdev`.
- Use merge-base comparison, not a raw two-dot branch diff: `git diff $(git merge-base <base> <head>)..<head>`.
- Accept explicit inputs if provided by the user:
  - base/destination branch, e.g. `base=main`, `base=fxdev`, `destination=release/foo`
  - head/source branch, e.g. `head=feature/foo`
  - target platform, e.g. `Bitbucket Cloud`, `Bitbucket Data Center`
  - diagram preference, e.g. `no diagrams`, `Mermaid`, `PlantUML`, `image only`
- Ask a clarifying question only if the base branch cannot be resolved, the repo is unavailable, or the purpose of the change cannot be inferred safely.

## Evidence gathering workflow

1. Confirm you are in a git repository.
2. Run the helper script from the skill directory:

   ```bash
   /home/allan/.pi/agent/skills/pr-description/scripts/collect-pr-context.sh
   ```

   Optional forms:

   ```bash
   /home/allan/.pi/agent/skills/pr-description/scripts/collect-pr-context.sh fxdev HEAD
   /home/allan/.pi/agent/skills/pr-description/scripts/collect-pr-context.sh --base fxdev --head my-branch
   /home/allan/.pi/agent/skills/pr-description/scripts/collect-pr-context.sh --base fxdev --head HEAD --include-diff
   ```

3. Inspect changed files and focused diffs as needed. Do not rely only on filenames.
4. Read key changed files when necessary to understand architecture/design, validation, and user impact.
5. Optionally, when the changed files, branch name, tickets, or code behavior appear related to a documented capability, look in `/home/allan/Documents/work/fidoo-fx-fe/docs/capabilities` for the relevant capability specification. Use it only as additional context for the `Why`, intended user value, constraints, and non-goals; do not force capability context when the PR is unrelated.
6. Use commit messages, branch name, issue keys, tests, code changes, and any relevant capability specification as evidence. Do not invent business reasoning; if the why is not clear, state what is known and ask for confirmation.

## What the PR description should contain

Prefer a short, reviewer-focused Bitbucket Markdown description. The goal is to explain intent and design quickly, not repeat the diff. Default to roughly 50% shorter than a typical detailed PR description; include only details that materially help review.

Required sections:

```markdown
## Why

Explain the reason for the change: bug fixed, user value added, operational risk reduced, or technical constraint addressed. Mention linked ticket keys if found. When relevant, use matching capability specifications from `/home/allan/Documents/work/fidoo-fx-fe/docs/capabilities` as optional context for intended user value and constraints.

## High-level technical changes

- Summarize the important implementation changes by behavior/component, not file-by-file.
- Include API/data/model/state changes when relevant.
- Mention removed code, refactors, or dependency changes only when review-relevant.

## Technical design / low-level architecture

Describe how the solution is structured:
- affected modules/components and their responsibilities
- data/control flow
- key abstractions, interfaces, hooks, stores, services, or API boundaries
- important error states, edge cases, and trade-offs
- why this design was chosen if the diff gives enough evidence
```

Strongly recommended sections when applicable:

```markdown
## Validation

- Tests run or added
- Manual verification steps
- Screenshots/videos for UI changes

## Risks and rollout

- Known risks and mitigations
- Migration/config/feature-flag impact
- Rollback notes

## Review notes

- Files or flows reviewers should focus on
- Intentional non-goals
- Follow-up work
```

## Length and specificity guidance

Default to compact PR descriptions, about 50% shorter than a conventional detailed write-up:

- Small PR: 75-150 words.
- Normal feature/fix: 150-350 words.
- Large or cross-cutting PR: 350-600 words, with bullets and only rarely a diagram.
- Prefer short bullets over paragraphs.
- Keep `Why` specific but brief: one short paragraph is usually enough.
- Keep technical changes high-level: group by component or flow; avoid a file-by-file changelog.
- Keep low-level architecture to the minimum reviewers need to understand the approach and review focus.
- Avoid repeating the same point across `High-level technical changes`, `Technical design`, and `Review notes`.
- Use "Unknown / needs confirmation" rather than guessing product intent, metrics, rollout, or ticket context.

## Diagram guidance for Bitbucket

Bitbucket supports Markdown in PR descriptions. Safe, portable formatting: headings, bullets, tables, links, images, and fenced code blocks. Do not depend on arbitrary HTML.

Diagram rendering depends on the Bitbucket environment:

- Bitbucket Cloud: standard Markdown does not reliably render Mermaid/PlantUML diagrams inside PR descriptions by default. Marketplace apps or browser extensions may render fenced `mermaid` blocks, but reviewers must have that support.
- Bitbucket Data Center: Markdown is CommonMark-based and supports images. PlantUML can be displayed by linking to a PNG generated by a PlantUML server, or by installed plugins. Mermaid/PlantUML plugins may add native rendering.
- Most reliable fallback for any Bitbucket PR: include an image link:

  ```markdown
  ![Architecture overview](https://example.com/path/to/diagram.png)
  ```

When a diagram helps, produce one of these:

1. `mermaid` source block for teams with Mermaid rendering:

   ````markdown
   ```mermaid
   flowchart LR
     UI[UI component] --> Hook[Hook/store]
     Hook --> API[API client]
     API --> Backend[Backend endpoint]
   ```
   ````

2. PlantUML source block or image URL for teams with PlantUML support:

   ````markdown
   ```plantuml
   @startuml
   actor User
   User -> UI: action
   UI -> Service: request
   Service --> UI: result
   @enduml
   ```
   ````

3. Image-only fallback when rendering support is unknown.

Add a diagram only if it clarifies a multi-component flow, async sequence, state machine, dependency boundary, or cross-cutting design. Do not add diagrams for simple one-component fixes.

## Output format

Return:

1. A very short research/evidence note only if useful: compared branches and major changed areas.
2. A suggested PR title.
3. A ready-to-copy Bitbucket Markdown PR description.
4. Optional "needs author confirmation" bullets when the why, validation, or rollout cannot be proven from the diff.

Do not include lengthy evidence notes by default; prioritize the copy-pasteable PR description.

Use this template as a starting point: [assets/bitbucket-pr-template.md](assets/bitbucket-pr-template.md).

---
name: runtime-debugger
description: Hypothesis-driven debugging that
  can instrument both frontend and backend code with runtime logs, collects evidence through user reproduction,
  and fixes only with 100% confidence from log proof. Never guesses or fixes blindly.
allowed-tools: bash read write edit ask_user_question
---

# Debug Mode

An interactive debugging tool. Instead of
immediately generating a fix, the agent explores the codebase, generates multiple
hypotheses, instruments code with runtime logs, asks the user to reproduce the bug,
then analyzes collected runtime data to pinpoint the root cause. Fixes are applied
only when evidence is conclusive.

## Important: Use Relative Paths

**Always use relative paths for project files** (e.g., `.pi/tmp/debug/`) in Bash commands.
The bundled server script lives in the global Pi skill directory and may be invoked with
`~/.pi/agent/skills/runtime-debugger/scripts/server.cjs`.

## How to Run

In Pi, type:

```
/skill:runtime-debugger
```

Then describe the bug you're seeing. The skill will guide you through a structured
debugging session — generating hypotheses, instrumenting code with runtime logs,
and asking you to reproduce the issue. You'll interact via clickable prompts at
each step.

**Prerequisites**: Your app's dev server should be running so you can reproduce
the bug in the browser.

## When to Use

- Bugs you can reproduce but can't explain from reading code alone
- Regressions where something used to work
- Race conditions and timing issues
- Stale state, closure bugs, or async/await problems
- Any bug where standard agent fixes keep failing or produce speculative rewrites

## Core Principles

1. **Never fix without runtime evidence** — code reading alone is insufficient
2. **Hypothesize first, instrument second** — every log must test a specific theory
3. **Minimal, targeted fixes** — aim for 2–3 line changes, not speculative rewrites
4. **Iterate until proven** — multiple rounds are expected; more data → better fixes
5. **Clean up completely** — no debug code survives past verification

---

## Workflow

### Phase 1: Explore & Hypothesize

Before touching any code:

1. **Read the relevant source files** — understand the code paths, data flow, and
   component hierarchy involved in the reported bug
2. **Generate 3–5 specific, testable hypotheses** about WHY the bug occurs

Each hypothesis must be:

- Testable via runtime instrumentation (what log would confirm/reject it?)
- Specific about the mechanism (not vague like "something is wrong with state")
- Labeled with a letter ID

Present hypotheses to the user:

```
## Hypotheses

A: The filter state is captured by a stale closure from the initial render
B: The async fetch resolves after unmount, updating state on a dead component
C: Two concurrent requests race — the slower response overwrites the faster one
D: The React Query cache key doesn't include the filter params, returning stale data
```

### Phase 2: Start Debug Server

The debug server (bundled at `~/.pi/agent/skills/runtime-debugger/scripts/server.cjs`) bridges
browser runtime → log file → agent analysis.

Start and verify:

```bash
node ~/.pi/agent/skills/runtime-debugger/scripts/server.cjs 3333 .pi/tmp/debug &
sleep 1 && curl -sf http://localhost:3333/health && echo " server ready"
```

If port 3333 is busy, try 3334, 3335, etc. Remember the port used.

Logs are written to `.pi/tmp/debug/debug.log`.

### Phase 3: Instrument Code

Insert fetch-based log calls at strategic locations. **Every log must map to at
least one hypothesis.**

Each probe is a **two-line block**:

1. `// __DEBUGGING__ HYPOTHESIS:X` — debug marker with hypothesis tag
2. The fetch call with a trailing `// __DEBUGGING__` comment

Cleanup removes all lines containing `__DEBUGGING__`.

**Template:**

```typescript
// __DEBUGGING__ HYPOTHESIS:A
fetch("http://localhost:3333/ingest", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    id: "log_" + Date.now() + "_LABEL",
    timestamp: Date.now(),
    location: "FILE:LINE",
    message: "DESCRIPTION",
    data: { KEY: VALUE },
    sessionId: "SESSION",
    runId: "run1",
    hypothesisId: "A",
  }),
}).catch(() => {}); // __DEBUGGING__
```

Replace `LABEL`, `FILE:LINE`, `DESCRIPTION`, `KEY:VALUE`, `SESSION`, and
`hypothesisId` with actual values. The `LABEL` suffix on `id` should be a short
snake_case tag (e.g. `filter_state`, `fetch_response`, `mount_check`).

**Instrumentation rules:**

- Every probe MUST follow the two-line pattern: `// __DEBUGGING__ HYPOTHESIS:X`, then
  the fetch line ending with `// __DEBUGGING__`
- Include `hypothesisId` matching a named hypothesis letter
- Use `runId: "run1"` initially; increment for subsequent rounds (`"run2"`, etc.);
  use `"post-fix"` after applying a fix
- **Never log secrets** (tokens, passwords, API keys, PII)
- Place **2–8 probes** per round — prefer fewer, more targeted logs
- If you think you need more than 8, narrow your hypotheses first

**Where to place logs:**

- Function entry with key parameters
- Function exit / return values
- Before and after critical operations (fetches, state updates, cache reads)
- Branch execution paths (which if/else/case ran)
- Values at suspected error points
- State snapshots before and after mutations

### Phase 4: Reproduce

Clear any previous log data:

```bash
rm -f .pi/tmp/debug/debug.log
```

Then tell the user exactly what to do. Provide a short numbered list of
reproduction steps. Keep it action-oriented and specific.

Remind the user to restart their dev server / refresh the page if the instrumented
code needs to be recompiled (HMR should handle most React changes automatically).

**Always end with `AskUserQuestion`** to collect the reproduction result — present
clickable options instead of asking the user to type:

```
AskUserQuestion:
  question: "What happened when you followed the reproduction steps?"
  header: "Repro result"
  options:
    - label: "Bug reproduced"
      description: "I saw the bug — logs should be captured"
    - label: "Already working"
      description: "The bug didn't happen — it seems fixed already"
    - label: "Different error"
      description: "Something else went wrong instead"
  multiSelect: false
```

Map responses:

- **"Bug reproduced"** → proceed to Phase 5
- **"Already working"** → read logs anyway to confirm, then skip to Phase 8 cleanup
- **"Different error"** → ask follow-up for details, reassess hypotheses

### Phase 5: Analyze Runtime Data

After the user selects **"Bug reproduced"**:

1. Read `.pi/tmp/debug/debug.log` — it contains NDJSON (one JSON object per line)
2. If the file is **empty or missing**: the instrumented code paths weren't hit.
   Ask the user to verify the reproduction steps and try again.
3. Evaluate **every hypothesis** against the log evidence:

```
| Hypothesis | Verdict      | Evidence                                              |
|------------|-------------|-------------------------------------------------------|
| A          | CONFIRMED   | log_...filter_state shows filters=[] when ["date"] expected |
| B          | REJECTED    | log_...unmount_check shows component still mounted     |
| C          | INCONCLUSIVE| Only one request logged — need logs at dedup layer     |
| D          | REJECTED    | log_...cache_key includes correct filter params        |
```

**Decision tree after analysis:**

- **Root cause confirmed** → proceed to Phase 6
- **All hypotheses rejected** → generate new hypotheses from different subsystems,
  add fresh instrumentation, return to Phase 4. This is normal — do NOT guess.
- **Hypothesis inconclusive** → add targeted logs to gather missing data, return
  to Phase 4

### Phase 6: Apply Fix

Only when log evidence conclusively confirms a root cause:

1. Implement a **minimal, targeted fix** — as few changed lines as possible
2. Reuse existing patterns and architecture in the codebase
3. **Keep all `__DEBUGGING__` instrumentation in place** — do not remove yet
4. Revert any speculative changes from rejected hypotheses

**Forbidden fixes** (these mask bugs, they don't fix them):

- `setTimeout` or artificial delays
- Broad `try/catch` that swallows errors
- Disabling features or functionality
- Adding redundant re-renders or force-updates as workarounds

### Phase 7: Verify Fix

1. Clear the log file:
   ```bash
   rm -f .pi/tmp/debug/debug.log
   ```
2. Update `runId` in all instrumentation to `"post-fix"`
3. Ask the user to reproduce the original bug scenario again, same steps as before
4. **Use `AskUserQuestion`** to collect the verification result:

   ```
   AskUserQuestion:
     question: "After reproducing the original scenario, is the bug fixed?"
     header: "Verify fix"
     options:
       - label: "Fixed"
         description: "The bug no longer occurs"
       - label: "Still broken"
         description: "Same bug still happens"
       - label: "New issue"
         description: "Original bug is gone but something else broke"
     multiSelect: false
   ```

5. After the user responds:
   - **Always read the post-fix logs** regardless of the answer
   - **"Fixed"** → compare before vs after logs, cite specific entries proving the fix
   - **"Still broken"** → return to Phase 5 with fresh data
   - **"New issue"** → ask follow-up, reassess whether the fix introduced a regression
6. **Do not claim success without log-based evidence or explicit user confirmation**

### Phase 8: Cleanup

Only after successful post-fix verification **or** explicit user confirmation that
the bug is fixed:

1. Remove **all** lines containing `__DEBUGGING__` from every instrumented file
2. Kill the debug server and remove the log directory:
   ```bash
   pkill -f "runtime-debugger/scripts/server.cjs" 2>/dev/null; rm -rf .pi/tmp/debug/
   ```
3. Provide a concise summary:
   - **Root cause** (1 sentence)
   - **Fix** (1 sentence)

---

## Log Payload Reference

```json
{
  "id": "log_1733456789000_filter_state",
  "timestamp": 1733456789000,
  "location": "TransactionsTable.tsx:42",
  "message": "filter state on render",
  "data": { "filters": ["date", "status"], "count": 3 },
  "sessionId": "debug-session-1",
  "runId": "run1",
  "hypothesisId": "A"
}
```

| Field          | Required | Notes                                 |
| -------------- | -------- | ------------------------------------- |
| `id`           | Yes      | `"log_" + timestamp + "_" + label`    |
| `timestamp`    | Yes      | `Date.now()`                          |
| `location`     | Yes      | `filename.tsx:lineNumber`             |
| `message`      | Yes      | Short description of what's captured  |
| `data`         | Yes      | The runtime values (the evidence)     |
| `sessionId`    | Yes      | Short label for this debug session    |
| `runId`        | Yes      | `"run1"`, `"run2"`, ..., `"post-fix"` |
| `hypothesisId` | Yes      | `"A"`, `"B"`, `"C"`, etc.             |

---

## Iteration Protocol

Debug Mode is designed to iterate. A typical session takes 2–4 rounds.

| Round | What happens                                                   |
| ----- | -------------------------------------------------------------- |
| 1     | Initial hypotheses → instrument → reproduce → analyze          |
| 2     | Refined hypotheses or more targeted logs → reproduce → analyze |
| 3     | Root cause confirmed → apply fix → verify with post-fix logs   |
| 4     | (If needed) Fix refined → verify again                         |

Between rounds:

- Always clear the log file before each reproduction
- Increment `runId` (`"run1"` → `"run2"` → `"run3"` → `"post-fix"`)
- Present an updated hypothesis verdict table after each analysis
- Only add/change instrumentation needed for the current round's questions

---

## Quick Reference: Agent Checklist

Before each phase transition, verify:

- [ ] **Phase 1 → 2**: At least 3 hypotheses generated and presented to user
- [ ] **Phase 2 → 3**: Debug server running and health check passes
- [ ] **Phase 3 → 4**: Every probe follows the two-line `__DEBUGGING__` pattern
- [ ] **Phase 4 → 5**: Log file cleared, user given repro steps, `AskUserQuestion` used
- [ ] **Phase 5 → 6**: At least one hypothesis CONFIRMED with cited log evidence
- [ ] **Phase 6 → 7**: Fix applied, all instrumentation still in place
- [ ] **Phase 7 → 8**: Post-fix logs read, before/after comparison made
- [ ] **Phase 8 done**: All `__DEBUGGING__` lines removed, server killed, logs deleted

---
name: frontend-research-monitor
description: Finds up-to-date frontend architecture, performance, platform, and case-study content from Frontend at Scale, frontend-case-studies, Engineering at Meta, Interop, and top engineering blogs. Use when the user wants current frontend case studies, recent engineering blog posts, topic-filtered frontend research, or a structured monthly digest with source links.
---

# Frontend Research Monitor

Use this skill to continuously discover and summarize **new, high-signal frontend content** from curated sources.

## What this skill covers

Primary sources:
- **Frontend at Scale**
- **frontend-case-studies** / related curated case-study indexes
- **Engineering at Meta**
- **Interop** updates (via web.dev and browser-engine announcements)
- **Best Engineering Blogs 2026** style sources, especially frontend-relevant company blogs such as GitHub, Stripe, Cloudflare, Netflix, Slack, Discord, Airbnb, Shopify, Vercel, Figma, Notion, Linear, etc.

## Main goal

Given a topic or broad area, this skill should:
1. Find **new content up to the current month**.
2. Filter toward **frontend-relevant** material.
3. Further filter toward the **user’s topic**, if specified.
4. Extract only the **most impactful findings**.
5. Produce a **structured digest** with:
   - title
   - source
   - publish date if available
   - why it matters
   - concise summary of findings
   - direct link to the source page
6. Prefer **primary sources** over commentary.

## When to use

Use this skill when the user asks for any of the following:
- latest frontend case studies
- recent frontend architecture articles
- new posts from engineering blogs
- updates from Frontend at Scale / Meta / Interop / engineering blogs
- staff-level frontend research
- monthly frontend digest
- topic-specific current frontend resources, e.g.:
  - React performance
  - server-driven UI
  - design systems
  - rendering performance
  - browser APIs
  - TypeScript migrations
  - micro-frontends
  - local-first / sync engines

## Output contract

Always return results in a structured format.

Preferred sections:

### 1. Scope
- Topic
- Time window
- Sources searched

### 2. New high-signal items
For each item:
- **Title**
- **Source**
- **Date**
- **Link**
- **Why it matters**
- **Key findings** (2-5 bullets)

### 3. Cross-source patterns
- 3-7 bullets of recurring themes

### 4. Optional shortlist
- “Read first” ranking if helpful

If the user asks for a machine-friendly result, output a Markdown table with columns:
- Source
- Title
- Date
- Topic
- Key finding
- Link

## Core workflow

### Step 1: Determine the topic filter
If the user provides a topic, use it directly.
Examples:
- "React performance"
- "design systems"
- "frontend architecture"
- "rendering"
- "micro-frontends"
- "sync engines"

If the user gives no topic, use broad frontend filters:
- architecture
- performance
- rendering
- browser/platform
- migrations
- design systems
- TypeScript
- frontend infrastructure
- developer tooling

### Step 2: Search source families separately
Prefer multiple focused searches instead of one broad search.

Suggested source families and search framing:

#### A. Frontend at Scale
Search for:
- site:frontendatscale.com topic + current year
- latest issues archive
- recent blog posts

#### B. frontend-case-studies
Search for:
- frontendcs.com current topic
- github repo updates
- additional case-study resources on the topic
- company-specific case studies if the index points indirectly

#### C. Engineering at Meta
Search for:
- site:engineering.fb.com frontend-related topic
- React / Relay / Hermes / MemLab / React Foundation / web performance topics

#### D. Interop / platform sources
Search for:
- site:web.dev Interop + current year
- site:webkit.org/blog frontend-relevant platform/performance features
- optionally Mozilla / Edge / Chrome announcements if needed for the topic

#### E. Best engineering blogs cohort
Use Draft.dev’s blog list as a discovery map, then search specific blogs directly.
Prioritize blogs with high frontend relevance:
- GitHub Engineering
- Cloudflare Blog
- Discord Engineering
- Airbnb Engineering
- Shopify Engineering
- Stripe Engineering
- Slack Engineering
- Netflix Tech Blog
- Figma blog / engineering posts
- Vercel blog
- Notion engineering / blog
- Linear blog when relevant

### Step 3: Filter aggressively
Only keep items that are:
- published recently enough for the requested window
- genuinely related to frontend, platform, or adjacent frontend architecture
- high signal, meaning one of:
  - implementation details
  - concrete architecture decisions
  - migration lessons
  - measurable performance insights
  - platform changes that affect frontend strategy

Filter out:
- generic AI hype
- recruiting posts
- shallow product announcements
- generic management articles unless directly relevant to frontend org/design
- interview-prep content unless the user explicitly asks for it

### Step 4: Extract the most impactful parts
Do not summarize entire articles evenly.
Instead, extract:
- the core architectural shift
- the new technique/tooling/platform capability
- the measurable impact
- the decision rationale
- what a staff-level frontend engineer should take away

### Step 5: Preserve citations
Every item must include a direct source link.
If possible, also include the exact page title and date.
Do not output unattributed claims.

## Research heuristics

### What counts as frontend-relevant
Include if it materially affects:
- UI architecture
- client runtime behavior
- rendering / layout / animation
- browser APIs
- JavaScript/TypeScript usage in product code
- data fetching/sync on the client
- SSR/streaming/hydration/navigation
- design systems and shared component infra
- observability / memory / performance of web apps

### What counts as high-impact
Prefer content with at least one of:
- concrete migration story
- benchmark or metric
- production incident or bottleneck
- new platform capability crossing interoperability threshold
- reusable architecture pattern
- strong explanation of tradeoffs

### Good summary shape
Each item should answer:
1. What changed?
2. Why should frontend engineers care?
3. What is the likely practical action?

## Default recency rule
Unless the user specifies otherwise:
- search for **this year and the previous year**
- prioritize **the current month** and **the last 90 days**
- when a source is sparse, include the latest still-relevant item and label it clearly

## Monthly digest mode
If the user asks for a monthly digest or ongoing update:
- group findings by source
- then provide a cross-source synthesis
- emphasize what is new this month
- mention sources with no meaningful frontend-relevant updates

## Maintenance / update behavior
When asked to update an existing digest or note:
1. Read the existing file first.
2. Keep prior entries unless the user asks for replacement.
3. Append only genuinely new items.
4. Avoid duplicate links and duplicate article titles.
5. Update a “Last updated” line with the current date.

## Example prompts this skill should handle well
- “Find the latest frontend architecture posts from these sources.”
- “Give me new case studies on React performance this month.”
- “Search Meta, Frontend at Scale, and Interop for local-first or sync updates.”
- “Build a monthly digest of new frontend-relevant engineering blog posts.”
- “Find new frontend case studies from top engineering blogs and summarize only the impactful parts.”

## Recommended tools
- Use `web_search` for discovery.
- Use `fetch_content` or `get_search_content` to read the full pages you plan to summarize.
- Prefer several focused searches over one broad one.
- If a source has an archive page, check the archive first.

## Quality bar
A good answer from this skill should feel like:
- a curated research brief
- not a link dump
- not a generic summary
- not a broad “top blogs” list

Be selective, current, and source-backed.

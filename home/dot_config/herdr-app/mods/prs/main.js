// Bitbucket pull requests through the bb CLI, for the repo of the focused
// pane. Scope picks assigned to me, my own, or everyone's. Status and Draft
// are tri-state filters: click once to include, again to exclude, again to
// clear. Filters become one server-side query.

import { View, div, svg } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { spaces, panes, focused, exec, theme, props } from "herdr";

const FIELDS = [
  "id", "state", "draft", "queued", "title", "updated_on", "author.display_name", "source.branch.name", "links.html.href",
  "participants.role", "participants.state",
].map((f) => `values.${f}`).join(",");
const REFRESH_MS = 60000;
const SCOPES = [
  ["assigned", "Assigned to me"],
  ["mine", "My PRs"],
  ["all", "Everyone"],
];
const STATES = [
  ["OPEN", "Open"],
  ["MERGED", "Merged"],
  ["DECLINED", "Declined"],
];

function location() {
  const space = spaces().find((s) => s.active), f = focused();
  const pane = f?.pane ? panes().find((p) => p.pane === f.pane) : null;
  const on = f?.pane === null ? (f.terminal?.includes("/") ? f.terminal.split("/")[0] : null) : space?.machine ?? null;
  return { cwd: pane?.cwd || f?.cwd || space?.folder, on };
}

// bb only infers the repo from a bitbucket.org remote, not from Bitbucket's
// ssh.bitbucket.org host, so the workspace and repo are passed explicitly.
async function repoArgs(where) {
  const r = await exec("git", ["remote", "get-url", "origin"], where).catch(() => null);
  const m = r?.code === 0 && r.stdout.trim().match(/bitbucket\.org[:/]([^/]+)\/([^/]+?)(?:\.git)?\/?$/);
  return m ? ["--workspace", m[1], "--repo", m[2]] : [];
}

function ago(iso) {
  const min = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60000));
  if (min < 60) return `${min}m`;
  if (min < 1440) return `${Math.round(min / 60)}h`;
  return `${Math.round(min / 1440)}d`;
}

const REVIEWS = [
  ["approved", "Approved"],
  ["changes", "Changes requested"],
  ["awaiting", "Awaiting review"],
];

// One bucket per PR: any change request wins, then any approval.
function reviewKey(pr) {
  const who = (pr.participants ?? []).filter((p) => p.role === "REVIEWER");
  if (who.some((p) => p.state === "changes_requested")) return "changes";
  if (who.some((p) => p.state === "approved")) return "approved";
  return who.length ? "awaiting" : "none";
}

function review(pr) {
  const who = (pr.participants ?? []).filter((p) => p.role === "REVIEWER");
  const approved = who.filter((p) => p.state === "approved").length;
  if (who.some((p) => p.state === "changes_requested")) return ["changes requested", "ansi1"];
  if (approved) return [`approved ${approved}/${who.length}`, "ansi2"];
  if (who.length) return ["awaiting review", "muted"];
  return null;
}

function status(pr) {
  if (pr.draft) return ["Draft", "muted"];
  return { OPEN: ["Open", "ansi4"], MERGED: ["Merged", "ansi2"], DECLINED: ["Declined", "ansi1"] }[pr.state] ?? [pr.state.toLowerCase(), "muted"];
}

// none -> include -> exclude -> none
const next = (v) => (v === undefined ? "in" : v === "in" ? "out" : undefined);

export default class Prs extends View {
  init(_props, cx) {
    this.scope = "assigned";
    this.status = { OPEN: "in" };
    this.draft = undefined;
    this.queued = undefined;
    this.reviews = {};
    this.dirty = false;
    this.menu = null;
    this.prs = [];
    this.me = null;
    this.loading = false;
    this.error = null;
    this.note = null;
    this.busyId = null;
    this.load(cx);
    const tick = () => cx.timer.after(REFRESH_MS, () => { this.load(cx); tick(); });
    tick();
  }

  query() {
    const q = [];
    if (this.scope === "assigned") q.push(`reviewers.account_id="${this.me}"`);
    if (this.scope === "mine") q.push(`author.account_id="${this.me}"`);
    const inc = STATES.filter(([s]) => this.status[s] === "in").map(([s]) => `state="${s}"`);
    if (inc.length) q.push(inc.length === 1 ? inc[0] : `(${inc.join(" OR ")})`);
    for (const [s] of STATES) if (this.status[s] === "out") q.push(`state!="${s}"`);
    if (this.draft) q.push(`draft=${this.draft === "in"}`);
    if (this.queued) q.push(`queued=${this.queued === "in"}`);
    return q.join(" AND ");
  }

  load(cx) {
    if (this.loading) return;
    const { cwd, on } = location();
    if (!cwd) { this.error = "No folder to read the repository from."; return cx.notify(); }
    this.loading = true;
    this.dirty = false;
    cx.spawn(async (cx) => {
      try {
        const where = { cwd, on };
        if (!this.me && this.scope !== "all") {
          const u = await exec("bb", ["api", "-X", "GET", "/user"], where);
          this.me = JSON.parse(u.stdout).account_id;
        }
        const q = this.query();
        const args = ["api", "-X", "GET", "/repositories/{workspace}/{repo}/pullrequests",
          "-f", "pagelen=50", "-f", "sort=-updated_on", "-f", `fields=${FIELDS}`, ...(q ? ["-f", `q=${q}`] : []),
          ...(await repoArgs(where))];
        const r = await exec("bb", args, where);
        if (r.code !== 0) throw new Error((r.stderr || r.stdout).trim().split("\n")[0]);
        this.prs = this.byReview(JSON.parse(r.stdout).values ?? []);
        this.error = null;
      } catch (e) {
        this.error = String(e.message ?? e);
      } finally {
        this.loading = false;
        if (this.dirty) this.load(cx);
        cx.notify();
      }
    });
    cx.notify();
  }

  // Review state is not queryable server-side, so it filters what was fetched.
  byReview(list) {
    const inc = REVIEWS.filter(([k]) => this.reviews[k] === "in").map(([k]) => k);
    const out = REVIEWS.filter(([k]) => this.reviews[k] === "out").map(([k]) => k);
    return list.filter((pr) => {
      const k = reviewKey(pr);
      return (!inc.length || inc.includes(k)) && !out.includes(k);
    });
  }

  // A changed filter reloads. A load already running is not interrupted:
  // it starts one more load as soon as it finishes.
  reload(cx) {
    this.prs = [];
    if (this.loading) {
      this.dirty = true;
      return cx.notify();
    }
    this.load(cx);
  }

  open(pr) {
    const url = pr.links?.html?.href;
    if (url) exec("xdg-open", [url]).catch(() => {});
  }

  checkout(pr, cx) {
    if (this.busyId) return;
    const { cwd, on } = location();
    this.busyId = pr.id;
    this.note = null;
    cx.spawn(async (cx) => {
      try {
        const where = { cwd, on };
        const r = await exec("bb", ["pr", "checkout", String(pr.id), ...(await repoArgs(where))], where);
        const out = (r.stderr || r.stdout).trim().split("\n").pop();
        this.note = r.code === 0 ? `Checked out ${pr.source?.branch?.name}` : `Checkout failed: ${out}`;
      } catch (e) {
        this.note = `Checkout failed: ${e}`;
      } finally {
        this.busyId = null;
        cx.notify();
      }
    });
    cx.notify();
  }

  statusSummary() {
    const parts = STATES.flatMap(([s, label]) => (this.status[s] === "in" ? [label] : this.status[s] === "out" ? [`not ${label}`] : []));
    if (this.draft) parts.push(this.draft === "in" ? "Draft" : "not Draft");
    if (this.queued) parts.push(this.queued === "in" ? "Queued" : "not Queued");
    return parts.length ? parts.join(", ") : "any";
  }

  reviewSummary() {
    const parts = REVIEWS.flatMap(([k, label]) => (this.reviews[k] === "in" ? [label] : this.reviews[k] === "out" ? [`not ${label}`] : []));
    return parts.length ? parts.join(", ") : "any";
  }

  button(id, label, t, onClick, enabled = true) {
    return div().id(id).h(24).px(10).flex().items_center().rounded(6).text_size(12)
      .bg(enabled ? t.raised : t.chrome).text_color(enabled ? t.foreground : t.dim)
      .border_1().border_color(t.border)
      .when(enabled, (e) => e.cursor_pointer().hover((s) => s.bg(t.hover)))
      .on_click((_e, cx) => { if (enabled) onClick(cx); })
      .child(label);
  }

  chip(id, label, active, t, onClick) {
    return div().id(id).h(26).px(10).flex().items_center().rounded(6).text_size(12).cursor_pointer()
      .bg(active ? t.selected : t.chrome)
      .text_color(active ? t.foreground : t.muted)
      .hover((s) => s.bg(t.hover))
      .on_click((_e, cx) => onClick(cx))
      .child(label);
  }

  dropdown(id, label, summary, t) {
    const open = this.menu === id;
    return div().id(`dd-${id}`).h(26).px(10).flex().items_center().gap(6).rounded(6).text_size(12).cursor_pointer()
      .bg(open ? t.selected : t.raised).border_1().border_color(t.border)
      .hover((s) => s.bg(t.hover))
      .on_click((_e, cx) => { this.menu = open ? null : id; cx.notify(); })
      .child(div().text_color(t.muted).child(`${label}:`))
      .child(div().text_color(t.foreground).child(summary))
      .child(div().text_color(t.dim).child(open ? "▴" : "▾"));
  }

  menuItem(id, label, value, t, onClick) {
    const mark = value === "in" ? "✓" : value === "out" ? "✕" : "";
    const color = value === "in" ? t.ansi2 : value === "out" ? t.ansi1 : t.dim;
    return h_flex().id(`mi-${id}`).h(28).px(8).gap(8).items_center().rounded(6).text_size(12).cursor_pointer()
      .hover((s) => s.bg(t.hover))
      .on_click((_e, cx) => onClick(cx))
      .child(div().w(14).text_color(color).child(mark))
      .child(div().flex_1().text_color(t.foreground).child(value === "out" ? `not ${label}` : label));
  }

  menuPanel(t) {
    if (this.menu === "review") {
      return v_flex().flex_none().p(4).gap(2).rounded(8).border_1().border_color(t.border).bg(t.raised).children(
        REVIEWS.map(([k, label]) => this.menuItem(k, label, this.reviews[k], t, (cx) => {
          const v = next(this.reviews[k]);
          if (v) this.reviews[k] = v; else delete this.reviews[k];
          this.reload(cx);
        })),
      );
    }
    const items = [
      ...STATES.map(([s, label]) => this.menuItem(s, label, this.status[s], t, (cx) => {
        const v = next(this.status[s]);
        if (v) this.status[s] = v; else delete this.status[s];
        this.reload(cx);
      })),
      this.menuItem("draft", "Draft", this.draft, t, (cx) => { this.draft = next(this.draft); this.reload(cx); }),
      this.menuItem("queued", "Queued", this.queued, t, (cx) => { this.queued = next(this.queued); this.reload(cx); }),
    ];
    return v_flex().flex_none().p(4).gap(2).rounded(8).border_1().border_color(t.border).bg(t.raised).children(items);
  }

  tag([label, color], t) {
    const ink = t[color];
    const bg = /^#[0-9a-f]{6}$/i.test(ink) ? `${ink}26` : t.chrome;
    return div().h(18).px(7).flex().items_center().rounded(9).text_size(11).bg(bg).text_color(ink).child(label);
  }

  row(pr, t) {
    const busy = this.busyId === pr.id;
    const stop = (_e, cx) => cx.stop_propagation();
    const dot = () => div().child("\u00b7");
    return v_flex().id(`pr-${pr.id}`).flex_none().w_full().px(10).py(8).gap(4).rounded(8).border_1().border_color(t.border).bg(t.raised)
      .cursor_pointer().hover((s) => s.bg(t.hover))
      .on_click(() => this.open(pr))
      .child(div().text_size(13).text_color(t.foreground).child(pr.title))
      .child(h_flex().gap(6).items_center().text_size(11).text_color(t.dim)
        .child(`#${pr.id}`).child(dot())
        .child(pr.author?.display_name ?? "").child(dot())
        .child(ago(pr.updated_on)).child(dot())
        .child(this.tag(status(pr), t))
        .when(pr.queued, (e) => e.child(this.tag(["Queued to merge", "ansi5"], t)))
        .when(pr.state === "OPEN" && review(pr), (e) => e.child(this.tag(review(pr), t))))
      .child(h_flex().gap(6).items_center()
        .child(div().flex_1().min_w(0).h(20).flex().items_center().text_size(11).text_color(t.muted).truncate().child(pr.source?.branch?.name ?? ""))
        .child(div().id(`checkout-${pr.id}`).size(20).flex_none().flex().items_center().justify_center().rounded(5)
          .text_color(busy ? t.dim : t.muted)
          .when(!this.busyId, (e) => e.cursor_pointer().hover((s) => s.bg(t.hover).text_color(t.foreground)))
          .on_mouse_down("left", stop)
          .on_click((_e, cx) => { cx.stop_propagation(); this.checkout(pr, cx); })
          .child(svg("mods/workspace-chrome/git-branch.svg").size(13))));
  }

  render() {
    const t = theme();
    const scopes = h_flex().gap(4).items_center()
      .children(SCOPES.map(([name, label]) => this.chip(`scope-${name}`, label, this.scope === name, t, (cx) => {
        if (this.scope === name) return;
        this.scope = name;
        this.reload(cx);
      })))
      .child(div().flex_1())
      .child(this.button("refresh", this.loading ? "…" : "Refresh", t, (cx) => this.load(cx), !this.loading));
    const filters = h_flex().gap(6).items_center()
      .child(this.dropdown("status", "Status", this.statusSummary(), t))
      .child(this.dropdown("review", "Review", this.reviewSummary(), t));
    const empty = this.error ? this.error : this.loading ? "Loading…" : "No pull requests.";
    // The new main layout embeds panels with bare: true and draws their frame itself.
    const bare = props()?.bare === true;
    return v_flex().id("prs").size_full().min_h(0).overflow_hidden().text_color(t.foreground).text_size(13)
      .when(!bare, (e) => e.rounded(10).bg(t.background).border_1().border_color(t.border))
      .child(v_flex().flex_none().p(8).gap(6).border_b(1).border_color(t.border)
        .child(scopes).child(filters).when(this.menu, (e) => e.child(this.menuPanel(t))))
      .when(this.note, (e) => e.child(div().flex_none().px(10).py(6).text_size(11).text_color(t.muted).child(this.note)))
      .child(this.prs.length
        ? v_flex().id("prs-list").flex_1().min_h(0).overflow_y_scrollbar().p(8).gap(8).children(this.prs.map((p) => this.row(p, t)))
        : div().flex_1().p(16).text_size(12).text_color(this.error ? t.blocked : t.dim).child(empty));
  }
}

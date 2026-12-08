// Which-key style leader menu. Opened by one key (mod.open:leader), it takes
// the keyboard, runs the action for the next key and closes. A row whose
// action is a list opens a submenu; Esc or backspace goes up one level.
// The popup covers the window, transparent, and draws its panel bottom right.

import { View, div } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { run, props, closeOverlay, openOverlay, theme, focused, layout } from "herdr";

const SECTIONS = [
  ["Tab", [
    ["c", "claude tab", () => run("tab.new", { argv: ["claude"] })],
    ["t", "new tab", () => run("tab.new")],
    ["x", "close tab", () => run("tab.close")],
    ["r", "rename tab", () => run("tab.rename")],
    ["n", "next tab", () => run("tab.next")],
    ["p", "previous tab", () => run("tab.prev")],
  ]],
  ["Agent", [
    ["]", "next agent", () => run("agent.next")],
    ["[", "previous agent", () => run("agent.prev")],
  ]],
  ["Worktree", [
    ["w", "worktree", [
      ["w", "new worktree", (f) => worktree(f, "new")],
      ["d", "remove worktree", (f) => worktree(f, "remove")],
    ]],
  ]],
  ["Space", [
    ["o", "new space", () => run("space.new")],
    ["e", "rename space", () => run("space.rename")],
    [">", "next space", () => run("space.next")],
    ["<", "previous space", () => run("space.prev")],
  ]],
  ["Pane", [
    ["h", "focus left", () => run("pane.go", { direction: "left" })],
    ["j", "focus down", () => run("pane.go", { direction: "down" })],
    ["k", "focus up", () => run("pane.go", { direction: "up" })],
    ["l", "focus right", () => run("pane.go", { direction: "right" })],
    ["v", "split right", () => run("pane.split", { direction: "right" })],
    ["s", "split down", () => run("pane.split", { direction: "down" })],
    ["z", "zoom", () => run("pane.zoom")],
    ["q", "close", () => run("pane.close")],
  ]],
  ["Panel", [
    ["f", "toggle files", () => togglePanel("files")],
    ["g", "toggle changes", () => togglePanel("changes")],
    ["m", "toggle pull requests", () => togglePanel("prs")],
  ]],
  ["App", [
    ["/", "picker", () => run("mod.open", { name: "picker" })],
    ["b", "toggle sidebar", () => run("layout.toggle", { id: "sidebar" })],
    ["y", "switch layout", () => run("layout.switch")],
    [",", "settings", () => run("app.settings")],
    ["?", "help", () => run("app.help")],
    ["=", "zoom in", () => run("app.zoom_in")],
    ["-", "zoom out", () => run("app.zoom_out")],
    ["0", "zoom reset", () => run("app.zoom_reset")],
  ]],
];
const ROWS = SECTIONS.flatMap(([, rows]) => rows);

function find(node, id) {
  if (node?.id === id) return node;
  for (const child of node?.children ?? []) {
    const found = find(child, id);
    if (found) return found;
  }
  return null;
}

// Same rule as the tab bar buttons: hide the panel when this one is already
// shown, otherwise select it and show the panel.
function togglePanel(id) {
  const root = layout();
  const panel = find(root, "panel");
  const body = find(root, "panel-body");
  if (!panel) return;
  if (!panel.hidden && body?.active === id) return run("layout.hide", { id: "panel" });
  run("layout.select", { stack: "panel-body", child: id });
  run("layout.show", { id: "panel" });
}

function worktree(f, action) {
  openOverlay({
    mod: "worktree",
    kind: "dialog",
    width: action === "new" ? 460 : 440,
    height: action === "new" ? 280 : 260,
    props: { space: f?.space, folder: f?.cwd, action },
  });
}

export default class Leader extends View {
  init(_props, cx) {
    this.from = focused();
    this.path = [];
    this.handle = cx.focus_handle();
    this.handle.focus();
    cx.timer.after(150, () => this.handle.focus());
  }

  close() {
    closeOverlay(props().overlay);
  }

  level() {
    return this.path.reduce((rows, k) => rows.find((r) => r[0] === k)[2], ROWS);
  }

  key(e, cx) {
    if (e.key === "escape" || e.key === "backspace") {
      if (!this.path.length) return e.key === "escape" ? this.close() : undefined;
      this.path.pop();
      cx.stop_propagation();
      return cx.notify();
    }
    const row = this.level().find((r) => r[0] === e.key);
    if (!row) return;
    cx.stop_propagation();
    if (Array.isArray(row[2])) {
      this.path.push(row[0]);
      return cx.notify();
    }
    this.close();
    row[2](this.from);
  }

  cap(key, t) {
    return div()
      .min_w(22)
      .h(20)
      .px(6)
      .flex()
      .items_center()
      .justify_center()
      .rounded(5)
      .bg(t.raised)
      .border_1()
      .border_color(t.border)
      .text_size(12)
      .font_semibold()
      .text_color(t.accent)
      .child(key);
  }

  row([key, label, action], t) {
    return h_flex()
      .gap(10)
      .items_center()
      .h(26)
      .child(this.cap(key, t))
      .child(div().flex_1().w(120).text_color(t.foreground).child(label))
      .child(div().text_color(t.dim).child(Array.isArray(action) ? "\u203a" : ""));
  }

  section(title, rows, t) {
    return v_flex()
      .gap(2)
      .child(div().text_size(11).font_semibold().text_color(t.dim).child(title.toUpperCase()))
      .children(rows.map((r) => this.row(r, t)));
  }

  render() {
    const t = theme();
    const bg = /^#[0-9a-f]{6}$/i.test(t.popover) ? `${t.popover}e6` : t.popover;
    const sub = this.path.length > 0;
    const parent = sub ? this.path.map((k) => ROWS.find((r) => r[0] === k)?.[1] ?? k).join(" \u203a ") : "";
    const sections = sub ? [[parent, this.level()]] : SECTIONS;
    // Two columns, filled so each holds about half the rows.
    const cols = [[], []];
    let used = 0;
    const total = sections.reduce((n, [, r]) => n + r.length + 1, 0);
    for (const sec of sections) {
      cols[used < total / 2 ? 0 : 1].push(sec);
      used += sec[1].length + 1;
    }
    const panel = h_flex()
      .items_start()
      .p(16)
      .gap(32)
      .rounded(12)
      .bg(bg)
      .border_1()
      .border_color(t.border)
      .shadow_lg()
      .text_size(13)
      .children(
        cols
          .filter((c) => c.length)
          .map((c) => v_flex().gap(14).children(c.map(([title, rows]) => this.section(title, rows, t)))),
      );
    const hint = sub ? "esc back" : "esc close";
    return v_flex()
      .id("leader")
      .track_focus(this.handle)
      .on_key_down((e, cx) => this.key(e, cx))
      .size_full()
      .justify_end()
      .items_end()
      .p(16)
      .child(
        v_flex()
          .gap(6)
          .items_end()
          .child(panel)
          .child(div().text_size(11).text_color(t.dim).child(`leader \u00b7 ${hint}`)),
      );
  }
}

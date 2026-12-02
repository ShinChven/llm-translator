import assert from "node:assert/strict";
import test from "node:test";
import { ICON_PATHS } from "../m3/components/iconPaths.ts";
import {
  ACTION_ICONS,
  DEFAULT_ACTION_ICON,
  actionIconLabel,
  normalizeActionIcon,
  searchActionIcons,
} from "./action-icons.ts";
import { BUILT_IN_ACTIONS } from "./constants.ts";

test("every action icon can be drawn without an icon font", () => {
  const icons = [
    ...ACTION_ICONS.map((icon) => icon.name),
    ...BUILT_IN_ACTIONS.map((action) => action.icon),
    DEFAULT_ACTION_ICON,
  ];
  assert.deepEqual(
    icons.filter((name) => !ICON_PATHS[name]),
    [],
  );
});

test("lists each icon once", () => {
  const names = ACTION_ICONS.map((icon) => icon.name);
  assert.equal(new Set(names).size, names.length);
});

test("keeps icon names as they are", () => {
  assert.equal(normalizeActionIcon("lightbulb"), "lightbulb");
  assert.equal(normalizeActionIcon(" code "), "code");
});

test("converts emoji saved by earlier versions", () => {
  assert.equal(normalizeActionIcon("✨"), "auto_awesome");
  assert.equal(normalizeActionIcon("📝"), "edit_note");
  assert.equal(normalizeActionIcon("💡"), "lightbulb");
  assert.equal(normalizeActionIcon("🌐"), "translate");
});

test("ignores variation selectors and skin tones on saved emoji", () => {
  assert.equal(normalizeActionIcon("🛠\uFE0F"), "build");
  assert.equal(normalizeActionIcon("🛠"), "build");
  assert.equal(normalizeActionIcon("✍\u{1F3FD}"), "edit");
  assert.equal(normalizeActionIcon("#\uFE0F\u20E3"), "tag");
});

test("falls back to the default icon", () => {
  for (const value of ["🦄", "", "not_an_icon", undefined, null, 42]) {
    assert.equal(normalizeActionIcon(value), DEFAULT_ACTION_ICON);
  }
});

test("finds icons by name words and keywords", () => {
  const names = (query: string) =>
    searchActionIcons(query).map((icon) => icon.name);
  assert.ok(names("idea").includes("lightbulb"));
  assert.ok(names("list").includes("format_list_bulleted"));
  assert.deepEqual(names("sticky note"), ["sticky_note_2"]);
  assert.equal(searchActionIcons("  ").length, ACTION_ICONS.length);
  assert.deepEqual(names("zzz"), []);
});

test("labels icons in sentence case", () => {
  assert.equal(actionIconLabel("sticky_note_2"), "Sticky note 2");
  assert.equal(actionIconLabel("help"), "Help");
});

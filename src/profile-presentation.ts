import type { Theme } from "@earendil-works/pi-coding-agent";
import {
  colorToOklch,
  matchesKey,
  oklchColor,
  sliceByColumn,
  truncateToWidth,
  visibleWidth,
  wrapTextWithAnsi,
  type KeybindingsManager,
  type SelectListTheme,
} from "@earendil-works/pi-tui";
import type { ModelSelection } from "./model-policy.ts";
import { safe } from "./thread.ts";

export type ProfilePanelTheme = Pick<Theme, "fg" | "style"> & {
  colors: Pick<Theme["colors"], "customMessageBg">;
};

export type ProfileKeys = Pick<KeybindingsManager, "matches" | "getKeys">;
/** Every profile screen opens as the same centered overlay, using 90% of the terminal rows. */
export const profileOverlay = (message: string) =>
  ({
    overlay: true,
    overlayOptions: { width: "90%", maxHeight: "90%", anchor: "center" },
    blocked: { kind: "question", message },
  }) as const;
export const profileRows = (tui: { terminal: { rows: number } }) =>
  Math.max(1, Math.floor(tui.terminal.rows * 0.9));

export const profileSelectTheme = (theme: Pick<ProfilePanelTheme, "fg">): SelectListTheme => ({
  selectedPrefix: (text) => theme.fg("accent", text),
  selectedText: (text) => theme.fg("accent", text),
  description: (text) => theme.fg("muted", text),
  scrollInfo: (text) => theme.fg("muted", text),
  noMatch: (text) => theme.fg("warning", text),
});

export const clamp = (value: number, maximum: number) => Math.max(0, Math.min(maximum, value));

/** The offset after a detail-scrolling key, or undefined for any other key. */
export function profileScroll(
  data: string,
  keys: ProfileKeys,
  offset: number,
  maximum: number,
  page: number,
): number | undefined {
  const step =
    data === "j"
      ? 1
      : data === "k"
        ? -1
        : keys.matches(data, "tui.select.pageDown")
          ? page
          : keys.matches(data, "tui.select.pageUp")
            ? -page
            : undefined;
  if (step !== undefined) return clamp(offset + step, maximum);
  if (matchesKey(data, "home")) return 0;
  if (matchesKey(data, "end")) return maximum;
}

export function profileCell(text: string, width: number): string {
  const clipped = truncateToWidth(text, width);
  return clipped + " ".repeat(Math.max(0, width - visibleWidth(clipped)));
}

/** Full-row neutral surface; restore it after foreground and truncation ANSI resets. */
export function profileRowPaint(theme: ProfilePanelTheme, width: number): (text: string) => string {
  const bg = oklchColor(colorToOklch(theme.colors.customMessageBg).l, 0, 0);
  const restoreBg = theme.style("", { bg }).replace("\x1b[49m", "");
  return (text) =>
    profileCell(text, width)
      .split("\x1b[0m")
      .map((part) => theme.style(part.replaceAll("\x1b[49m", restoreBg), { bg }))
      .join("\x1b[0m");
}

export function profileColumns(
  theme: ProfilePanelTheme,
  height: number,
  [left, leftWidth]: [string[], number],
  [right, rightWidth]: [string[], number],
): string[] {
  return Array.from(
    { length: height },
    (_, index) =>
      profileCell(left[index] ?? "", leftWidth) +
      theme.fg("border", " │ ") +
      profileCell(right[index] ?? "", rightWidth),
  );
}

/** Bordered, painted screen: title, body, then key hints under a divider. */
export function profileFrame(
  theme: ProfilePanelTheme,
  width: number,
  title: string,
  body: string[],
  footer: string[],
): string[] {
  const row = (text: string) =>
    theme.fg("border", "│") + ` ${profileCell(text, width - 4)} ` + theme.fg("border", "│");
  const edge = (left: string, text: string, right: string) =>
    theme.fg("border", left) +
    theme.fg("accent", truncateToWidth(text, width - 2)) +
    theme.fg("border", "─".repeat(Math.max(0, width - 2 - visibleWidth(text))) + right);
  return [
    edge("╭", title, "╮"),
    ...body.map(row),
    edge("├", "", "┤"),
    ...footer.map((line) => row(theme.fg("muted", line))),
    edge("╰", "", "╯"),
  ].map(profileRowPaint(theme, width));
}

/** Aligned label/value hierarchy; narrow panes keep wrapped values under their label. */
export function profileSettingLines(
  theme: ProfilePanelTheme,
  label: string,
  value: string,
  width: number,
  selected = false,
  metadata = "",
): string[] {
  if (metadata) value += ` · ${theme.fg("muted", metadata)}`;
  const prefix = selected ? "› " : "  ";
  const styledLabel = theme.style(label, { fg: selected ? "accent" : "text", bold: true });
  const column = 15;
  if (width >= 64) {
    const indent = 2 + column;
    const values = wrapTextWithAnsi(value, Math.max(1, width - indent));
    return values.map((line, index) =>
      index === 0
        ? `${prefix}${styledLabel}${" ".repeat(Math.max(1, column - visibleWidth(label)))}${line}`
        : " ".repeat(indent) + line,
    );
  }
  return [
    prefix + styledLabel,
    ...wrapTextWithAnsi(value, Math.max(1, width - 4)).map((s) => `    ${s}`),
  ];
}

/** One glyph per supported effort, rising from off to max. */
export const PROFILE_EFFORT_GLYPHS: Readonly<Record<ModelSelection["effort"], string>> = {
  off: "⦸",
  minimal: "◌",
  low: "◔",
  medium: "◑",
  high: "◕",
  xhigh: "●",
  max: "◉",
};

/** `◔ low` */
export function profileEffortLabel(effort: ModelSelection["effort"]): string {
  return `${PROFILE_EFFORT_GLYPHS[effort]} ${effort}`;
}

/** Token counts as `1m`, `500k`, `8.2k`; unknown or non-positive counts render blank. */
export function profileTokenCount(tokens: number | undefined): string {
  if (!tokens || !Number.isFinite(tokens) || tokens <= 0) return "";
  const units = [
    [1, ""],
    [1e3, "k"],
    [1e6, "m"],
  ] as const;
  const rounded = (scale: number) => {
    const value = tokens / scale;
    return value < 10 ? Number(value.toFixed(1)) : Math.round(value);
  };
  // Pick the unit after rounding so 999,500 becomes `1m`, not `1000k`.
  let index = tokens >= 1e6 ? 2 : tokens >= 1e3 ? 1 : 0;
  if (index < 2 && rounded(units[index][0]) >= 1000) index++;
  const [scale, unit] = units[index];
  return `${rounded(scale)}${unit}`;
}

/** `$input/output` per million tokens; all-zero cost is `$0` because zero may mean unknown. */
export function profilePrice(
  cost: Readonly<{ input: number; output: number }> | undefined,
): string {
  if (!cost) return "";
  const amount = (value: number) => String(Number(value.toFixed(3)));
  return cost.input === 0 && cost.output === 0
    ? "$0"
    : `$${amount(cost.input)}/${amount(cost.output)}`;
}

/**
 * Muted `provider/` and a bright id within `width`. The provider is truncated first (down to `…/`)
 * so the id stays visible; only an id too long on its own is truncated too.
 */
export function profileModelIdentity(
  theme: Pick<ProfilePanelTheme, "fg">,
  provider: string,
  id: string,
  width: number,
  idColor: "text" | "accent" = "text",
): string {
  // Plain clipping keeps each part inside its own color (truncateToWidth would insert resets).
  const clip = (text: string, room: number) =>
    visibleWidth(text) <= room ? text : room < 1 ? "" : `${sliceByColumn(text, 0, room - 1)}…`;
  if (width < 3) return theme.fg(idColor, clip(id, width));
  const providerRoom = Math.max(1, width - visibleWidth(id) - 1);
  return (
    theme.fg("muted", `${clip(provider, providerRoom)}/`) +
    theme.fg(idColor, clip(id, width - providerRoom - 1))
  );
}

const keyGlyphs: Readonly<Record<string, string>> = { enter: "⏎", escape: "⎋" };

/** A binding's keys for hints, with Enter/Escape as glyphs. */
export function profileKeyText(
  keys: Pick<KeybindingsManager, "getKeys">,
  action: Parameters<KeybindingsManager["getKeys"]>[0],
): string {
  return safe(
    keys
      .getKeys(action)
      .map((key) => keyGlyphs[key] ?? key)
      .join("/") || "unbound",
  );
}

/**
 * One chain row: the default shows its effort right-aligned, fallbacks read `↳ provider/id:effort`.
 * The first column holds the `❯` selection marker (blank when read-only); `right` replaces the
 * default's effort column (e.g. a staged effort) and `warning` is a short suffix after the id.
 */
export function profileChainRow(
  theme: Pick<ProfilePanelTheme, "fg">,
  target: ModelSelection,
  index: number,
  width: number,
  {
    selected = false,
    warning = "",
    right,
  }: { selected?: boolean; warning?: string; right?: string } = {},
): string {
  const color = selected ? "accent" : "text";
  const lead = `${selected ? theme.fg("accent", "❯") : " "} ${index ? theme.fg("muted", "↳ ") : ""}`;
  const tail = index ? theme.fg(color, `:${target.effort}`) : "";
  const suffix = warning ? theme.fg("warning", ` ⚠ ${warning}`) : "";
  const column = right ?? (index ? "" : theme.fg("muted", profileEffortLabel(target.effort)));
  const fixed =
    visibleWidth(lead) +
    visibleWidth(tail) +
    visibleWidth(suffix) +
    (column ? visibleWidth(column) + 2 : 0);
  const left = `${lead}${profileModelIdentity(theme, safe(target.provider), safe(target.id), Math.max(3, width - fixed), color)}${tail}${suffix}`;
  return column
    ? `${left}${" ".repeat(Math.max(2, width - visibleWidth(left) - visibleWidth(column)))}${column}`
    : left;
}

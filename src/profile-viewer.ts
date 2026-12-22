import type { Skill } from "@earendil-works/pi-coding-agent";
import { matchesKey, visibleWidth, wrapTextWithAnsi, type Component } from "@earendil-works/pi-tui";
import {
  clamp,
  profileChainRow,
  profileColumns,
  profileFrame,
  profileRowPaint,
  profileScroll,
  profileSettingLines,
  type ProfileKeys,
  type ProfilePanelTheme,
} from "./profile-presentation.ts";
import {
  isEmptyGrant,
  profileOverview,
  profileOverviewValue,
  profileSettingLabels,
  profileSettingHelp,
  profileSettingFields,
  type ProfileSetting,
} from "./profile-overview.ts";
import { safe } from "./thread.ts";
import { rawProfile } from "./profile-config.ts";
import { resolveProfileCatalog, type Profile, type ProfileCatalog } from "./profiles.ts";

export const profileToolPolicy =
  "Profile tools are maximum allowlists, not requirements. Admission intersects callable parent builtins without activating tools. Command context has no callable-tool dispatcher: effective tools are unknown here. Active declarations are not proof of callability. General inherits available parent skills and callable builtins within its ceiling, not parent instructions/history; only operator-reviewed leaf tools may be forwarded and callers coordinate concurrent writes. Leaf grants assert trusted code, not a sandbox. Inspect task snapshot tools, leafTools, skills and capabilityDenials for admitted grants.";

/** `line` is pre-rendered and already fits the detail width. */
type DetailLine = { text: string; heading?: boolean; line?: string };

function details(
  profile: Profile,
  panel: ProfileSetting,
  theme: ProfilePanelTheme,
  width: number,
): DetailLine[] {
  const list = (items: readonly string[] | undefined) =>
    items?.length ? items.join(", ") : "none";
  const known = new Set([
    "name",
    "description",
    "prompt",
    "tools",
    "skills",
    "leafTools",
    "spawn",
    "coordination",
    "models",
    "model",
    "prewalk",
    "fallback",
  ]);
  const heading = (text: string): DetailLine => ({ text, heading: true });
  const value = (text: string): DetailLine => ({ text });
  const structured = (label: string, item: unknown, indent = ""): DetailLine[] => {
    if (Array.isArray(item))
      return [
        value(`${indent}${label}:${item.length ? "" : " none (empty grant)"}`),
        ...item.flatMap((entry, index) =>
          structured(`Selection ${index + 1}`, entry, indent + "  "),
        ),
      ];
    if (item && typeof item === "object")
      return [
        value(`${indent}${label}:`),
        ...Object.entries(item).flatMap(([key, entry]) => structured(key, entry, indent + "  ")),
      ];
    return [value(`${indent}${label}: ${String(item)}`)];
  };
  if (panel === "description" || panel === "prompt")
    return [
      heading(panel === "description" ? "Description" : "Instructions (prompt)"),
      value(profile[panel]),
    ];
  if (panel === "route")
    return [
      heading("Models"),
      value("Default and ordered fallbacks (routing, not grants)"),
      ...(profile.fallback?.length
        ? profile.fallback.map((target, index) => ({
            text: "",
            line: profileChainRow(theme, target, index, width),
          }))
        : [
            value(
              `No chain · ${profile.prewalk ? `Prewalk: ${profile.prewalk.provider}/${profile.prewalk.id} · ${profile.prewalk.effort}` : "Advanced default / selected parent model route applies."}`,
            ),
          ]),
      value("Unavailable targets may be skipped; runtime admission still applies."),
    ];
  if (panel === "tools")
    return [
      heading("Tools"),
      value(`Tools ceiling: ${list(profile.tools)}`),
      value("Callable tools: unknown in command context; inspect admitted task tools."),
      ...(profile.name === "general"
        ? [
            value(
              "Inheritance: available parent skills and callable builtins; no parent instructions/history.",
            ),
          ]
        : []),
    ];
  if (panel === "skills")
    return [
      heading("Skills (exact paths)"),
      ...(profile.skills.length ? profile.skills.map(value) : [value("none")]),
    ];
  if (panel === "delegation")
    return [
      heading("Delegation"),
      value(`Spawn ceiling: ${list(profile.spawn)}`),
      value(`Coordination: ${list(profile.coordination)}`),
    ];
  if (panel === "leafTools")
    return [
      heading("Reviewed tools (leafTools)"),
      value(
        `Reviewed leaf ceiling: ${list(profile.leafTools)} (shared writes; trusted code, not sandboxed)`,
      ),
    ];
  return [
    heading("Advanced · model policy"),
    ...(profile.fallback
      ? [
          value("Default is the first entry in Models."),
          ...structured(
            "Unchained route (only when chaining is bypassed/disabled)",
            profile.model ?? "selected parent model",
          ),
        ]
      : structured("Model default", profile.model ?? "selected parent model")),
    ...structured("Models grant", profile.models ?? "no explicit override grant"),
    ...structured("Prewalk", profile.prewalk ?? "off"),
    ...Object.entries(profile)
      .filter(([key]) => !known.has(key))
      .map(([key, item]) => value(`${key}: ${JSON.stringify(item)}`)),
    value(
      "Admission also applies parent/ancestry, model availability and capacity checks. This viewer grants nothing.",
    ),
  ];
}

/** Read-only snapshot consumer; no fixed role count or policy defaults in the renderer. */
export function createProfileViewer(
  profiles: readonly Profile[],
  theme: ProfilePanelTheme,
  keys: ProfileKeys,
  requestRender: () => void,
  done: () => void,
  availableRows: () => number,
  options: {
    initialRole?: string;
    edit?: (name: string) => void;
    catalog?: Pick<
      ProfileCatalog,
      "provenance" | "globalPath" | "projectPath" | "projectSpawnTargets"
    > &
      Partial<Pick<ProfileCatalog, "global" | "project">>;
    trusted?: boolean;
    availableSkills?: readonly Skill[];
  } = {},
): Component {
  let selected = Math.max(
    0,
    profiles.findIndex((profile) => profile.name === options.initialRole),
  );
  let offset = 0;
  let viewport = 1;
  let maximum = 0;
  let compact = true;
  let focus: "profiles" | "settings" = "profiles";
  let setting: ProfileSetting = "description";
  let panel: ProfileSetting | undefined;
  let settingKeys: ProfileSetting[] = [];
  let follow = true;
  const visibleSettings = new Set<ProfileSetting>();
  const scrollPositions = new Map<string, number>();
  let renderWidth = 0;
  const component: Component = {
    capturesViewportInput: true,
    render(width) {
      width = Math.max(0, width);
      renderWidth = width;
      visibleSettings.clear();
      const height = Math.max(1, Math.floor(availableRows()));
      const close = keys.getKeys("tui.select.cancel").join("/") || "unbound";
      const confirm = safe(keys.getKeys("tui.select.confirm").join("/") || "unbound");
      const fallback = () =>
        [`Profiles · ${safe(close)}: close`, "Resize for details"]
          .slice(0, height)
          .map(profileRowPaint(theme, width));
      compact = true;
      if (width < 24) return fallback();
      const inner = width - 4;
      const wide = width >= 88;
      const leftWidth = wide ? Math.min(28, Math.floor(inner / 3)) : inner;
      const rightWidth = wide ? inner - leftWidth - 3 : inner;
      const footer = [
        `Tab: ${focus} · ↑↓ ${focus === "settings" && panel ? "scroll" : "select"} · j/k scroll · PgUp/Dn · Home/End`,
        "1 Profile · 2 Model · 3 Access · 4 Advanced",
        `${confirm}: ${panel ? "read-only" : focus === "profiles" ? "settings" : "open"} · ${options.edit ? "e: edit · " : ""}${safe(close)}: back/close · callable tools unknown here`,
      ].flatMap((line) => wrapTextWithAnsi(line, inner));
      // Frames, divider and hints are reserved before assigning any viewport rows.
      const bodyHeight = height - 3 - footer.length;
      const detailHeight = wide ? bodyHeight : bodyHeight - 2;
      if (detailHeight < 4) return fallback();
      viewport = detailHeight - 6;
      if (viewport < 1) return fallback();
      compact = false;
      const profile = profiles[selected];
      const name = profile ? safe(profile.name).replaceAll("\n", " ") : "No selection";
      const provenance = profile && options.catalog?.provenance[profile.name];
      const roleRows = Math.max(1, bodyHeight - 6);
      const start = Math.max(0, selected - roleRows + 1);
      const roster = wide
        ? [
            theme.fg("muted", `Profiles · ${profiles.length}`),
            ...profiles
              .slice(start, start + roleRows)
              .map((entry, index) =>
                theme.fg(
                  start + index === selected ? "accent" : "text",
                  `${start + index === selected && focus === "profiles" ? ">" : " "} ${safe(entry.name).replaceAll("\n", " ")}`,
                ),
              ),
            "",
            theme.fg("muted", `Source: ${provenance?.source ?? "resolved"}`),
            theme.fg("muted", options.trusted ? "Trusted project" : "Project ignored: untrusted"),
            theme.fg("muted", "Callable tools: unknown"),
          ]
        : [
            theme.fg(
              "accent",
              `Profiles ${profiles.length ? selected + 1 : 0}/${profiles.length} · ${focus === "profiles" ? "> " : ""}${name}`,
            ),
          ];
      const content = profile
        ? [
            ...details(profile, panel ?? "description", theme, rightWidth),
            ...(panel === "advanced"
              ? [
                  { text: "" },
                  { text: "Advanced · source and security", heading: true },
                  ...(provenance
                    ? [
                        {
                          text: `Source: ${provenance.source}${provenance.ceiling ? ` · authority ceiling: ${provenance.ceiling}` : ""}`,
                        },
                        {
                          text: `Overrides: global ${provenance.globalOverride ? "yes" : "no"} · project ${provenance.projectOverride ? "yes" : "no"}`,
                        },
                      ]
                    : []),
                  ...(options.catalog
                    ? [
                        { text: `Global: ${options.catalog.globalPath}` },
                        {
                          text: `Project${options.trusted ? " (trusted)" : " (ignored: untrusted)"}: ${options.catalog.projectPath}`,
                        },
                        { text: "No write destination selected. Editing is explicit." },
                        ...(options.catalog.global
                          ? [
                              { text: `Raw Global: ${JSON.stringify(options.catalog.global)}` },
                              {
                                text: `Raw Project: ${JSON.stringify(options.catalog.project ?? {})}`,
                              },
                              {
                                text: `Inherited operator profile: ${JSON.stringify(resolveProfileCatalog(options.catalog.global, {}, options.availableSkills).profiles.find((p) => p.name === profile.name))}`,
                              },
                              { text: `Effective workspace: ${JSON.stringify(profile)}` },
                            ]
                          : []),
                        {
                          text: `Registered incoming local targets (all trusted projects): ${JSON.stringify(options.catalog.projectSpawnTargets)}`,
                        },
                        ...(profile.projectCeiling
                          ? [
                              {
                                text: `Incoming registration: ${profile.projectSpawnAuthorized ? "matching; separate parent spawn grant still required" : "not registered (root launch remains available)"}`,
                              },
                            ]
                          : []),
                        { text: "" },
                      ]
                    : []),
                ]
              : []),
          ]
        : [{ text: "No resolved profiles" }];
      // A clipped pinned name still has a complete, scrollable representation.
      if (profile && (visibleWidth(name) > rightWidth || profile.name.includes("\n")))
        content.unshift({ text: profile.name });

      let lines = content.flatMap(({ text, heading, line }) => {
        if (line) return [line];
        return safe(text)
          .split("\n")
          .flatMap((line) => wrapTextWithAnsi(line, rightWidth))
          .map((wrapped) =>
            heading
              ? theme.style(wrapped, { fg: "accent", bold: true })
              : theme.fg("text", wrapped),
          );
      });
      if (profile && !panel) {
        lines = [];
        const starts = new Map<ProfileSetting, number>();
        const metadata = (key: ProfileSetting) => {
          if (!options.catalog?.global || key === "advanced") return "";
          const fields = profileSettingFields(key);
          for (const [label, layer] of [
            ["Project", (options.trusted && options.catalog.project) || {}],
            ["Global", options.catalog.global],
          ] as const) {
            const raw = rawProfile(layer, profile.name);
            if (fields.some((f) => Object.hasOwn(raw, f)))
              return `${fields.some((f) => isEmptyGrant(raw[f])) ? "explicit empty · " : ""}${label} override`;
          }
          return "inherited";
        };
        for (const item of profileOverview(profile)) {
          if (!item.key) {
            lines.push(theme.style(item.heading!, { fg: "accent", bold: true }), "");
            continue;
          }
          starts.set(item.key, lines.length);
          lines.push(
            ...profileSettingLines(
              theme,
              profileSettingLabels[item.key],
              profileOverviewValue(theme, item),
              rightWidth,
              item.key === setting && focus === "settings",
              metadata(item.key),
            ),
            "",
          );
        }
        settingKeys = [...starts.keys()];
        const active = starts.get(setting);
        if (follow && focus === "settings" && active !== undefined)
          if (active < offset || active >= offset + viewport) offset = active;
        for (const [key, start] of starts)
          if (start >= offset && start < offset + viewport) visibleSettings.add(key);
        follow = false;
      }
      maximum = Math.max(0, lines.length - viewport);
      offset = Math.min(maximum, offset);
      const detail = [
        theme.fg("accent", name),
        theme.fg("muted", `resolved · read-only · ${provenance?.source ?? "snapshot"}`),
        ...lines.slice(offset, offset + viewport),
        ...Array(Math.max(0, viewport - (lines.length - offset))).fill(""),
        "",
        ...Array.from({ length: 2 }, (_, i) =>
          theme.fg(
            "muted",
            wrapTextWithAnsi(
              safe(
                panel
                  ? `Read-only detail · ${safe(close)} returns to the selected setting.`
                  : profileSettingHelp[setting],
              ),
              rightWidth,
            )[i] ?? "",
          ),
        ),
        theme.fg(
          "muted",
          `${profiles.length ? selected + 1 : 0}/${profiles.length} · detail ${offset + 1}–${Math.min(lines.length, offset + viewport)}/${lines.length}`,
        ),
      ];
      return profileFrame(
        theme,
        width,
        " Subagent Profiles ",
        wide
          ? profileColumns(theme, bodyHeight, [roster, leftWidth], [detail, rightWidth])
          : [...roster, theme.fg("border", "─".repeat(inner)), ...detail],
        footer,
      );
    },
    handleInput(data) {
      component.render(renderWidth);
      if (keys.matches(data, "tui.select.cancel")) {
        if (panel) {
          panel = undefined;
          offset = 0;
          follow = true;
          requestRender();
        } else done();
        return;
      }
      if (matchesKey(data, "tab") || matchesKey(data, "shift+tab")) {
        focus = focus === "profiles" ? "settings" : "profiles";
        follow = true;
        requestRender();
        return;
      }
      if (/^[1-4]$/.test(data)) {
        panel = undefined;
        setting = ["description", "route", "tools", "advanced"][Number(data) - 1] as ProfileSetting;
        offset = 0;
        follow = true;
        focus = "settings";
        requestRender();
        return;
      }
      if (keys.matches(data, "tui.select.confirm")) {
        if (compact) return;
        if (focus === "profiles") {
          focus = "settings";
          follow = true;
        } else if (!panel && visibleSettings.has(setting)) {
          panel = setting;
          offset = 0;
        }
        requestRender();
        return;
      }
      if (options.edit && data === "e") {
        if (compact) return;
        const profile = profiles[selected];
        if (profile) options.edit(profile.name);
        return;
      }
      if (keys.matches(data, "tui.select.up") || keys.matches(data, "tui.select.down")) {
        const delta = keys.matches(data, "tui.select.up") ? -1 : 1;
        if (focus === "settings") {
          if (panel) offset = clamp(offset + delta, maximum);
          else {
            setting =
              settingKeys[clamp(settingKeys.indexOf(setting) + delta, settingKeys.length - 1)] ??
              "description";
            follow = true;
          }
        } else {
          if (profiles[selected]) scrollPositions.set(profiles[selected].name, offset);
          selected = clamp(selected + delta, profiles.length - 1);
          offset = scrollPositions.get(profiles[selected]?.name ?? "") ?? 0;
          panel = undefined;
          setting = "description";
          follow = true;
        }
      } else {
        const next = profileScroll(data, keys, offset, maximum, viewport);
        if (next === undefined) return;
        offset = next;
      }
      requestRender();
    },
    invalidate() {},
  };
  return component;
}

import test from "node:test";
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import {
  fauxAssistantMessage,
  fauxProvider,
  fauxToolCall,
  type FauxResponseFactory,
} from "@earendil-works/pi-ai";
import { SessionManager } from "@earendil-works/pi-coding-agent";
import { fixture } from "./fixtures.ts";

type Context = Parameters<FauxResponseFactory>[0];
const system = (context: Context) =>
  context.messages.filter((message) => message.role === "system").map((m) => JSON.stringify(m));
const isSummary = (context: Context) =>
  system(context).some((text) => text.includes("You are a context summarization assistant"));
const isChild = (context: Context) =>
  system(context).some((text) => text.includes("delegated child"));

// Each read adds ~10k tokens; four reads reach ~40k. In a 100k window Pi's default reserve
// (16384) compacts only above ~83.6k, so compaction here proves a configured threshold applied.
const WINDOW = 100000;
const DEFAULT_THRESHOLD = WINDOW - 16384;
const COMPACTING = { reserveTokens: 70000, keepRecentTokens: 15000 }; // compacts above 30000
const NEVER = { reserveTokens: 0 }; // threshold is the full window
const CONTROLLED = "delegation-controlled/controlled";

/** Child reads big.txt `reads` times and answers; summary requests are recorded. */
function reader(reads: number) {
  const summaries: Context[] = [];
  let issued = 0;
  const response: FauxResponseFactory = (context) => {
    if (isSummary(context)) {
      summaries.push(structuredClone(context));
      return fauxAssistantMessage("## Goal\nCOMPACTED SUMMARY");
    }
    if (isChild(context) && issued < reads) {
      issued++;
      return fauxAssistantMessage(fauxToolCall("read", { path: "big.txt" }), {
        stopReason: "toolUse",
      });
    }
    return fauxAssistantMessage("final report");
  };
  return { summaries, response };
}

async function settingsFile(dir: string, compaction: unknown) {
  await mkdir(dir, { recursive: true });
  await writeFile(join(dir, "settings.json"), JSON.stringify({ compaction }));
}

async function compactingFixture(t: Parameters<typeof fixture>[0], contextWindow = WINDOW) {
  const { summaries, response } = reader(4);
  const f = await fixture(t, { speed: 0, contextWindow, response });
  await writeFile(
    join(f.root, "big.txt"),
    Array.from({ length: 400 }, (_, i) => `${i}`.padEnd(99, "x")).join("\n"),
  );
  return { f, summaries };
}

function compactions(transcript: string) {
  return SessionManager.open(transcript)
    .getEntries()
    .flatMap((entry) => (entry.type === "compaction" ? [entry] : []));
}

async function run(f: Awaited<ReturnType<typeof fixture>>, requests = 12) {
  const result = await f.coordinator.wait(
    await f.direct("long task", "general", { limits: { requests } }),
  );
  assert.equal(result.status, "settled", result.error ?? "");
  assert.equal(result.result, "final report");
  return { result, compacted: compactions(result.transcript!) };
}

test("without compaction settings a child keeps Pi defaults: no compaction below ~83.6k of 100k", async (t) => {
  const { f, summaries } = await compactingFixture(t);
  const { compacted } = await run(f);
  assert.equal(summaries.length, 0);
  assert.equal(compacted.length, 0);
});

test("a global compaction.modelOverrides entry sets the child's threshold for that model", async (t) => {
  const { f, summaries } = await compactingFixture(t);
  await settingsFile(join(f.root, "operator"), { modelOverrides: { [CONTROLLED]: COMPACTING } });
  const { result, compacted } = await run(f);
  assert.ok(summaries.length >= 1, "summary request dispatched");
  assert.ok(compacted.length >= 1, "transcript records a compaction");
  assert.ok(compacted[0].tokensBefore > WINDOW - COMPACTING.reserveTokens);
  assert.ok(compacted[0].tokensBefore < DEFAULT_THRESHOLD, "compacted before the Pi default");
  // Summary requests stay on the counted dispatch gate.
  assert.ok((result.telemetry.requests ?? 0) >= 5 + summaries.length);
});

test("global reserveTokens/keepRecentTokens apply to children too", async (t) => {
  const { f, summaries } = await compactingFixture(t);
  await settingsFile(join(f.root, "operator"), COMPACTING);
  const { compacted } = await run(f);
  assert.ok(summaries.length >= 1);
  assert.ok(compacted[0].tokensBefore < DEFAULT_THRESHOLD);
});

test("an operator override does not let compaction spend the report reserve", async (t) => {
  const { f, summaries } = await compactingFixture(t);
  await settingsFile(join(f.root, "operator"), { modelOverrides: { [CONTROLLED]: COMPACTING } });
  const { result, compacted } = await run(f, 5);
  assert.equal(summaries.length, 0);
  assert.equal(compacted.length, 0);
  assert.equal(result.telemetry.requests, 5);
});

for (const trusted of [true, false])
  test(`${trusted ? "a trusted project's .pi/settings.json override wins over" : "an untrusted project's .pi/settings.json does not replace"} the global one`, async (t) => {
    const { f, summaries } = await compactingFixture(t);
    // Only the layer expected to apply compacts; the other never would.
    await settingsFile(join(f.root, "operator"), {
      modelOverrides: { [CONTROLLED]: trusted ? NEVER : COMPACTING },
    });
    await settingsFile(join(f.root, ".pi"), {
      modelOverrides: { [CONTROLLED]: trusted ? COMPACTING : NEVER },
    });
    f.session.settingsManager.setProjectTrusted(trusted);
    const { compacted } = await run(f);
    assert.ok(summaries.length >= 1);
    assert.ok(compacted.length >= 1);
    assert.ok(compacted[0].tokensBefore < DEFAULT_THRESHOLD);
  });

test("global compaction.enabled:false disables child compaction even past Pi's default threshold", async (t) => {
  // In a 40k window Pi's defaults alone would compact (see child-compaction-retry.test.ts).
  const { f, summaries } = await compactingFixture(t, 40000);
  await settingsFile(join(f.root, "operator"), { enabled: false });
  const { compacted } = await run(f);
  assert.equal(summaries.length, 0);
  assert.equal(compacted.length, 0);
});

test("a child that falls back to another model compacts at that model's override", async (t) => {
  const a = { provider: "fallback-a", id: "a", effort: "high" as const };
  const b = { provider: "fallback-b", id: "b", effort: "low" as const };
  const f = await fixture(t, { speed: 0 });
  const make = (target: { provider: string; id: string }) =>
    fauxProvider({
      provider: target.provider,
      models: [{ id: target.id, reasoning: true, contextWindow: WINDOW }],
      tokensPerSecond: 0,
    });
  const primary = make(a);
  const backup = make(b);
  f.runtime.registerNativeProvider(primary.provider);
  f.runtime.registerNativeProvider(backup.provider);
  primary.setResponses(
    Array.from({ length: 3 }, () =>
      fauxAssistantMessage("failed quota draft", {
        stopReason: "error",
        errorMessage: "insufficient_quota",
      }),
    ),
  );
  const { summaries, response } = reader(4);
  backup.setResponses(Array.from({ length: 20 }, () => response));
  await writeFile(
    join(f.root, "big.txt"),
    Array.from({ length: 400 }, (_, i) => `${i}`.padEnd(99, "x")).join("\n"),
  );
  await mkdir(join(f.root, "operator"), { recursive: true });
  await writeFile(
    join(f.root, "operator", "delegation.json"),
    JSON.stringify({ general: { tools: ["read"], models: [a, b], fallback: [a, b] } }),
  );
  // The primary's override would never compact; only the backup's override can.
  await settingsFile(join(f.root, "operator"), {
    modelOverrides: { [`${a.provider}/${a.id}`]: NEVER, [`${b.provider}/${b.id}`]: COMPACTING },
  });
  const { result, compacted } = await run(f);
  assert.equal(result.model.provider, b.provider);
  assert.equal(primary.state.callCount, 3);
  assert.ok(summaries.length >= 1, "backup dispatched the summary request");
  assert.ok(compacted.length >= 1);
  assert.ok(compacted[0].tokensBefore > WINDOW - COMPACTING.reserveTokens);
  assert.ok(compacted[0].tokensBefore < DEFAULT_THRESHOLD);
});

test("a prewalk child compacts at its implementation target's override after the switch", async (t) => {
  const alternate = {
    provider: "alternate-controlled",
    id: "alternative",
    effort: "high" as const,
  };
  let wrote = false;
  const f = await fixture(t, {
    speed: 0,
    contextWindow: WINDOW,
    response: (context) => {
      if (isChild(context) && !wrote) {
        wrote = true;
        return fauxAssistantMessage(fauxToolCall("write", { path: "plan.txt", content: "plan" }), {
          stopReason: "toolUse",
        });
      }
      return fauxAssistantMessage("unexpected source request");
    },
  });
  const target = fauxProvider({
    provider: alternate.provider,
    models: [{ id: alternate.id, reasoning: true, contextWindow: WINDOW }],
    tokensPerSecond: 0,
  });
  const { summaries, response } = reader(4);
  target.setResponses(Array.from({ length: 20 }, () => response));
  f.runtime.registerNativeProvider(target.provider);
  await writeFile(
    join(f.root, "big.txt"),
    Array.from({ length: 400 }, (_, i) => `${i}`.padEnd(99, "x")).join("\n"),
  );
  const source = { provider: "delegation-controlled", id: "controlled", effort: "off" };
  await mkdir(join(f.root, "operator"), { recursive: true });
  await writeFile(
    join(f.root, "operator", "delegation.json"),
    JSON.stringify({ implementation: { models: [source, alternate], prewalk: alternate } }),
  );
  await settingsFile(join(f.root, "operator"), {
    modelOverrides: {
      [CONTROLLED]: NEVER,
      [`${alternate.provider}/${alternate.id}`]: COMPACTING,
    },
  });
  const result = await f.coordinator.wait(
    await f.direct("plan then implement", "implementation", { limits: { requests: 12 } }),
  );
  assert.equal(result.status, "settled", result.error ?? "");
  assert.equal(result.prewalk?.status, "handed-off");
  assert.deepEqual(result.model, { provider: alternate.provider, id: alternate.id });
  assert.ok(summaries.length >= 1, "target dispatched the summary request");
  const compacted = compactions(result.transcript!);
  assert.ok(compacted.length >= 1);
  assert.ok(compacted[0].tokensBefore < DEFAULT_THRESHOLD);
});

import test from "node:test";
import assert from "node:assert/strict";
import {
  parameters,
  coordinationParameters,
  compatibleParameters,
  validateDelegateParameters,
  validateCoordinationParameters,
  validateCompatibleParameters,
} from "../src/tool-schemas.ts";
import { fixture } from "./fixtures.ts";

type Schema = Record<string, unknown> & { properties?: Record<string, unknown> };

// pi-ai's anthropic-messages convertTools keeps only root properties/required
// (plus dialect keys) for the model-facing legacy input schema; any root
// combinator is dropped. Replicate that selection here.
const legacyInputSchema = (schema: Schema) => ({
  type: "object",
  properties: schema.properties ?? {},
  required: (schema.required as string[] | undefined) ?? [],
});

test("exported tool schemas have no root combinator and survive convertTools stripping", () => {
  const cases: [string, Schema, string[], string[]][] = [
    [
      "delegate_task",
      parameters as unknown as Schema,
      ["profile", "assignment", "taskFile", "tasks", "background"],
      [],
    ],
    [
      "delegate_coordinate",
      coordinationParameters as unknown as Schema,
      ["action", "target", "text", "timeoutMs", "assignment"],
      ["action"],
    ],
    [
      "subagent",
      compatibleParameters as unknown as Schema,
      ["agent", "task", "tasks", "action", "id", "message"],
      [],
    ],
  ];
  for (const [name, schema, propertyNames, required] of cases) {
    for (const combinator of ["anyOf", "oneOf", "allOf"] as const)
      assert.equal(combinator in schema, false, `${name} must not emit a root ${combinator}`);
    assert.equal(schema.type, "object", `${name} root must be an object schema`);
    const presented = legacyInputSchema(schema);
    for (const property of propertyNames)
      assert.ok(property in presented.properties, `${name} must present ${property} to the model`);
    for (const field of required)
      assert.ok(presented.required.includes(field), `${name} must present required ${field}`);
    assert.ok(
      Object.keys(presented.properties).length > 0,
      `${name} must not present empty properties after stripping`,
    );
  }
  // Form guides must survive stripping too: they live on properties, since
  // convertTools drops root descriptions along with root combinators.
  const guide = (schema: Schema, property: string) =>
    (legacyInputSchema(schema).properties[property] as { description?: string }).description ?? "";
  const coordinationGuide = guide(coordinationParameters as unknown as Schema, "action");
  assert.match(coordinationGuide, /message needs text/);
  assert.match(coordinationGuide, /wait needs timeoutMs/);
  assert.match(coordinationGuide, /followup and revive need target \+ assignment/);
  assert.match(coordinationGuide, /resume needs target \+ assignment/);
  assert.match(guide(parameters as unknown as Schema, "profile"), /Single form: required/);
  assert.match(guide(parameters as unknown as Schema, "tasks"), /Batch form/);
  assert.match(guide(compatibleParameters as unknown as Schema, "action"), /status\/stop need id/);
  assert.match(
    guide(compatibleParameters as unknown as Schema, "action"),
    /steer\/resume need id \+ message/,
  );
});

const target = { id: "123e4567-e89b-d12f-a456-426614174000", generation: 1 };

test("delegate_task variants validate good payloads and reject bad ones", () => {
  const good: unknown[] = [
    { profile: "scout", assignment: "leaf" },
    { profile: "scout", taskFile: "task.txt" },
    { profile: "review", assignment: "x", background: true, cwd: ".", limits: { spawns: 1 } },
    {
      profile: "general",
      assignment: "x",
      model: { provider: "p", id: "m", effort: "high" },
      models: [{ provider: "p", id: "m", effort: "off" }],
      fallback: false,
      spawn: ["scout"],
      coordination: ["message"],
      resultSchema: { type: "object" },
    },
    {
      tasks: [
        { profile: "scout", assignment: "a" },
        { profile: "review", taskFile: "b" },
      ],
    },
    { tasks: [{ profile: "scout", assignment: "a" }], background: false },
  ];
  for (const payload of good) assert.doesNotThrow(() => validateDelegateParameters(payload));

  const bad: unknown[] = [
    {},
    { assignment: "no profile" },
    { profile: "scout", assignment: "x", tasks: [{ profile: "scout", assignment: "y" }] },
    { tasks: [] },
    { tasks: [{ assignment: "no profile" }] },
    { tasks: [{ profile: "scout", assignment: "a", agent: "worker" }] },
    { profile: "Not A Role!", assignment: "x" },
    { profile: "scout", assignment: "x", background: "yes" },
    { profile: "scout", assignment: "x", surprise: true },
    { profile: "scout", assignment: "x", model: { provider: "p", id: "m" } },
  ];
  for (const payload of bad)
    assert.throws(
      () => validateDelegateParameters(payload),
      /Invalid delegate_task arguments/,
      JSON.stringify(payload),
    );
  // Nested diagnostics carry the TypeBox instancePath, not just (root).
  assert.throws(
    () =>
      validateDelegateParameters({
        profile: "scout",
        assignment: "x",
        model: { provider: "p", id: "m" },
      }),
    /\/model: must have required properties effort/,
  );
});

test("delegate_coordinate variants validate good payloads and reject bad ones", () => {
  const good: unknown[] = [
    { action: "message", text: "hello" },
    { action: "message", text: "hello", target, mode: "steer" },
    { action: "inbox" },
    { action: "wait", timeoutMs: 60000 },
    { action: "wait", timeoutMs: 1, target, messageId: "m1" },
    { action: "park", target },
    { action: "stop", target },
    { action: "status", target },
    { action: "reset_fallback", target },
    { action: "resume", target, assignment: "continue" },
    { action: "followup", target, assignment: "again" },
    { action: "revive", target, assignment: "again", resultSchema: { type: "number" } },
  ];
  for (const payload of good) assert.doesNotThrow(() => validateCoordinationParameters(payload));

  const bad: unknown[] = [
    {},
    { action: "message" },
    { action: "message", text: "" },
    { action: "message", text: "x".repeat(4097) },
    { action: "message", text: "x", timeoutMs: 5 },
    { action: "message", text: "x", mode: "shout" },
    { action: "inbox", text: "x" },
    { action: "wait" },
    { action: "wait", timeoutMs: 0 },
    { action: "wait", timeoutMs: 60001 },
    { action: "park" },
    { action: "status", target: { id: "x" } },
    { action: "resume", target },
    { action: "resume", target, assignment: "x", resultSchema: {} },
    { action: "followup", target },
    { action: "explode", target },
    { action: "inbox", surprise: true },
  ];
  for (const payload of bad)
    assert.throws(
      () => validateCoordinationParameters(payload),
      /Invalid delegate_coordinate arguments/,
      JSON.stringify(payload),
    );
});

test("subagent variants validate good payloads and reject bad ones", () => {
  const good: unknown[] = [
    { agent: "worker", task: "do it" },
    { agent: "scout", task: "look", cwd: ".", async: false },
    { agent: "worker", task: "x", model: "provider/id:high" },
    { agent: "worker", task: "x", model: { provider: "p", id: "m", effort: "low" } },
    {
      tasks: [
        { agent: "worker", task: "a" },
        { agent: "scout", task: "b" },
      ],
    },
    { tasks: [{ agent: "worker", task: "a" }], cwd: ".", async: true },
    { action: "list" },
    { action: "agents" },
    { action: "status", id: "some-id@1" },
    { action: "stop", id: "some-id@1" },
    { action: "steer", id: "some-id@1", message: "adjust" },
    { action: "resume", id: "some-id@1", message: "continue" },
  ];
  for (const payload of good) assert.doesNotThrow(() => validateCompatibleParameters(payload));

  const bad: unknown[] = [
    {},
    { agent: "worker" },
    { task: "no agent" },
    { agent: "worker", task: "x", action: "list" },
    { tasks: [] },
    { tasks: [{ task: "no agent" }] },
    { tasks: [{ agent: "worker", task: "a" }], agent: "worker" },
    { action: "status" },
    { action: "stop" },
    { action: "steer", id: "some-id@1" },
    { action: "resume", message: "continue" },
    { action: "explode" },
    { id: "some-id@1", message: "no action" },
    { agent: "worker", task: "x", surprise: true },
  ];
  for (const payload of bad)
    assert.throws(
      () => validateCompatibleParameters(payload),
      /Invalid subagent arguments/,
      JSON.stringify(payload),
    );
});

test("tool execute paths reject invalid combinations the flat schema admits", async (t) => {
  const f = await fixture(t, { speed: 0 });
  const warmup = await f.direct("warmup");
  await f.coordinator.wait(warmup);
  const delegate = f.session.extensionRunner.getToolDefinition("delegate_task")!;
  const coordinate = f.session.extensionRunner.getToolDefinition("delegate_coordinate")!;
  const subagent = f.session.extensionRunner.getToolDefinition("subagent")!;

  await assert.rejects(
    delegate.execute("bad-empty", {}, undefined, undefined, f.context),
    /Invalid delegate_task arguments: \(root\): must have required properties profile/,
  );
  await assert.rejects(
    delegate.execute(
      "bad-both",
      { profile: "scout", assignment: "x", taskFile: "task.txt" },
      undefined,
      undefined,
      f.context,
    ),
    /Supply exactly one of assignment or taskFile/,
  );
  await assert.rejects(
    coordinate.execute("bad-wait", { action: "wait" } as never, undefined, undefined, f.context),
    /Invalid delegate_coordinate arguments: \(root\): must have required properties timeoutMs/,
  );
  await assert.rejects(
    coordinate.execute(
      "bad-revive",
      { action: "revive", target: { id: "x", generation: 1 } } as never,
      undefined,
      undefined,
      f.context,
    ),
    /required properties assignment/,
  );
  await assert.rejects(
    subagent.execute("bad-status", { action: "status" }, undefined, undefined, f.context),
    /Invalid subagent arguments: \(root\): must have required properties id/,
  );
});

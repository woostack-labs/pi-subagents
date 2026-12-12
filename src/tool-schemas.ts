import { Type } from "typebox";
import { Value } from "typebox/value";
import { EFFORTS } from "./model-policy.ts";
import { COORDINATION_ACTIONS, ROLE_NAME_PATTERN } from "./profiles.ts";

const role = Type.String({ pattern: ROLE_NAME_PATTERN, minLength: 1, maxLength: 64 });
const limits = Type.Object(
  {
    depth: Type.Optional(Type.Integer({ minimum: 0 })),
    spawns: Type.Optional(Type.Integer({ minimum: 0 })),
    deadlineMs: Type.Optional(Type.Integer({ minimum: 1 })),
    requests: Type.Optional(Type.Integer({ minimum: 1 })),
    tools: Type.Optional(Type.Integer({ minimum: 1 })),
  },
  { additionalProperties: false },
);
const modelSelection = Type.Object(
  {
    provider: Type.String({ minLength: 1 }),
    id: Type.String({ minLength: 1 }),
    effort: Type.Enum(EFFORTS),
  },
  { additionalProperties: false },
);
const assignment = {
  cwd: Type.Optional(
    Type.String({
      minLength: 1,
      description:
        "Existing workspace; absolute or relative to root parent cwd. No new permissions or sandbox.",
    }),
  ),
  models: Type.Optional(Type.Array(modelSelection, { maxItems: 64 })),
  model: Type.Optional(modelSelection),
  fallback: Type.Optional(
    Type.Boolean({
      description:
        "Enable the operator profile chain; explicit model overrides remain pinned unless true. false disables chaining.",
    }),
  ),
  assignment: Type.Optional(Type.String({ minLength: 1 })),
  taskFile: Type.Optional(Type.String({ minLength: 1 })),
  resultSchema: Type.Optional(Type.Unknown()),
  profile: role,
  spawn: Type.Optional(Type.Array(role)),
  coordination: Type.Optional(
    Type.Array(Type.Union(COORDINATION_ACTIONS.map((action) => Type.Literal(action)))),
  ),
  limits: Type.Optional(limits),
};
const item = Type.Object(assignment, { additionalProperties: false });

// The exported schemas are single flat objects, never root unions. A root
// anyOf/oneOf/allOf is stripped by pi-ai's Anthropic tool conversion (only
// root `properties`/`required` reach the model), which left some models an
// empty schema to follow. The strict per-variant shapes live in the internal
// variant schemas below and are enforced by the validate* functions from the
// tool execute paths, so accepted payloads and rejections are unchanged.
const delegateSingle = Type.Object(
  { ...assignment, background: Type.Optional(Type.Boolean()) },
  { additionalProperties: false },
);
const delegateBatch = Type.Object(
  {
    tasks: Type.Array(item, { minItems: 1, maxItems: 64 }),
    background: Type.Optional(Type.Boolean()),
  },
  { additionalProperties: false },
);
const delegateVariants = Type.Union([delegateSingle, delegateBatch]);
export const parameters = Type.Object(
  {
    ...assignment,
    profile: Type.Optional(role),
    tasks: Type.Optional(Type.Array(item, { minItems: 1, maxItems: 64 })),
    background: Type.Optional(Type.Boolean()),
  },
  {
    additionalProperties: false,
    description:
      "Either one task (profile plus exactly one of assignment or taskFile, with optional cwd/model/models/fallback/spawn/coordination/limits/resultSchema/background) or an ordered batch (tasks, each such a task, plus optional background) with no single-task fields.",
  },
);

const identity = Type.Object(
  { id: Type.String({ minLength: 1 }), generation: Type.Integer({ minimum: 1 }) },
  { additionalProperties: false },
);
const coordinationVariants = Type.Union([
  Type.Object(
    {
      action: Type.Literal("message"),
      target: Type.Optional(identity),
      text: Type.String({ minLength: 1, maxLength: 4096 }),
      mode: Type.Optional(
        Type.Union([Type.Literal("inbox"), Type.Literal("steer"), Type.Literal("followUp")]),
      ),
    },
    { additionalProperties: false },
  ),
  Type.Object({ action: Type.Literal("inbox") }, { additionalProperties: false }),
  Type.Object(
    {
      action: Type.Literal("wait"),
      target: Type.Optional(identity),
      messageId: Type.Optional(Type.String({ minLength: 1 })),
      timeoutMs: Type.Integer({ minimum: 1, maximum: 60000 }),
    },
    { additionalProperties: false },
  ),
  Type.Object(
    {
      action: Type.Union([
        Type.Literal("park"),
        Type.Literal("stop"),
        Type.Literal("status"),
        Type.Literal("reset_fallback"),
      ]),
      target: identity,
    },
    { additionalProperties: false },
  ),
  Type.Object(
    {
      action: Type.Union([Type.Literal("followup"), Type.Literal("revive")]),
      target: identity,
      assignment: Type.String({ minLength: 1 }),
      resultSchema: Type.Optional(Type.Unknown()),
    },
    { additionalProperties: false },
  ),
  Type.Object(
    {
      action: Type.Literal("resume"),
      target: identity,
      assignment: Type.String({ minLength: 1 }),
    },
    { additionalProperties: false },
  ),
]);
export const coordinationParameters = Type.Object(
  {
    action: Type.Union([
      Type.Literal("message"),
      Type.Literal("inbox"),
      Type.Literal("wait"),
      Type.Literal("park"),
      Type.Literal("stop"),
      Type.Literal("status"),
      Type.Literal("reset_fallback"),
      Type.Literal("followup"),
      Type.Literal("revive"),
      Type.Literal("resume"),
    ]),
    target: Type.Optional(identity),
    text: Type.Optional(Type.String({ minLength: 1, maxLength: 4096 })),
    mode: Type.Optional(
      Type.Union([Type.Literal("inbox"), Type.Literal("steer"), Type.Literal("followUp")]),
    ),
    messageId: Type.Optional(Type.String({ minLength: 1 })),
    timeoutMs: Type.Optional(Type.Integer({ minimum: 1, maximum: 60000 })),
    assignment: Type.Optional(Type.String({ minLength: 1 })),
    resultSchema: Type.Optional(Type.Unknown()),
  },
  {
    additionalProperties: false,
    description:
      "action selects the shape: message (text, optional target/mode), inbox (action only), wait (timeoutMs, optional target/messageId), park/stop/status/reset_fallback (target), followup/revive (target + assignment, optional resultSchema), resume (target + assignment).",
  },
);

const compatibleItem = Type.Object(
  {
    agent: role,
    task: Type.String({ minLength: 1 }),
    cwd: Type.Optional(
      Type.String({
        minLength: 1,
        description:
          "Existing workspace; absolute or relative to root parent cwd. Omit to inherit the call default.",
      }),
    ),
    model: Type.Optional(Type.Union([modelSelection, Type.String({ minLength: 1 })])),
    limits: Type.Optional(limits),
  },
  { additionalProperties: false },
);
const compatibleVariants = Type.Union([
  Type.Object(
    { ...compatibleItem.properties, async: Type.Optional(Type.Boolean()) },
    { additionalProperties: false },
  ),
  Type.Object(
    {
      tasks: Type.Array(compatibleItem, { minItems: 1, maxItems: 64 }),
      async: Type.Optional(Type.Boolean()),
      cwd: Type.Optional(Type.String({ minLength: 1 })),
    },
    { additionalProperties: false },
  ),
  Type.Object(
    { action: Type.Union([Type.Literal("list"), Type.Literal("agents")]) },
    { additionalProperties: false },
  ),
  Type.Object(
    {
      action: Type.Union([Type.Literal("status"), Type.Literal("stop")]),
      id: Type.String({ minLength: 1 }),
    },
    { additionalProperties: false },
  ),
  Type.Object(
    {
      action: Type.Union([Type.Literal("steer"), Type.Literal("resume")]),
      id: Type.String({ minLength: 1 }),
      message: Type.String({ minLength: 1 }),
    },
    { additionalProperties: false },
  ),
]);
export const compatibleParameters = Type.Object(
  {
    agent: Type.Optional(role),
    task: Type.Optional(Type.String({ minLength: 1 })),
    cwd: compatibleItem.properties.cwd,
    model: Type.Optional(Type.Union([modelSelection, Type.String({ minLength: 1 })])),
    limits: Type.Optional(limits),
    tasks: Type.Optional(Type.Array(compatibleItem, { minItems: 1, maxItems: 64 })),
    async: Type.Optional(Type.Boolean()),
    action: Type.Optional(
      Type.Union([
        Type.Literal("list"),
        Type.Literal("agents"),
        Type.Literal("status"),
        Type.Literal("stop"),
        Type.Literal("steer"),
        Type.Literal("resume"),
      ]),
    ),
    id: Type.Optional(Type.String({ minLength: 1 })),
    message: Type.Optional(Type.String({ minLength: 1 })),
  },
  {
    additionalProperties: false,
    description:
      "Either launch one task (agent + task, optional cwd/model/limits/async), launch a batch (tasks, optional cwd/async), or run an action: list/agents alone, status/stop with id, steer/resume with id + message.",
  },
);

function assertMatchesVariants(variants: unknown, value: unknown, tool: string): void {
  const schema = variants as never;
  if (Value.Check(schema, value)) return;
  const details = [...Value.Errors(schema, value)]
    .slice(0, 3)
    .map((error) => {
      const path = "path" in error ? error.path : "";
      return `${path === "" ? "(root)" : path}: ${error.message}`;
    })
    .join("; ");
  throw new Error(`Invalid ${tool} arguments: ${details}`);
}

/** Reject any delegate_task payload the pre-flattening union schema rejected. */
export function validateDelegateParameters(value: unknown): void {
  assertMatchesVariants(delegateVariants, value, "delegate_task");
}

/** Reject any delegate_coordinate payload the pre-flattening union schema rejected. */
export function validateCoordinationParameters(value: unknown): void {
  assertMatchesVariants(coordinationVariants, value, "delegate_coordinate");
}

/** Reject any subagent payload the pre-flattening union schema rejected. */
export function validateCompatibleParameters(value: unknown): void {
  assertMatchesVariants(compatibleVariants, value, "subagent");
}

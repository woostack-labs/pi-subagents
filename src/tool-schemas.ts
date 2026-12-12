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
const delegateVariantList = [delegateSingle, delegateBatch];
// Form guides sit on the properties below, not the schema root: model-facing
// conversion keeps only root properties/required, so root descriptions and
// root combinators never reach the model.
export const parameters = Type.Object(
  {
    ...assignment,
    profile: Type.Optional(
      Type.String({
        pattern: ROLE_NAME_PATTERN,
        minLength: 1,
        maxLength: 64,
        description:
          "Single form: required, with exactly one of assignment or taskFile. Omit in batch form; each tasks item carries its own profile.",
      }),
    ),
    tasks: Type.Optional(
      Type.Array(item, {
        minItems: 1,
        maxItems: 64,
        description:
          "Batch form: each item is profile plus exactly one of assignment or taskFile (optional cwd/model/models/fallback/spawn/coordination/limits/resultSchema). Omit for the single form and do not mix single-task fields with tasks.",
      }),
    ),
    background: Type.Optional(Type.Boolean()),
  },
  { additionalProperties: false },
);

const identity = Type.Object(
  { id: Type.String({ minLength: 1 }), generation: Type.Integer({ minimum: 1 }) },
  { additionalProperties: false },
);
const coordinationVariantList = [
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
];
export const coordinationParameters = Type.Object(
  {
    action: Type.Union(
      [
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
      ],
      {
        description:
          "Required fields by action: message needs text (optional target, mode); inbox needs no other fields; wait needs timeoutMs (optional target, messageId); park, stop, status and reset_fallback need target; followup and revive need target + assignment (optional resultSchema); resume needs target + assignment.",
      },
    ),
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
  { additionalProperties: false },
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
const compatibleVariantList = [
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
];
export const compatibleParameters = Type.Object(
  {
    agent: Type.Optional(
      Type.String({
        pattern: ROLE_NAME_PATTERN,
        minLength: 1,
        maxLength: 64,
        description:
          "Launch form: required with task (optional cwd/model/limits/async). Omit when using tasks or an action form.",
      }),
    ),
    task: Type.Optional(Type.String({ minLength: 1 })),
    cwd: compatibleItem.properties.cwd,
    model: Type.Optional(Type.Union([modelSelection, Type.String({ minLength: 1 })])),
    limits: Type.Optional(limits),
    tasks: Type.Optional(
      Type.Array(compatibleItem, {
        minItems: 1,
        maxItems: 64,
        description: "Batch launch form: each item is agent + task. Omit for launch/action forms.",
      }),
    ),
    async: Type.Optional(Type.Boolean()),
    action: Type.Optional(
      Type.Union(
        [
          Type.Literal("list"),
          Type.Literal("agents"),
          Type.Literal("status"),
          Type.Literal("stop"),
          Type.Literal("steer"),
          Type.Literal("resume"),
        ],
        {
          description:
            "Action form: list/agents need no other fields; status/stop need id; steer/resume need id + message. Omit action to launch (agent + task, or tasks).",
        },
      ),
    ),
    id: Type.Optional(Type.String({ minLength: 1 })),
    message: Type.Optional(Type.String({ minLength: 1 })),
  },
  { additionalProperties: false },
);

function assertMatchesVariants(
  variants: readonly unknown[],
  value: unknown,
  tool: string,
  pick: (fields: Record<string, unknown>) => number,
  fallback: string,
): void {
  if (variants.some((variant) => Value.Check(variant as never, value))) return;
  const fields =
    value !== null && typeof value === "object" && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : {};
  const index = pick(fields);
  if (index < 0) throw new Error(`Invalid ${tool} arguments: ${fallback}`);
  // Report only the selected variant's errors so the model is pointed at the
  // field its chosen action/shape actually needs (e.g. wait -> timeoutMs),
  // not at the first union branch's unrelated missing fields.
  const details = [...Value.Errors(variants[index] as never, value)]
    .slice(0, 3)
    .map((error) => {
      const path = "instancePath" in error ? error.instancePath : "";
      return `${path === "" ? "(root)" : path}: ${error.message}`;
    })
    .join("; ");
  throw new Error(`Invalid ${tool} arguments: ${details}`);
}

/** Reject any delegate_task payload the pre-flattening union schema rejected. */
export function validateDelegateParameters(value: unknown): void {
  assertMatchesVariants(
    delegateVariantList,
    value,
    "delegate_task",
    (fields) => (fields.tasks !== undefined ? 1 : 0),
    "(root): supply profile plus exactly one of assignment or taskFile, or tasks",
  );
}

/** Reject any delegate_coordinate payload the pre-flattening union schema rejected. */
export function validateCoordinationParameters(value: unknown): void {
  assertMatchesVariants(
    coordinationVariantList,
    value,
    "delegate_coordinate",
    (fields) =>
      ({
        message: 0,
        inbox: 1,
        wait: 2,
        park: 3,
        stop: 3,
        status: 3,
        reset_fallback: 3,
        followup: 4,
        revive: 4,
        resume: 5,
      })[fields.action as string] ?? -1,
    "(root): action is required and must be one of message, inbox, wait, park, stop, status, reset_fallback, followup, revive, resume",
  );
}

/** Reject any subagent payload the pre-flattening union schema rejected. */
export function validateCompatibleParameters(value: unknown): void {
  assertMatchesVariants(
    compatibleVariantList,
    value,
    "subagent",
    (fields) => {
      if (typeof fields.action === "string")
        return { list: 2, agents: 2, status: 3, stop: 3, steer: 4, resume: 4 }[fields.action] ?? -1;
      return fields.tasks !== undefined ? 1 : 0;
    },
    "(root): action must be one of list, agents, status, stop, steer, resume when supplied; omit action to launch a task (agent + task, or tasks)",
  );
}

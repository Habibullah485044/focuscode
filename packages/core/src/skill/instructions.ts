export * as SkillInstructions from "./instructions.js"

import { makeLocationNode } from "@opencode/util/effect/app-node"
import { Context, Effect, Layer, Schema } from "effect"
import type { PermissionPolicy } from "../permission/policy.js"
import { Skill } from "../skill.js"
import { Instructions } from "../instructions/index.js"

const Summary = Schema.Struct({
  id: Skill.ID,
  name: Skill.Name,
  description: Schema.String,
})
type Summary = typeof Summary.Type

const entries = (skills: ReadonlyArray<Summary>) =>
  skills.flatMap((skill) => [
    "  <skill>",
    `    <id>${skill.id}</id>`,
    `    <name>${skill.name}</name>`,
    `    <description>${skill.description}</description>`,
    "  </skill>",
  ])

/**
 * Focus Code: cap the injected catalog. Listing every installed skill cost
 * ~146k tokens with a 2,000+ skill pack; ~2,000 tokens (chars/4 estimate)
 * keeps the prompt sane and the decider router (skill/router.ts) finds the rest.
 */
export const CATALOG_TOKEN_BUDGET = 2000

const Catalog = Schema.Struct({
  skills: Schema.Array(Summary),
  omitted: Schema.Number,
})
type Catalog = typeof Catalog.Type

export const capCatalog = (skills: ReadonlyArray<Summary>, budget = CATALOG_TOKEN_BUDGET): Catalog => {
  const kept: Summary[] = []
  let used = 0
  for (const skill of skills) {
    const cost = Math.ceil(entries([skill]).join("\n").length / 4)
    if (kept.length > 0 && used + cost > budget) break
    kept.push(skill)
    used += cost
  }
  return { skills: kept, omitted: skills.length - kept.length }
}

const render = (catalog: Catalog) =>
  [
    "Skills provide specialized instructions and workflows for specific tasks.",
    "Use the skill tool to load a skill when a task matches its description.",
    "The user may also invoke a skill directly. When that happens, its instructions appear in the conversation as a <skill_content> block, the same shape the skill tool returns. A skill that is already present this way does not need to be invoked again.",
    ...(catalog.skills.length === 0
      ? ["No skills are currently available."]
      : ["<available_skills>", ...entries(catalog.skills), "</available_skills>"]),
    ...(catalog.omitted > 0
      ? [
          `${catalog.omitted} more skills are installed but not listed here to save context. A matching skill may be loaded automatically for your task.`,
        ]
      : []),
  ].join("\n")

const listUpdate = Instructions.listUpdate<Summary>({
  key: (skill) => skill.id,
  changed: (before, after) => before.name !== after.name || before.description !== after.description,
  entries,
  render: (skills) => render({ skills, omitted: 0 }),
  text: {
    replaced: "The available skills have changed. This list supersedes the previous available skills list.",
    added: "New skills are available in addition to those previously listed:",
    changed: "The following skills have changed. Each entry replaces the previously listed skill with the same ID:",
    removed: (ids) => `The following skill IDs are no longer available and must not be used: ${ids}.`,
  },
})

export interface Interface {
  /** Lists skills the given policy does not deny; callers pass the session's effective permission policy. */
  readonly load: (policy: PermissionPolicy.Policy) => Effect.Effect<Instructions.List>
}

export class Service extends Context.Service<Service, Interface>()("@opencode/SkillInstructions") {}

const layer = Layer.effect(
  Service,
  Effect.gen(function* () {
    const skills = yield* Skill.Service

    return Service.of({
      load: Effect.fn("SkillInstructions.load")(function* (policy) {
        const available = Skill.available(yield* skills.list(), policy)
          .flatMap((skill) =>
            skill.description === undefined || skill.autoinvoke === false
              ? []
              : [{ id: skill.id, name: skill.name, description: skill.description }],
          )
          .toSorted((a, b) => a.id.localeCompare(b.id))
        return Instructions.make<Catalog>({
          key: Instructions.Key.make("core/skill-guidance"),
          codec: Schema.toCodecJson(Catalog),
          read: Effect.succeed(available.length === 0 ? Instructions.removed : capCatalog(available)),
          render: {
            initial: render,
            changed: (before, after) =>
              before.omitted === after.omitted
                ? listUpdate(before.skills, after.skills)
                : [listUpdate(before.skills, after.skills), render(after)].join("\n"),
            removed: () => "Skill guidance is no longer available. Do not use any previously listed skill.",
          },
        })
      }),
    })
  }),
)

export const node = makeLocationNode({ service: Service, layer, deps: [Skill.node] })

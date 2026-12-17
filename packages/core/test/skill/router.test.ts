import { describe, expect, test } from "bun:test"
import { SkillRouter } from "@opencode/core/skill/router"
import { SkillInstructions } from "@opencode/core/skill/instructions"
import { Skill } from "@opencode/core/skill"

const skills = [
  { id: "cv-generator", name: "CV Generator", description: "Make a CV / resume for a job application" },
  { id: "cyber-audit", name: "Cyber Audit", description: "Audit cybersecurity posture and vulnerabilities" },
  { id: "cro", name: "CRO", description: "Conversion rate optimization for landing pages" },
  { id: "create-pr", name: "Create PR", description: "Open a GitHub pull request" },
]

const stubFetch = (choice: string, probability: number) =>
  async (_url: string, _init: RequestInit) =>
    new Response(
      JSON.stringify({
        answers: { skill: { choice, probabilities: { [choice]: probability }, confidence: probability } },
      }),
      { status: 200, headers: { "Content-Type": "application/json" } },
    )

describe("SkillRouter.shortlist", () => {
  test("ranks the matching skill first and drops zero-overlap skills", () => {
    const result = SkillRouter.shortlist("make a CV for a cybersecurity job application", skills)
    expect(result[0]?.id).toBe("cv-generator")
    expect(result.map((skill) => skill.id)).not.toContain("create-pr")
  })

  test("empty for greetings with no overlap", () => {
    expect(SkillRouter.shortlist("hi", skills)).toEqual([])
  })
})

describe("SkillRouter.decide", () => {
  test("picks winner above threshold", async () => {
    const decision = await SkillRouter.decide("make a CV", skills, {
      apiKey: "test-key",
      fetch: stubFetch("cv-generator", 0.996),
    })
    expect(decision).toEqual({ skillID: "cv-generator", probability: 0.996 })
  })

  test("none choice injects nothing", async () => {
    const decision = await SkillRouter.decide("hi", skills, { apiKey: "test-key", fetch: stubFetch("none", 0.991) })
    expect(decision.skillID).toBeUndefined()
  })

  test("below threshold injects nothing", async () => {
    const decision = await SkillRouter.decide("make a CV", skills, {
      apiKey: "test-key",
      fetch: stubFetch("cv-generator", 0.3),
    })
    expect(decision.skillID).toBeUndefined()
  })

  test("no api key is graceful", async () => {
    const decision = await SkillRouter.decide("make a CV", skills, { apiKey: "" })
    expect(decision).toEqual({ skillID: undefined, probability: 0 })
  })
})

describe("SkillInstructions.capCatalog", () => {
  test("caps a 2000-skill catalog near the token budget", () => {
    const many = Array.from({ length: 2000 }, (_, i) => ({
      id: Skill.ID.make(`skill-${i}`),
      name: Skill.Name.make(`Skill ${i}`),
      description: "A reasonably described skill that does a specific useful thing for a task",
    }))
    const capped = SkillInstructions.capCatalog(many)
    expect(capped.skills.length).toBeLessThan(100)
    expect(capped.omitted).toBe(2000 - capped.skills.length)
    const chars = capped.skills.reduce((sum, s) => sum + s.id.length + s.name.length + s.description.length + 60, 0)
    expect(chars / 4).toBeLessThanOrEqual(SkillInstructions.CATALOG_TOKEN_BUDGET + 100)
  })

  test("small catalogs pass through untouched", () => {
    const few = [
      { id: Skill.ID.make("a"), name: Skill.Name.make("A"), description: "does a" },
      { id: Skill.ID.make("b"), name: Skill.Name.make("B"), description: "does b" },
    ]
    expect(SkillInstructions.capCatalog(few)).toEqual({ skills: few, omitted: 0 })
  })
})

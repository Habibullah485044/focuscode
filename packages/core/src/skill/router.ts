export * as SkillRouter from "./router.js"

/**
 * Decision-model skill routing (Focus Code).
 *
 * With thousands of installed skills the catalog cannot list them all (see
 * SkillInstructions cap). Instead: shortlist locally by keyword overlap, then
 * ask a true decision model (OpenRouter Decisions API, default
 * perplexity/pplx-decider-v1.3:free) to pick at most one skill, or "none".
 * Only the winner's instructions are injected. Off gracefully without
 * OPENROUTER_API_KEY; disable with FOCUSCODE_SKILL_ROUTER=off.
 */

export interface Candidate {
  readonly id: string
  readonly name: string
  readonly description?: string
}

export const NONE = "none"
export const DEFAULT_MODEL = "perplexity/pplx-decider-v1.3:free"
export const DECISIONS_URL = "https://openrouter.ai/api/v1/decisions"
export const SHORTLIST_SIZE = 30
export const THRESHOLD = 0.5

const tokenize = (text: string) =>
  text
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((word) => word.length > 2)

/** BM25-flavoured local shortlist: idf-weighted term overlap, no network. */
export function shortlist(task: string, skills: ReadonlyArray<Candidate>, size = SHORTLIST_SIZE): Candidate[] {
  const terms = [...new Set(tokenize(task))]
  if (terms.length === 0 || skills.length === 0) return []
  const docs = skills.map((skill) => tokenize(`${skill.id} ${skill.name} ${skill.description ?? ""}`))
  const df = new Map(terms.map((term) => [term, docs.filter((doc) => doc.includes(term)).length]))
  return skills
    .map((skill, index) => ({
      skill,
      score: terms.reduce((sum, term) => {
        const count = docs[index].filter((word) => word === term).length
        if (count === 0) return sum
        const idf = Math.log(1 + skills.length / (1 + (df.get(term) ?? 0)))
        return sum + idf * (count / (count + 1.5))
      }, 0),
    }))
    .filter((entry) => entry.score > 0)
    .toSorted((a, b) => b.score - a.score)
    .slice(0, size)
    .map((entry) => entry.skill)
}

export interface Decision {
  readonly skillID: string | undefined
  readonly probability: number
}

type Fetch = (url: string, init: RequestInit) => Promise<Response>

/**
 * Ask the decision model to choose one shortlisted skill or "none".
 * Returns undefined skillID when the model picks none, confidence is below
 * threshold, no API key is configured, or the call fails for any reason.
 */
export async function decide(
  task: string,
  candidates: ReadonlyArray<Candidate>,
  options?: { readonly apiKey?: string; readonly model?: string; readonly fetch?: Fetch; readonly threshold?: number },
): Promise<Decision> {
  const apiKey = options?.apiKey ?? process.env.OPENROUTER_API_KEY
  if (!apiKey || candidates.length === 0) return { skillID: undefined, probability: 0 }
  const criteria: Record<string, string> = Object.fromEntries(
    candidates.map((skill) => [skill.id, `${skill.name}: ${skill.description ?? ""}`.slice(0, 300)]),
  )
  criteria[NONE] = "No skill is needed for this task"
  try {
    const response = await (options?.fetch ?? fetch)(DECISIONS_URL, {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: options?.model ?? process.env.FOCUSCODE_DECIDER_MODEL ?? DEFAULT_MODEL,
        state: `User task: ${task}`,
        questions: {
          skill: {
            type: "choice",
            instructions: "Which single skill, if any, should be loaded to help with this task?",
            criteria,
          },
        },
      }),
    })
    if (!response.ok) return { skillID: undefined, probability: 0 }
    const body = (await response.json()) as {
      answers?: { skill?: { choice?: string; probabilities?: Record<string, number>; confidence?: number } }
    }
    const answer = body.answers?.skill
    const choice = answer?.choice
    const probability = (choice && answer?.probabilities?.[choice]) || answer?.confidence || 0
    if (!choice || choice === NONE || probability < (options?.threshold ?? THRESHOLD))
      return { skillID: undefined, probability }
    if (!candidates.some((skill) => skill.id === choice)) return { skillID: undefined, probability }
    return { skillID: choice, probability }
  } catch {
    return { skillID: undefined, probability: 0 }
  }
}

export async function route(
  task: string,
  skills: ReadonlyArray<Candidate>,
  options?: Parameters<typeof decide>[2],
): Promise<Decision> {
  if (process.env.FOCUSCODE_SKILL_ROUTER === "off") return { skillID: undefined, probability: 0 }
  return decide(task, shortlist(task, skills), options)
}

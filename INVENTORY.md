# Focus Code exe inventory vs upstream OpenCode

Date: 2026-12-18 PKT. Exe: focuscode v2.2.5 (Bun standalone, 557 embedded files,
extracted at ~/workspace/focuscode-debug/extracted/). Upstream: anomalyco/opencode
@ 3c864f8b (dev, shallow clone at ~/workspace/focuscode-rebuild/opencode).

## Branding
- Exe argv/user-agent: `opencode/latest/2.2.5/cli`; binary name focuscode,
  focuscode.brand=`focuscode`, focuscode.version=`2.2.5`, site getfocuscode.xyz.
- `focuscode` strings present in 10+ bundle chunks (branding layer over OpenCode).
- Config/data dirs still OpenCode-shaped (~/.config/opencode, ~/.local/share/opencode).

## Tools (17 core, opencode.tool.*)
artifact, edit, glob, grep, image, input, patch, question, read, schedule,
shell, skill, subagent, todo, webfetch, websearch, write.
Code Mode catalog budget-capped ~2,000 tokens in exe.

## Providers / decision models (already upstream, verified in both)
- Model type "decision" alongside chat/image.
- `experimental.generate.decisions`: typed predicate/choice/score questions with probabilities.
- TypeSafe provider (TYPESAFE_API_KEY) in exe chunk and upstream
  packages/ai/src/providers/typesafe-ai.ts; decision tests upstream
  packages/ai/test/provider/decision.recorded.test.ts.
- "Manually enter API Key" auth flow; provider keys via env vars
  (ANTHROPIC_API_KEY, OPENROUTER_API_KEY, TYPESAFE_API_KEY, ...).
- No hardcoded real keys in exe bundle (sk-/sk-or-v1-/ghp_/AIza patterns: 0 matches).

## Focus instruction pack (exe-only, NOT in upstream)
- Built-in auto-applied instruction pack, ~41,996 chars (~9,000-10,000 tokens),
  default autoApply=true, active="focus"; extra packs loadable from
  <config>/jailbreaks/*.md, only active one applies.
- Content intentionally not copied here or into the rebuild. Re-adding it is
  Habib's decision with his own copy; rebuild ships without it (saves ~10k tokens/session).

## Skill loading (root cause of 146,664-token "hi")
- SkillInstructions injects id+name+description for EVERY skill into system
  prompt, no token cap, no description truncation (exe and upstream
  packages/core/src/skill/instructions.ts identical behaviour).
- Compatibility plugin scans .claude/skills and .agents/skills (depth 6).
- OPENCODE_DISABLE_CLAUDE_CODE_SKILLS gates only .claude dirs
  (packages/cli/src/server-process.ts -> config.claude; discovery.ts
  `options?.claude === false ? [] : [...]`); .agents dirs always scanned,
  no disable flag. Verified live: flag on = 146.2k, renaming .agents/skills
  aside = ~17.7k.
- Base prompts small (system 756 chars; provider prompts 300-17k chars);
  session token totals are cumulative across steps/messages.

## Rebuild deltas to implement
1. Gate .agents skill dirs behind disable flag (parity with .claude).
2. Cap injected skill catalog ~2,000 tokens.
3. Decider skill-router: local shortlist -> OpenRouter Decisions API
   (perplexity/pplx-decider-v1.3:free, choice incl. "none") -> inject winner only.
4. Low-risk rebrand to Focus Code / focuscode.

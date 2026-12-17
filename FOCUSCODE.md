# Focus Code

Habib's rebuild of his lost OpenCode fork (exe v2.2.5), from upstream
anomalyco/opencode. Changes vs upstream:

- **Skill catalog cap** (~2,000 tokens): listing 2,000+ installed skills cost
  ~146k context tokens per session. `SkillInstructions` now caps the injected
  catalog and notes how many skills were omitted.
- **Decider skill-router**: local keyword shortlist (top 30) -> OpenRouter
  Decisions API (`perplexity/pplx-decider-v1.3:free`, choice incl. "none") ->
  only the winning skill's instructions are injected. Needs
  `OPENROUTER_API_KEY` in env; off gracefully without it.
  `FOCUSCODE_SKILL_ROUTER=off` disables; `FOCUSCODE_DECIDER_MODEL` overrides model.
- **`.agents` kill switch**: `OPENCODE_DISABLE_AGENTS_SKILLS=1` (or
  `FOCUSCODE_DISABLE_AGENTS_SKILLS=1`) stops scanning `.agents/skills`,
  parity with `OPENCODE_DISABLE_CLAUDE_CODE_SKILLS` for `.claude`.
- `focuscode` bin alias alongside `opencode`.

Not included: the old exe's auto-applied "Focus" instruction pack (~42k chars).
Re-adding it is a deliberate decision, not a default.

# Open-source design workflow

This repository uses a small, project-local agent skill so design decisions are repeatable instead of being rediscovered for every screen.

## Selected stack

| Project | Role | License |
|---|---|---|
| [Taste Skill](https://github.com/Leonxlnx/taste-skill) | Design direction, typography/layout discipline, and browser-review workflow reference | MIT |
| [shadcn/ui](https://github.com/shadcn-ui/ui) | Optional accessible React primitives that can be copied and customized | MIT |
| [FramePilot Design Skill](../.agents/skills/framepilot-design/SKILL.md) | Project-specific rules for Arabic RTL, cinematic SaaS UI, safe interactions, and review | Original project documentation |

## How the team should use it

1. Read `.agents/skills/framepilot-design/SKILL.md` before any meaningful UI task.
2. Inspect the existing page and styles before editing. Keep working behavior intact.
3. Use Taste Skill as a design-process reference when planning a larger redesign. Do not copy its entire package or scripts into this repository without checking their dependencies and license notices.
4. When a new accessible primitive is needed, add only the required shadcn/ui component using its documented CLI. Do not replace the current UI wholesale or install the full component catalog.
5. Review the result at desktop and mobile sizes, test the main action, and report build/browser verification honestly.

## Optional local setup

From the repository root, install only the shadcn CLI when you are ready to add components:

```bash
npx shadcn@latest init
```

Then add only the components required by a feature, for example:

```bash
npx shadcn@latest add button dialog dropdown-menu select tabs tooltip
```

Check the generated configuration and component styling before accepting changes. This project currently uses Tailwind CSS v4; keep the generated setup compatible with the installed Next.js 15 / React 19 stack.

## Scope and limitations

- The skill is stored in this repository under `.agents/skills/`; it is available to compatible coding agents when they open this repository.
- This does not install a global skill into the user's PC or modify the base ChatGPT model. To reuse it in another repository, copy the skill folder or install an equivalent user-level skill in the coding agent.
- No UI dependency has been added by this documentation change. shadcn/ui remains an optional component source until a feature needs it.
- No provider API keys, paid services, or AI-generation credits are required for this design workflow.

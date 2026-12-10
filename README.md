# OpenCode Anti-AI-Slop Pack

Project-scoped standards for OpenCode. The pack is framework-agnostic and intended to be copied into an individual repository.

## Contents

- `AGENTS.md` — primary project instructions
- `DESIGN_SYSTEM.md` — visual direction and design-system rules
- `FRONTEND_RULES.md` — frontend implementation standards
- `UI_UX_WORKFLOW.md` — discovery, UX, design, implementation, iteration
- `QUALITY_ASSURANCE.md` — functional, visual, accessibility, and technical QA

## Install in a project

1. Extract this pack.
2. Copy all six Markdown files into the root of the target project (the same directory as the main README or package manifest).
3. Open that project folder as the OpenCode workspace.
4. Start a new OpenCode session, or ensure the current session has picked up the new instructions.
5. Ask OpenCode to inspect the repository and summarize the detected stack, architecture, available scripts, and any project-specific gaps in these standards.

Example structure:

```text
my-project/
├── AGENTS.md
├── DESIGN_SYSTEM.md
├── FRONTEND_RULES.md
├── UI_UX_WORKFLOW.md
├── QUALITY_ASSURANCE.md
├── README.md
├── package.json / composer.json / ...
└── src/ ...
```

## Suggested first prompt

```text
Read AGENTS.md and the referenced project standards.
Inspect this repository without modifying files.
Report:
1. detected stack and versions,
2. architecture and important directories,
3. existing design system and conventions,
4. available lint/typecheck/test/build commands,
5. gaps or conflicts between the repository and these standards.

Do not install dependencies or edit files yet.
```

## Important notes

- Keep these files in the project root to make them project-scoped. Do not put them in the global OpenCode config directory if you do not want them applied to every project.
- `AGENTS.md` is the instruction entry point. It explicitly tells the agent when to consult the other documents.
- The standards are intentionally framework-agnostic. Existing repository conventions and verified tooling take precedence over assumptions in a generic template.
- Review and customize the files for each project. They are guardrails, not a substitute for product decisions, code review, browser testing, or user research.

Official OpenCode documentation: https://opencode.ai/docs/instructions

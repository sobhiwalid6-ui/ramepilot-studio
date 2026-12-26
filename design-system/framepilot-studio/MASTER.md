# FramePilot Studio — Design System

## Product definition
FramePilot is an Arabic-first, RTL creative production workspace that takes a story from idea and script through characters, scenes, visual continuity, voice recording, editing, preview, and export. It is professional creator software, not a generic analytics dashboard.

## Experience principles
1. Make the next production action obvious.
2. Organize the workspace around the creator's end-to-end workflow, not a flat collection of feature tabs.
3. Keep the primary work surface focused; move administration and usage controls out of the production path.
4. Preserve existing routes, APIs, records, and media behavior when improving presentation.
5. Explain states honestly: ready, in progress, empty, failed, saved, and exported must not be conflated.

## Visual direction
- Character: cinematic, editorial, calm, precise, and premium.
- Existing palette is the source of truth; do not introduce a competing theme.
- Main background: `#0b1014`.
- Main surface: `#11191e`; raised surface: `#172229`.
- Primary text: `#edf2ef`; secondary text: `#91a19f`.
- Teal is the principal action/active accent: `#8fc8b8`.
- Gold `#d9b982` is a restrained editorial highlight, not a second primary CTA.
- Error and destructive states use the existing semantic red token `#e58c83`.
- Keep existing Arabic font fallbacks; use Inter with Noto Sans Arabic/system fallbacks.
- Prefer clear surfaces, fine dividers, and meaningful grouping over glow, decorative gradients, glass effects, or repeated identical cards.

## Layout system
- Desktop workspace: use the available width for a clear production surface and grouped workflow navigation.
- Production stages: (1) Story & Script, (2) Story Structure, (3) Visual Identity, (4) Audio Production, (5) Editing & Export.
- API usage, provider configuration, and project administration are utilities, not production stages.
- Each stage shows its own actions and concise context. The active stage must be visually distinct and also identified semantically.
- Mobile: stack stages in a readable grid, preserve full-width primary actions, and avoid horizontal page overflow.
- Use an 8px spacing rhythm. Keep dense editor content compact but never make controls difficult to tap.
- Use one consistent icon language (Lucide/SVG); never use emoji as structural navigation icons.

## Interaction and accessibility
- Touch controls should be at least 44px high where practical, with clear spacing.
- Every action has visible loading, disabled, success, and error feedback appropriate to its operation.
- Keyboard focus remains visible. Buttons use semantic types and accessible names.
- Respect reduced motion and do not rely on hover to reveal essential controls.
- Maintain correct RTL flow while preserving LTR treatment for URLs, IDs, model names, and numeric values.
- Text contrast should meet WCAG AA; status is communicated with text or icon as well as color.

## Typography and content
- Use concise Arabic labels based on creator tasks: write, structure, generate, record, edit, preview, export.
- Keep headings and descriptions specific; remove generic marketing filler and decorative all-caps labels.
- Use a clear type hierarchy and comfortable Arabic line height. Avoid excessive letter spacing.

## Motion
- Motion is purposeful and tied to user actions (open, select, save, confirm, render).
- Avoid continuous ambient animation and repetitive entrance effects.
- Honor `prefers-reduced-motion`.

## Page-level override policy
The master system governs the whole product. A page-specific document may refine layout or density, but must not silently introduce a new palette, typography system, or interaction language.

## Reference provenance
- UI/UX Pro Max: https://github.com/nextlevelbuilder/ui-ux-pro-max-skill — used for prioritized accessibility, touch, responsive, feedback, and design-system discipline. The upstream package and data are not vendored here.
- Anthropic Frontend Design: https://github.com/anthropics/skills/tree/main/skills/frontend-design — used for distinctive subject-led art direction, intentional typography/layout, restrained motion, concise UX copy, and a plan/review/build/critique workflow. The upstream skill is not copied into this repository.

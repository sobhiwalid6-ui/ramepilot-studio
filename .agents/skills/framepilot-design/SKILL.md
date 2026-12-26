---
name: framepilot-design
description: Design, implement, and review polished, accessible, responsive product interfaces for FramePilot Studio and related SaaS projects. Use for dashboard, workspace, editor, settings, forms, dialogs, navigation, and visual redesign tasks.
---

# FramePilot Design Skill

Use this skill whenever changing a user-facing interface. The goal is a distinctive, production-quality product UI—not a generic AI dashboard.

## 1. Start with the product, not decoration
- Identify the user's task, primary action, important information, and empty/loading/error/success states before changing layout.
- Preserve existing product behavior, routes, API contracts, data flow, and permissions unless the task explicitly changes them.
- Inspect the existing page and shared styles first. Reuse established patterns; do not redesign unrelated screens.
- For each change, state the visual problem being solved and keep scope tight.

## 2. FramePilot visual direction
- Product: professional AI story-to-video production studio.
- Current stack: Next.js 15, React 19, TypeScript, Tailwind CSS v4, Arabic-first RTL.
- Default direction: cinematic, focused, premium creative software; calm dark surfaces, restrained violet/teal accents, clear hierarchy.
- Do not add glow, gradients, blur, glass effects, badges, or decorative cards by habit. Use them only when they clarify hierarchy or communicate state.
- Use real product language and concise Arabic labels. Never invent capabilities, metrics, AI status, or success.
- Keep Arabic RTL correct, including mixed Latin terms, numbers, icons, timelines, and keyboard hints.

## 3. Layout and hierarchy
- Give each screen one clear primary action.
- Establish a strong page title, short context, and grouped task areas.
- Align edges and spacing consistently. Prefer a small number of meaningful regions over many nested cards.
- Use tables for dense structured data, timelines for sequential production, and cards only when items are independently scannable.
- On desktop, use available width deliberately; on mobile, stack content and preserve the main action.
- Do not put destructive actions beside frequent primary actions. Require confirmation for destructive changes.

## 4. Typography, color, and spacing
- Use a consistent type scale and readable Arabic font fallback. Avoid tiny uppercase labels and excessive letter spacing.
- Use design tokens/CSS variables already present before adding new colors or arbitrary values.
- Reserve semantic colors for success, warning, error, and active states. Do not rely on color alone.
- Use a consistent spacing rhythm and border radius. Avoid one-off values unless the layout requires them.

## 5. Components and implementation
- Prefer accessible, reusable components. Consider shadcn/ui (MIT) as the component foundation when adding new UI primitives; use its CLI selectively rather than adding every component.
- Existing project styles and components take precedence over introducing a second design system.
- Keep components small and typed. Avoid duplicated inline styles and one-off CSS when a shared pattern is appropriate.
- Use Lucide icons consistently; icon-only controls need accessible labels/tooltips.
- Every visible control must work. No decorative buttons, fake toggles, dead links, or placeholder interactions.
- Forms need labels, validation, disabled/loading states, and clear feedback.
- Dialogs need keyboard support, focus handling, clear cancel/confirm actions, and safe destructive wording.

## 6. Accessibility and responsive behavior
- Use semantic HTML and correct button/link types.
- Ensure keyboard navigation and visible focus states.
- Respect reduced-motion preferences. Motion should explain state or guide attention, not distract.
- Check contrast and text scaling. Never encode meaning through color alone.
- Verify narrow phone widths, tablet, and desktop. Avoid horizontal overflow, clipped controls, and tiny tap targets.

## 7. Design workflow
1. Inspect the target page, its parent layout, shared CSS/tokens, and relevant components.
2. Briefly identify the current issue and desired hierarchy.
3. If the task is a major redesign, study at least three relevant real product references; borrow principles, not copied layouts or branding.
4. Propose one coherent art direction before implementation. Avoid presenting random palettes or component collections.
5. Implement the smallest complete change using the existing stack.
6. Check the actual page in a browser when browser tooling is available. Inspect desktop and mobile.
7. Exercise the primary interaction and one failure/empty state.
8. Run typecheck/lint/build where available. Report exactly what was and was not verified.

## 8. Review gate
Before calling UI work complete, verify:
- [ ] Visual hierarchy and primary action are immediately clear.
- [ ] Arabic RTL and mixed-direction content render correctly.
- [ ] Desktop and mobile layouts are usable.
- [ ] Buttons, links, forms, dialogs, and menus work.
- [ ] Loading, empty, error, and success states are truthful.
- [ ] Focus, keyboard, contrast, and reduced motion are considered.
- [ ] Existing behavior and data contracts were preserved.
- [ ] Typecheck/build/browser verification status is reported honestly.

## 9. Open-source references
- Taste Skill: https://github.com/Leonxlnx/taste-skill (MIT). Its design-direction and browser-review workflow is a reference; this project skill is a FramePilot-specific workflow, not a bundled copy of the upstream package.
- shadcn/ui: https://github.com/shadcn-ui/ui (MIT). Use selectively for accessible, customizable React components.
- Keep attribution and each dependency's license when copying or vendoring upstream code.


## 10. Apply the two upstream design skills

This project skill combines selected principles from two public references. It does not claim that the underlying model has been retrained, and it does not vendor or copy their full skill packages.

### UI/UX Pro Max
Reference: https://github.com/nextlevelbuilder/ui-ux-pro-max-skill
- Prioritize accessibility, touch interaction, performance, responsive layout, typography/color tokens, form feedback, and predictable navigation.
- For RTL, check directional icons, ordering, mixed Arabic/Latin content, and mobile layouts explicitly.
- Prefer one coherent design system over one-off styling.
- Do not claim that the upstream searchable database or CLI was run unless its files and search script are actually present and executed in this repository.

### Anthropic Frontend Design
Reference: https://github.com/anthropics/skills/tree/main/skills/frontend-design
- Begin with the actual subject matter and the creator's task; make the interface feel like a story-production studio rather than a generic SaaS dashboard.
- Plan color, typography, layout, and interaction before coding; critique the plan for generic defaults.
- Use structure to communicate workflow and hierarchy, not decoration.
- Use motion sparingly and only when it explains a state change or user action.
- Write concise, specific interface copy from the creator's point of view.
- Review the result against the brief and remove unnecessary visual elements.

### Combined rule
Use UI/UX Pro Max for the usability/accessibility quality floor, and Frontend Design for a distinctive, subject-led visual point of view. FramePilot's existing design tokens, behavior, routes, and data contracts remain authoritative.

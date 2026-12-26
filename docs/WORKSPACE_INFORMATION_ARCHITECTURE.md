# Workspace Information Architecture

## Current problem
The workspace exposed nine destinations as peers in one flat row. That made the user choose between unrelated actions without showing the natural production order.

## Primary production journey
1. **القصة والكتابة** — Central Brain and Script Library.
2. **بناء القصة** — Scenes and Characters, including paragraph-to-scene/speaker relationships.
3. **الهوية البصرية** — Image Studio and Media Library; character references support visual consistency.
4. **التسجيل الصوتي** — Narrator/character voice settings and paragraph recordings.
5. **الإنتاج والإخراج** — Production Control Center, full-story preview, editing, and export.

## Secondary utilities
- AI usage and budget are accessible but are not presented as a production stage.
- AI provider settings remain in project settings, not in the creator's primary workflow.
- The separate editing route remains available through the existing “فتح استوديو المونتاج” action.

## Navigation behavior
- Keep the existing internal tab keys and callbacks to avoid breaking existing behavior.
- Group current destinations into meaningful stages.
- Selecting a destination only changes the active view; existing data-generation and loading callbacks continue to run as before.
- The active destination is indicated visually and with `aria-pressed`.
- Stage metadata uses existing project/script counts only; it must not claim a stage is complete when no completion model exists.

## Responsive behavior
- Desktop: five compact stage groups with equal visual weight.
- Tablet: three columns.
- Phone: two columns, collapsing to one column on very narrow screens.
- No horizontal scrolling is required to reach a production destination.

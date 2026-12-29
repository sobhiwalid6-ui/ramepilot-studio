# FramePilot Studio — unified branch audit
Date: 2026-12-29
Branch: `integration/framepilot-unified-2026-12-29`
PR: #22 (open, draft; targets `main` — do not merge without explicit approval)

## Verified repository/CI facts
- Unified branch compares as 72 commits ahead of `main`, 0 behind.
- PR #22 contains 26 changed files (454 additions, 99 deletions).
- The exact PR head checked: `6c690a0ffe11f7af3037aaaacac63307105d08cd`.
- GitHub Actions workflow `FramePilot CI` run #220 completed successfully. Its `build` job passed: npm install, Prisma generate, and `npm run build`.
- Vercel status for that exact head is success.
- These checks establish compilation/build/deployment status only. They do not establish browser end-to-end behavior or successful live AI provider calls.

## Consolidated feature areas present on the unified branch
- Project library counters and project management (PR #20 changes are in the unified branch).
- Scene motion preferences and duration controls (PR #21 changes are in the unified branch).
- Full-story audio route and metadata handling (PR #19 changes are in the unified branch).
- Manus audio polling/webhook-related handling and typing fixes (PR #17/#18 code areas are represented in the unified branch).
- Gemini brain and editor/project workspace changes, including overlapping work from PR #13 and PR #9 paths.
- Existing project/script/scene/character/image APIs remain represented in the unified branch.

Presence in source is not the same as end-to-end verification. Mark the following as **implemented, test required** until tested in Preview:
1. Full-story MP3/WAV upload, reload persistence, playback and Media Library copy.
2. Full-story generation with Hakim and Manus continuation/polling; do not create paid Manus tasks during audit.
3. Audio Studio edits (trim, remove middle range, pauses, speed, WAV export) and single master narration in montage.
4. One narrator identity across narration/dialogue.
5. Scene motion modes, manual duration, narration-match mode, save/reload and short render.
6. Project deletion and lifetime project/image/character counters.
7. Media Library indexing and behavior when the MediaAsset table is unavailable.
8. Gemini story generation and the remaining configured provider paths (no live credit-consuming calls without explicit approval).

## Static review findings / risks
- `src/app/api/projects/[projectId]/route.ts` calls `ensureSceneMotionColumns()` before GET/PATCH. If the runtime DB role cannot run ALTER TABLE, project load/update can return 503. Confirm DB permissions and the intended schema rollout before treating this as production-safe.
- The manual scene-motion SQL was updated on the unified branch to use `ADD COLUMN IF NOT EXISTS` for all three columns. It is now safe to rerun, but it has **not** been executed against production.
- Scene-motion preferences are also added by runtime bootstrap. Choose/document one controlled schema deployment path so the manual SQL and runtime bootstrap do not become conflicting operational procedures.
- Full-story audio stores data URLs in Script and optionally duplicates them into MediaAsset. The route caps audio at 30 MB; verify storage/database limits and large-story behavior.
- Project deletion cascades through related project data. It is destructive and must only be tested using a disposable test project.
- Stats updates are best-effort after project/image/character mutations. Verify counters remain correct when the stats table is initially absent or a write fails.
- `prisma/schema.prisma` on this branch still declares AISettings.textModel default as `gemini-2.5-flash`, despite the earlier model migration PR #5. Check whether this default is actually used when settings are first created; do not change blindly without tracing settings initialization.

## PR/branch handling
- PR #22 has been converted to Draft to prevent accidental production merge while it remains under audit.
- PR #19, #17, #18, #21 and #13 remain separate open PRs in GitHub. Their overlapping code areas appear in the unified branch, but do not close them until their exact head commits and unique changes have been compared and accounted for.
- PR #9 remains open; editor path overlap alone is not proof that every change is present.
- Closed temporary integration PRs #23/#24 are not assumed merged.
- No production merge, database migration, data deletion, paid AI generation, or webhook registration was performed.

## Next safe steps
1. Compare each remaining open PR head against the unified branch and identify any unique commits/files not represented.
2. Review the complete diffs for API/data safety and resolve the schema/default concerns above.
3. Deploy/test the unified branch in Preview with a disposable project and no paid generation.
4. Record each test as pass/fail/not run. Only after all required checks pass, prepare a production PR for explicit user approval.

## Follow-up integration completed during audit
- Restored PR #9's distinct scene-by-scene preview control in the unified editor. It advances the selected scene, plays that scene's saved paragraph audio sequentially, and falls back to the scene duration when no paragraph audio exists. This is separate from the already-verified complete WebM preview/MP4 export workflow.
- Made the scene-motion manual SQL idempotent with `IF NOT EXISTS`.
- These two follow-up commits have not yet received a fresh successful CI/Vercel result. Do not mark them build-verified until checks report success.

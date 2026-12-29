# FramePilot Studio — unified branch audit
Date: 2026-12-29
Branch: `integration/framepilot-unified-2026-12-29`
PR: #22 (open, ready for review, targets `main`; not merged)

## Current repository and CI facts
- PR #22 head: `7656d7bc7d9119120af3d1bb1a182c5a378c0055`.
- PR #22 is open, not draft, mergeable according to GitHub, and not merged.
- PR #22 currently contains 76 commits, 27 changed files, 581 additions and 99 deletions.
- GitHub Actions `FramePilot CI` run #223 completed successfully for this exact head.
- Vercel combined status is `success` for this exact head.
- These checks establish CI/build and deployment status only. They do not establish browser end-to-end behavior, correct database permissions, or successful live AI provider calls.
- The Preview URL itself and end-to-end browser behavior have not yet been independently verified in this audit.

## Consolidated feature areas present in source
- Central Brain story/script generation and project production package.
- Audio Studio full-story audio paths, upload and narration editing/master-track integration.
- Scene and character image workflows and Media Library.
- Per-scene camera motion and duration preferences.
- Complete-story preview, sequential scene preview, and MP4 export workflow.
- Project management, project/image/character counters, and API usage/cost tracking.
- Persisted AI provider settings.

Presence in source is not the same as end-to-end verification. Keep these marked **implemented, test required** until tested in Preview:
1. Full-story MP3/WAV upload, reload persistence, playback and Media Library copy.
2. Audio generation/continuation paths, including Hakim and Manus; do not create paid Manus tasks during audit.
3. Audio Studio edits (trim, remove middle range, pauses, speed, WAV export) and single master narration in montage.
4. One narrator identity across narration/dialogue.
5. Scene motion modes, manual duration, narration-match mode, save/reload and short render.
6. Project deletion and lifetime project/image/character counters.
7. Media Library indexing and behavior when the MediaAsset table is unavailable.
8. Gemini story generation and remaining configured provider paths; no live credit-consuming calls without explicit approval.
9. Complete-story and sequential-scene preview, MP4 output, audio sync and persistence/cleanup.

## Static review findings / risks
- `src/app/api/projects/[projectId]/route.ts` calls `ensureSceneMotionColumns()` before GET/PATCH. If the runtime DB role cannot run ALTER TABLE, project load/update can return 503. Confirm DB permissions and intended schema rollout before treating this as production-safe.
- Manual scene-motion SQL uses `ADD COLUMN IF NOT EXISTS` for all three columns. It is idempotent but has not been executed against production.
- Scene-motion preferences are also added by runtime bootstrap. Choose/document one controlled schema deployment path so manual SQL and runtime bootstrap do not become conflicting operational procedures.
- Full-story audio stores data URLs in Script and optionally duplicates them into MediaAsset. The route caps audio at 30 MB; verify storage/database limits and large-story behavior.
- Project deletion cascades through related project data. Test only with a disposable project.
- Stats updates are best-effort after project/image/character mutations. Verify counter consistency when the stats table is initially absent or a write fails.
- `prisma/schema.prisma` still declares AISettings.textModel default as `gemini-2.5-flash`. Trace settings initialization to determine whether this stale default can affect newly created settings; do not change blindly.

## PR/branch handling
- PR #22 is the consolidated integration branch and remains unmerged. Do not merge to `main` without explicit user approval.
- PR #19, #17, #18, #21, #13 and #9 must remain open until their exact head commits and unique changes are compared and accounted for. Do not close or delete branches based only on overlapping file paths.
- Closed temporary integration PRs #23/#24 are not assumed merged.
- No production merge, production database migration, destructive data deletion, paid AI generation, or webhook registration was performed.

## Safe validation plan
1. Compare remaining open PR heads against the unified branch and identify unique changes not represented.
2. Review API/data safety and resolve schema/default concerns.
3. Validate the deployed Preview with a disposable project and no paid generation.
4. Record every feature as pass/fail/not run. Only after required checks pass, prepare production merge for explicit user approval.

## Follow-up integration recorded
- Restored the distinct sequential scene preview control in the unified editor. It advances through scenes, plays saved paragraph audio where available, and falls back to scene duration when no paragraph audio exists. This is separate from complete-story preview/MP4 export.
- Made scene-motion manual SQL idempotent with `IF NOT EXISTS`.
- Both follow-up changes are included in the current head and covered by the successful CI/Vercel statuses above; their runtime behavior still requires Preview testing.


## Cross-PR comparison follow-up
- PR #9: its unique editor change is the sequential scene preview. The unified editor contains the preview state, playback loop and UI; retained in the unified branch. The original PR remains open pending final validation.
- PR #13: comparison exposed that the temporary Gemini API 2 test UI and `keySlot=secondary` API path were still present. Removed both from the unified branch in follow-up commits. Normal configured Gemini provider selection remains intact. No provider call was made.
- PR #17: verified its Manus audio queue continuation helper, safe paragraph-first persistence when MediaAsset indexing fails, and webhook behavior are present in the unified branch.
- PR #18: verified the production build script does not run `prisma db push`, and Manus response typing changes are present in the unified branch.
- PR #19: compare reports zero commits ahead and 40 behind for its head relative to the unified branch; its head is an ancestor of the unified branch. No unique commit remains from that PR head.
- PR #21: scene motion/duration fields, route handling, editor controls and idempotent manual SQL are represented in the unified branch. The old PR remains divergent and conflicted; do not merge it separately.
- These comparisons are static source/history checks, not end-to-end verification. Keep the relevant feature tests in the validation list above.

# Mobile build roadmap

## v1.1 mobile foundation
- Fixed bottom navigation for narrow screens.
- Improved mobile spacing, touch targets, scene rows and modal placement.
- Mobile-safe form sizing.
- Android browser workflow documentation.

## Next milestones
1. PostgreSQL persistence and user-scoped data.
2. Script-to-scenes engine with editable narration, visual prompt, shot type, duration and continuity notes.
3. Character Bible with stable reference traits and scene-character links.
4. Media storage abstraction, generation queue, retries and provider adapters.
5. Voice workflow with per-scene narration, voice presets and pronunciation dictionary.
6. FFmpeg assembly, subtitles, audio mix and export history.
7. Authentication, authorization, rate limits, billing, audit logs, observability and backups.

## Architecture rules
- Never expose provider API keys in client components.
- Keep provider formats behind server-side adapters.
- Treat generation as asynchronous jobs.
- Store media in object storage and metadata in PostgreSQL.
- Scope every project, scene, character and asset query to the authenticated user.
- Keep provider-independent asset metadata.

## Current limitations
UI data is still demo/client state. AI generation, authentication, cloud storage, background jobs, FFmpeg and billing are not implemented.
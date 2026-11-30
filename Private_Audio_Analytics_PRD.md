---
title: "Private Audio Listening & Behavioral Analytics System"
subtitle: "Product Requirements Document (PRD)"
author: "Private one-time analysis project"
date: "30 November 2026"
geometry: margin=0.85in
fontsize: 10pt
colorlinks: true
---

**Version:** 1.0  
**Status:** Ready for Development  
**Project type:** Private, one-time analytical website  
**Users:** Owner/administrator and invited listeners

# 1. Project Overview

## 1.1 Purpose

Develop a lightweight, private website that serves **exactly three predetermined audio recordings** to multiple people and records detailed listening behavior. Each visitor can play, pause, seek, rewind, skip, and replay recordings without registering. An administrator can inspect listening behavior by recording, person/visitor identifier, and visit/session, and can export the underlying data.

This is a one-time personal research/analysis project, **not a commercial audio platform**. There must be no audio-upload workflow, public accounts, payment system, subscription, comments, or content-management interface.

## 1.2 Goals

1. Provide one responsive listening page containing three fixed audio players.
2. Record detailed playback events and accurate listening coverage.
3. Recognize returning browser profiles using persistent first-party cookies.
4. Support optional unique recipient links for better attribution across sessions.
5. Maintain isolated listener and session histories.
6. Visualize listening, rewinding, skipping, replays, and completion in a private dashboard.
7. Protect the audio from casual downloading, without promising impossible download prevention.
8. Disclose detailed tracking and implement appropriate consent and deletion controls.

# 2. Roles and Access

**Listener:** Opens a link; sees three recordings; uses play/pause, timeline seeking, and volume; can return later. No sign-in required. Cannot view analytics, upload audio, or access administrative APIs.

**Administrator:** Authenticates to a separate dashboard; sees aggregate and visitor-level reports; filters by recording, visitor, session, and date; creates/revokes invitation links; exports analytics; deletes records when required.

# 3. Listening Experience

## FR-01: Fixed audio catalog

- Display **Audio 1**, **Audio 2**, and **Audio 3**, each with configurable title, fixed file reference, and duration.
- Render accessible responsive playback controls: play/pause, progress, elapsed/duration display, seek bar, and volume.
- No upload, add-audio, edit-audio, visible download, or public account controls.
- Deliver content from private object storage through authorized short-lived URLs or controlled streaming with byte-range support.
- Audio should stream without needing to load the entire asset before playback.

**Acceptance:** Exactly three recordings play on supported desktop and mobile browsers. Other recordings cannot be uploaded through the site.

## FR-02: Shared and personalized links

- Shared URL can be used by many visitors, each receiving a separate anonymous visitor ID.
- Optionally issue a unique invitation link per intended recipient, such as `/listen?invite=<random-token>`.
- Store only a securely generated token hash in the invitation database.
- Admin may label invitations and revoke future access where links are protected.
- Invitation identity and browser visitor identity remain separate: forwarding a personalized link may cause misattribution.

# 4. Visitor Identity and Sessions

## FR-03: Persistent anonymous visitor ID

On the first eligible visit, create a cryptographically random browser identifier and store it in a first-party cookie. On later visits from the same browser profile, use this identifier to associate newly collected activity with the existing visitor record.

**Cookie settings:** `HttpOnly`, `Secure`, suitable `SameSite` mode (initially `Lax`), a 180-day configurable expiration, and server-side integrity protections. Do not store personal data inside the cookie. Apply consent controls before nonessential tracking cookies where legally required.

**Identity limitation:** Cookies can survive closing and reopening the browser but are not permanent, nor proof of a real human's identity. Clearing cookies, changing browser/device, or private mode may result in a new ID; multiple people on a shared browser may share an ID. Do not secretly fingerprint visitors to circumvent these choices.

## FR-04: Sessions

Each visit/session must have a separate `session_id` associated with `visitor_id` and optionally `invitation_id`. Configure a 30-minute inactivity timeout. Record start, last activity, end/estimated end, and limited device/browser information. Preserve all sessions under the same visitor when appropriate. If a tab closes unexpectedly, treat the last confirmed heartbeat as the last *observed* position, not a guaranteed exit point.

# 5. Playback Event Specification

All timestamps must be stored in UTC and displayed with configurable local-time conversion. Distinguish event occurrence time from server receipt time. Validate, order, and deduplicate event delivery.

| ID | Tracking feature | Data and behavior |
|:---|:---|:---|
| TR-01 | Link opened | Page visit, visitor, session, timestamp |
| TR-02 | First play | First play timestamp, audio, position |
| TR-03 | Play count | Play, resume, and restart events distinctly classified |
| TR-04 | Listening duration | Actual active wall-clock playback, excluding pause/buffer/seek |
| TR-05 | Pause | Paused at timestamp and media position |
| TR-06 | Stop / exit | Last observed position and confidence/estimation flag |
| TR-07 | Rewind | Seek from later position to earlier position |
| TR-08 | Skip forward | Seek from earlier position to later position |
| TR-09 | Replay | Repeated traversal of previously covered audio intervals |
| TR-10 | Completion | End reached separately from >=95% unique coverage |
| TR-11 | Most-played part | Section-level cumulative playback passes and time |
| TR-12 | Most-rewound part | Backward-seek origin, destination, and replay frequency |
| TR-13 | Listening history | Chronological action timeline, grouped by session |
| TR-14 | Device info | Browser/OS/device and optional approximate region |

## 5.1 Seek detection

Capture audio media events (`play`, `pause`, `seeking`, `seeked`, `ended`, `waiting`, `playing`, `ratechange`, and progress updates). Record position-before, position-after, seek direction, audio ID, visitor ID, session ID, timestamp, and playback rate. Forward seeks create candidate skipped intervals; backward seeks create rewind records. Ordinary advancing playback must never count as seeking.

## 5.2 Actual listening time versus coverage

Maintain playback intervals built from active playing states, seek transitions, playback rate, and reliable periodic progress reporting. **Actual listening duration** is elapsed wall-clock time while active audio is played. **Unique coverage** is the union of media timeline positions actually traversed. **Replay exposure** is repeated traversals of the same positions.

Example: A listener plays 0:00-0:30, rewinds to 0:10, then plays to 0:40. Actual playback time is approximately 60 seconds at 1x, but unique covered audio is approximately 40 seconds.

At 2x speed, 60 seconds of media timeline coverage normally corresponds to about 30 seconds of real listening time. Buffering and paused periods do not count.

## 5.3 Heartbeats and reliability

- Send playback progress/heartbeat packets approximately every **five seconds** while actively playing, plus state-changing events.
- Include anonymous visitor/session IDs, audio ID, sequence number, current media position, playback rate, playback state, client event ID and timestamp.
- Persist batched events; retry transient failures; deduplicate using unique IDs.
- On page hide/exit, attempt a final lightweight delivery when supported, but do not assume it will arrive.
- Do not block playback if telemetry temporarily fails; show missing/estimated data honestly.
- Do not infer that the person actually listened attentively merely from a playing audio element.

# 6. Completion and Analytical Definitions

| Metric | Definition |
|:---|:---|
| Unique visitors | Distinct observed browser visitor IDs, not verified unique people |
| Sessions | Recorded sessions across visits |
| Play actions | Valid transitions to playing state; classified by first play/resume/restart |
| Listening time | Sum of verified active wall-clock playback durations |
| Unique coverage | Duration of the union of media positions actually played |
| Coverage percentage | Unique covered duration / recording duration |
| End reached | Player emitted a verified natural end event |
| Full coverage | Unique coverage >=95% of recording duration (configurable) |
| Rewind count | Valid backward seeks |
| Forward skip count | Valid forward seeks |
| Replay | Repeated playback coverage of a media interval |
| Most-played section | Interval with highest playback passes / listening exposure |
| Most-rewound section | Frequently targeted/originated backward seeks, separately defined |
| Most-skipped section | Interval most frequently bypassed during forward seeks |

Reaching the end after skipping forward must **not** be interpreted as having heard the full recording. A seek over an interval is not listening coverage.

# 7. Heatmaps and Reports

## FR-05: Per-second listening heatmap

Calculate for each second of each recording:

- Count of playback passes.
- Distinct browser visitor IDs with coverage.
- Cumulative listening exposure.
- Rewind origin/destination activity.
- Forward-skipped interval frequency.

Allow user-facing aggregation at 1, 5, 10, and 30 seconds depending on length. Filter by recording, visitor, session, and date range. Show most-played, most-rewound and most-skipped sections as explicit ranked intervals with definitions, not vague claims about listener attention.

## FR-06: Dashboard overview

The admin landing page shows total identified visitors, page visits, sessions, play actions, actual listening time, returning visitors, coverage/completion rates, and comparisons across Audio 1, Audio 2 and Audio 3.

## FR-07: Recording-specific view

For each recording show unique listeners, starts, listening time, average time, unique coverage, full-coverage percentage, end-reached percentage, playback heatmap, rewind locations, skip intervals, and visitor activity table.

## FR-08: Visitor detail

Display stable visitor ID, optional invitation label, first and last visit, session count, approximate device/browser details, totals across all three recordings, per-audio engagement, and full session timelines.

**Example event timeline:**

| Time | Event | Recording | Position |
|:---|:---|:---|:---|
| 10:30:00 | Page opened | - | - |
| 10:30:08 | First play | Audio 1 | 0:00 |
| 10:31:12 | Rewind | Audio 1 | 1:04 to 0:35 |
| 10:31:53 | Skip forward | Audio 1 | 1:16 to 2:10 |
| 10:32:18 | Pause | Audio 1 | 2:35 |
| 10:33:04 | Last observed | Audio 1 | 2:48 |

## FR-09: Export

Export visitor summary, event log, session history, per-second heatmap, and audio-specific metrics as CSV. Preserve UTC timestamps and include metric definitions/column names.

# 8. Data Model

**visitors**: `visitor_id`, `created_at`, `last_seen_at`, `cookie_expires_at`, optional `invitation_id`.

**invitations**: `invitation_id`, `token_hash`, `recipient_label`, `created_at`, `revoked_at`.

**sessions**: `session_id`, `visitor_id`, `invitation_id`, `started_at`, `last_activity_at`, `ended_at`, `browser`, `operating_system`, `device_type`, optional `approximate_region`.

**audio_files**: `audio_id`, `title`, `duration_seconds`, `storage_key`, `display_order`; preconfigured to exactly 3 records.

**playback_events**: `event_id`, `visitor_id`, `session_id`, `audio_id`, `event_type`, `event_timestamp`, `received_at`, `position_before`, `position_after`, `playback_rate`, `sequence_number`.

**playback_intervals**: `interval_id`, `visitor_id`, `session_id`, `audio_id`, `audio_start_second`, `audio_end_second`, `wall_start_time`, `wall_end_time`, `playback_rate`, `duration_seconds`, `confidence_status`.

Validate foreign keys, event types, media positions and audio durations. Ensure unique event IDs support idempotent retries. Admin-only queries must be authorized server-side. Do not trust caller-provided visitor IDs as identity without binding them to the server session.

# 9. Proposed Technical Architecture

| Layer | Recommended choice |
|:---|:---|
| Frontend | Next.js + Tailwind CSS |
| Audio playback | Custom HTML5 Audio player |
| Backend | Next.js server/API routes |
| Database | Supabase PostgreSQL |
| Audio storage | Private Cloudflare R2 bucket |
| Hosting | Vercel |
| Authentication | Admin-only secure authentication |
| Data visualizations | Recharts or equivalent |
| Analytics engine | Custom playback event processing and aggregation |

**Data flow:** Shared/personalized link -> privacy disclosure and visitor cookie -> session -> three fixed audio players -> event API -> validated database events and intervals -> aggregation -> private admin dashboard.

The implementation can use signed, short-lived streaming access URLs or an authenticated proxy supporting HTTP range requests. No permanent public URL for stored audio should be exposed. Browser playback cannot be made perfectly non-downloadable; a technically capable visitor may recover or record content.

# 10. Routes / Screens

- `/listen`: Three fixed players, straightforward controls, tracking notice/consent, no download/upload button.
- `/admin/login`: Secure admin authentication.
- `/admin`: Overview metrics and comparison of three recordings.
- `/admin/audio/[id]`: Per-recording timeline, heatmap, rewind/skip analysis.
- `/admin/visitors/[id]`: Visitor and session timeline, per-recording behaviors.
- `/admin/manage`: Invitations, exports, retention and deletion settings.

# 11. Privacy and Security

The app must clearly disclose that it records detailed individual playback behavior and a persistent browser identifier. Obtain consent before nonessential cookies/analytics where required; provide a way to withdraw consent and request deletion. Minimize device and location data. Approximate IP-derived location, if used, must not be described as precise location. Avoid invasive fingerprinting.

- Require HTTPS and secure server-side admin authentication.
- Enforce server-side admin authorization for every analytics/data/export endpoint.
- Rate-limit and validate telemetry ingestion.
- Protect signed audio URLs; avoid storing storage credentials in the frontend.
- Store invitation token hashes and use unguessable IDs.
- Protect against forged/duplicate events; disclose that client-side telemetry cannot be fully tamper-proof.
- Make retention configurable. Initial proposal: 180-day cookie, 30-minute inactivity session, raw analytics retention of 90 days after collection finishes, summary retention until project deletion.
- Allow owner to export and delete identifiable tracking records, including associated intervals/events as appropriate.

# 12. Nonfunctional Requirements

**Performance:** The listening page should be lightweight and responsive; analytics reporting must not stall playback. Private audio delivery should support seeking.

**Reliability:** Batch and retry failed event submissions; deduplicate repeats. Report uncertainty if the last heartbeat is missing or a network connection ends unexpectedly.

**Compatibility:** Recent stable versions of Chrome, Edge, Firefox, Safari, Android browsers and iOS Safari.

**Accessibility:** Keyboard-operable buttons and seek control, readable labels, adequate contrast, and mobile-friendly layout.

# 13. Acceptance Tests

| Scenario | Expected result |
|:---|:---|
| First eligible visit | New visitor ID generated and persisted |
| Refresh / reopen same browser | Existing visitor ID reused while cookie persists |
| Cookie cleared / another browser | A new visitor ID may be created |
| Same visitor returns tomorrow | New session linked to existing visitor |
| Two visitors play concurrently | Separate visitors and sessions are maintained |
| Play / pause / resume | Each action is correctly recorded |
| Rewind 2:00 to 1:30 | Backward seek of 30 seconds recorded |
| Skip 0:30 to 1:10 | Forward seek of 40 seconds recorded |
| Listen to repeated interval | Heatmap shows additional traversal |
| Seek directly to end | Does not produce false full-coverage completion |
| Listen at 2x speed | Wall-clock duration and media coverage correctly differ |
| Lose network / close tab | Last observed state retained, marked approximate as needed |
| Retry same telemetry event | Duplicate not counted twice |
| Admin accesses dashboard | Authenticated reports load |
| Listener accesses analytics endpoint | Access denied |
| Export CSV | Data and timestamp fields download correctly |

# 14. Development Plan

**Phase 1 - Listener page:** Responsive UI, three configured recordings, private streaming, disclosure.

**Phase 2 - Identity and capture:** Cookie identity, invitations, sessions, event collectors, heartbeats, ingestion validation, retries.

**Phase 3 - Analytics:** Listening intervals, duration/coverage computations, replay/seek statistics, per-second heatmaps.

**Phase 4 - Admin:** Authentication, overview, recording pages, visitor/session detail, CSV exports, data controls.

**Phase 5 - Validation and deployment:** Browser tests, event consistency, concurrency tests, access control, privacy compliance, deploy.

# 15. Out of Scope

- Audio uploads or content editing interfaces.
- More than the fixed three recordings.
- Public accounts or mandatory listener login.
- Subscriptions, billing, social features, comments, ratings, playlists.
- Guaranteed prevention of downloading or recording browser-playable audio.
- Guaranteed verification of personal identity based on cookies.
- Covert fingerprinting to recover identity after cookie deletion.
- Unsupported claims about actual attention or hearing.

# 16. Success Criteria

The project succeeds when multiple visitors can independently open one listening site with exactly three fixed recordings; returning browser profiles can be recognized as long as their cookie persists; events correctly track starts, pauses, seeks, rewinds, skips, replays, ends and progress; listening time is distinguished from coverage; reliable per-audio and per-visitor heatmaps and timelines appear in an admin-only dashboard; the owner can export and delete data; and privacy, security and technical limits are clearly handled.

# 17. Final Deliverables

1. **Listener site:** Three fixed audio files; responsive player; no upload or visible download function.
2. **Identity layer:** Persistent first-party browser visitor IDs; session records; optional unique invitation links.
3. **Analytics engine:** Validated event and playback interval storage, progress updates, skip/rewind/replay and coverage analysis.
4. **Private dashboard:** Aggregate, per-recording, per-visitor and per-session reporting with heatmaps.
5. **Exports and control:** CSV data exports; invitations and data-retention management.

**Final goal:** Understand, with transparent and appropriately consented telemetry, which portions of three audio recordings each visitor actually played, skipped, rewound or replayed across visits.

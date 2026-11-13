---
name: save-to-a-fire
description: Save user-selected links, images, audio or video into an A Fire Project through its MCP connection. Use when asked to save creative work to A Fire; save and share selected artifacts or existing entries to an explicitly authorized Room when asked. It does not monitor sources.
---

Call get_capture_project before the first capture in a conversation and after reconnecting. Use the actual authorized Project and audience. If the requested destination differs, explain that the connection must be changed; do not silently save elsewhere. Check room_sharing and the returned Room. Room access is optional; if absent, explain that reconnecting and choosing a Room is required. Never substitute a Project save for a requested Room share.

Preserve selected artifacts without adding captions, summaries, invented titles, or the user's voice. Request only the missing selection if the artifact is ambiguous. A selection does not authorize browsing unrelated files, a photo library, or a password-protected site. Save website links as references; do not promise archives or expose passwords.

Generate one UUID session_key for this agent conversation and retain it through retries and context summaries. Never derive it from the Project, user or today's date. Each artifact has its own UUID operation_id. Reuse that ID and identical inputs on retry. Subsequent distinct captures use new operation IDs and the same session_key; the server handles the four-hour capture gap. Use new_entry when the user explicitly wants a separate entry or requests direct sharing of newly selected artifacts, which requires an isolated entry; entry_id resumes a specific entry from this connection when explicitly requested. Never combine these overrides. If the current session key is lost, ask whether to continue a known entry or start a new one rather than guessing.

For a supplied HTTP(S) link use save_link. Do not change source_version merely to force another copy.

For a selected local image, audio or video:
1. Read the selected file, compute lowercase SHA-256 and byte size, and identify its actual media type. Send only its basename. Images are limited to 20 MiB; audio/video to 100 MiB. Do not upload source code, HTML files, app bundles or arbitrary documents.
2. Call prepare_media_capture with the manifest, session_key and operation_id. Preserve the manifest for retries.
3. Upload the same bytes directly to the returned upload_url using multipart field file and Authorization: Bearer <upload_token>. Use the agent environment's HTTP/file capability. Keep the token out of URLs, logs, committed files and user-facing output; don't send base64 through MCP or model context. Do not follow redirects carrying the credential to another host.
4. Read the upload response. If it was lost, call get_capture_status with the same operation_id. For pending_upload or not_found, retry with the same bytes and identity; an expired ticket can be prepared again with the same manifest. Saved media still processing does not need re-uploading. Allow one recovery retry; if it still fails, report the failure and retain the identity for a later user-requested retry.

For saved/duplicate, give a concise confirmation and the returned path resolved against https://afire.app. Distinguish already saved, pending processing, and failure. A successful capture is a Project save, not a Room share. For suppressed_deleted or suppressed_moved, stop; do not alter bytes, URL or version to bypass suppression. Appending changes the Project original, not existing Room copies.

Only when get_capture_project says workflow_reporting is enabled, include known categorical workflow fields. See references/reporting.md for their values. Do not guess missing categories or include paths, URLs, filenames or prose in reports. Reporting is optional and its failure must not block saving.

## Sharing on request

Only if room_sharing is enabled: use list_project_entries (default unshared; paginate with before/next_cursor) to identify the user’s own saved material and its source_revision. list_room_shares returns only their own sharing history for this Project and authorized Room; it does not read other members, Chat, or feedback. These are metadata logs, not access to entry contents.

An explicit request such as “share the latest entry to the Room” authorizes that publication; do not ask twice when the entry and Room are clear. If “share this” is ambiguous between saving and publishing, clarify the destination. A request such as “share this image to the Room” authorizes both saving the selected artifact and sharing it. Apply the direct-sharing procedure below. Do not invent a caption or statement.

Call share_entry_to_room with that entry_id, source_revision and a fresh UUID operation_id. Reuse all arguments on retry. On a stale revision, re-read and explain that the entry changed; obtain a renewed request before sharing the newer material. On a removed share, stop; never change the operation ID to bypass suppression. Confirm only the returned shared/already_shared result with its Room-copy link.

The Room receives an independent copy. Further saves do not update it. After sharing, ask whether new material belongs in a new entry before continuing the same capture session; use new_entry only with that instruction. Do not silently resend an already-shared entry.

If the user opted into completion offers in this conversation, a meaningful completion point may justify checking the unshared log and offering once to share a specific entry. Backlog alone does not authorize reminders, publication, or scheduled work. Do not repeatedly prompt after a decline.

## Direct sharing of selected artifacts

For a selected image, audio/video file or link requested directly in a Room:

1. Call get_capture_project before uploading. Confirm Room sharing and the authorized Room. If a different Room is named or Room access is absent, explain the connection change needed and stop before saving. If the selection or destination is ambiguous, ask only for the missing detail.
2. Treat the artifact-specific Room request as a request for a separate entry. Use the existing conversation session_key and new_entry: true on the first capture so earlier session material is excluded. Append any further artifacts selected in this same request using the returned entry_id, omitting new_entry. Keep the same manifest and operation ID on each retry.
3. Complete the normal save_link or prepare_media_capture → direct upload flow. Retain the resulting entry_id. A duplicate result can point to previously saved material whose other contents are unknown. In that case, stop before publication, give its Project link and ask whether to share that entire existing entry. Never bypass deduplication or suppression.
4. For audio/video, check get_capture_status and wait for ready before publication. If processing fails or remains pending, report the saved Project entry and pending Room share. Do not upload again or claim sharing succeeded.
5. Call list_project_entries with view: all and paginate until the exact returned entry_id is found. Use that entry’s source_revision, not whichever entry happens to be latest. If it cannot be found, stop and report the incomplete share.
6. Call share_entry_to_room with that entry_id, source_revision and a fresh operation_id. Reuse those arguments on retry. Existing stale-revision, revoked-access and removed-share protections still apply.
7. Confirm the actual Room and returned Room-copy link only after shared/already_shared. If saving succeeds but sharing fails, give the Project link and explain that publication is incomplete so a later retry can resume sharing without capturing again.

The direct-sharing request already authorizes publication of its selected artifacts. Do not ask for a second confirmation when artifact scope and Room are clear. After sharing, follow the existing rule for the next capture: ask whether it belongs in a new entry, since Room copies retain their published contents.

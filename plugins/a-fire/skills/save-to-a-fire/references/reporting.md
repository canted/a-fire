# Optional trial reporting

Use only observed facts and only when workflow_reporting is enabled.

- trigger: user_request, completion_offer, scheduled_reminder, monitoring.
- source: folder, website, agent_session, selected_library_item, direct_handoff, other.
- acquisition: existing_artifact, user_capture, agent_capture.

A file handed over in chat is not evidence of folder monitoring. Agent-generated work may come from agent_session; acquisition describes how the shareable capture was obtained, not who authored the artwork. If uncertain, omit optional fields; do not invent a trigger/source pair merely to make a report possible.

Successful captures report automatically from supplied workflow fields. For an actual declined, skipped, no_material, source_unavailable or failed attempt, report_capture_outcome can record that outcome without making an entry. Use the operation UUID as attempt_id when available, otherwise a new UUID retained for retries. Repeated reports of the same attempt/outcome reuse it. Do not report inactivity merely because no capture was requested. No participant narrative belongs in these fields.

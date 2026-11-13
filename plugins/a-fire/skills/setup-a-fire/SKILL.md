---
name: setup-a-fire
description: Set up the A Fire plugin, verify the authorized Project and audience, and guide a first capture. Use when the user asks to connect, set up or troubleshoot A Fire.
---

Use the bundled A Fire MCP connection. Try Now opens a chat; it is not evidence of authentication. Discover the bundled tools and call get_capture_project when available to check the connection. If the client presents an authentication action, use that supported flow and explain that the user will sign in to A Fire, select one Project, optionally choose one Room for sharing, optionally enable workflow reporting, and approve. Do not assume the plugin page has a button called Connect or Authenticate. If tools are unavailable and no authentication action is exposed, state that setup is blocked, ask for the client's displayed connection message, and do not promise that another setup message will trigger sign-in. Do not request a copied key or credentials in chat. Do not install a duplicate MCP connection.

After get_capture_project succeeds, state the actual Project name and audience; Project collaborators may see captures. Report Room sharing as disabled unless room_sharing is true; when enabled, name the actual Room and explain that sharing happens only when asked. Never describe this as visible only to the user unless the returned audience establishes that.

If tools are missing and a local Codex CLI is available, inspect the existing a_fire server and use its supported `codex mcp login a_fire` flow to diagnose or begin authentication; do not add another server. The desktop plugin gear may lead only to the general MCP list, with no connection control. If OAuth registration returns HTTP 404 with `Cannot POST /register`, report a server/discovery deployment blocker and stop setup rather than repeat UI navigation or ask for credentials. Installation alone does not prove authentication or capture works.

Check that save_link, prepare_media_capture and get_capture_status are available. If media tools are missing, explain that this server/connection needs the media-capable deployment or a tool refresh. Do not claim media works or create a fallback upload endpoint.

Keep setup brief. Explain: “I can save the links and media you choose. Captures in this conversation stay in one entry until a four-hour gap; you can ask for a new entry. You decide what to share to a Room; if you enabled Room access, you can ask me to share an entry or attach a file and ask me to save and share it.” Ask whether to save only when asked (default), or also offer at meaningful completion points in this conversation. An offer is not permission to upload. Do not repeatedly ask after a declined offer.

Do not ask about monitoring or reminder schedules unless the user requests them. Installation creates neither. Preferences are conversation instructions, not an agreement saved in A Fire; do not promise persistence across chats. If requested, show a short preference the user can reuse in another chat.

Invite one first artifact: a supplied link or a selected image/audio/video file. When authorized, follow ../save-to-a-fire/SKILL.md to capture it. Verify the returned entry and give its A Fire link. Do not manufacture a test entry or commentary. If the user has no artifact now, setup can finish without one.

When Room sharing is enabled, verify list_project_entries and share_entry_to_room are available. If they are absent, explain the connection/tool refresh needed before claiming direct sharing is available. Direct artifact sharing follows ../save-to-a-fire/SKILL.md.

# A Fire

Save links, images, audio and video from your agent to an A Fire Project. Share selected work to a Room when you ask.

## Install and connect

1. Use this repository’s `plugins/a-fire` folder, keeping your checkout somewhere permanent.
2. Tell your Codex agent **“Install the A Fire plugin from this folder”**, including the folder's full path.
3. Open **Plugins → A Fire → Try Now**, then send **“Set up A Fire.”** If your app offers a setup action, you can use that instead.
4. Follow sign-in, choose a Project and optionally a Room, and approve access. Workflow statistics are optional.
5. Setup confirms your Project, who can see its entries, and your Room if sharing is enabled.

If you install through the Codex command line, run:

```sh
codex plugin marketplace add /absolute/path/to/a-fire
codex plugin add a-fire@a-fire
```

## Save your work

Attach an image, audio or video file, or paste a link, and say **“Save this to A Fire.”** The agent returns a link to the saved entry.

Saves in the same conversation stay together in one entry until four hours pass between saves. Say **“Start a new entry”** to separate your next work sooner. Separate conversations have their own entries.

Images can be up to 20 MiB. Audio and video can be up to 100 MiB and may need processing before playback is ready. Your agent needs access to the selected file and support for uploading it. Links are saved as references, with previews when available.

## Share to a Room

Attach an image and say **“Share this image to My Room”**, using the Room you authorized. The agent saves the selected image to a separate Project entry, then shares an independent copy to that Room. You can do the same with a link, audio or video. You can also ask to save and share several selected files together.

To share an existing entry, say **“Share the latest entry to the Room”** or identify the entry you want. You can ask **“What haven’t I shared?”** to see your own unshared Project entries.

Room copies are visible to that Room’s audience. Later Project saves do not update a copy already shared. If a selected file was saved before, the agent may ask which existing entry you mean before sharing it.

Room sharing requires Room access during connection setup. To enable it later or choose a different Project or Room, reconnect and choose the destination.

## Connection help

- After updating the plugin, reopen your app if it still shows the previous version.
- If setup cannot find A Fire’s tools after sign-in, start a fresh chat with A Fire selected and send **“Set up A Fire.”**
- If sign-in does not open, ask the agent to check the existing A Fire connection. Codex CLI users can run `codex mcp login a_fire`.
- If setup reports a registration or server error, share the error wording with the plugin maintainer. Keep keys, tokens and passwords out of chat.
- If you already have a manual A Fire connection, disable the older duplicate when switching to the plugin.

Access lasts 30 days. You can disconnect at any time in A Fire’s **Agent connections** screen. Project entries are visible to the Project owner and accepted collaborators. Saving and Room sharing happen when you ask.

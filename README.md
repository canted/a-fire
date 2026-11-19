<picture>
  <img alt="The A Fire homepage: an orange and yellow flame above the a fire wordmark on a dark background." src="public/readme/home-header.png" width="1200">
</picture>

# A Fire

A place for artists to share work in progress and help each other figure out what comes next.

Keep a Project for the things you're making. Add a recording, a sketch, a reference, or a few notes. When you want another pair of ears or eyes, share work from your Project with a Room of people you trust.

[Visit A Fire](https://afire.app) · [Run locally](DEVELOPING.md) · [Explore the source](#inside-the-app)

## Keep the work and the conversation together

A rough recording often needs a little context: what you tried, what you're unsure about, where you got stuck. Sharing from a Project into a Room puts that context beside the work. Your peers can reply, listen again, and leave a comment at a particular moment in the audio.

Projects hold your private originals. Sharing creates a separate copy for the Room, so later changes to your private work stay private. Keep useful feedback in a Project to return to when you're working on the next version.

Rooms bring shared work onto a Wall, with Chat for the conversation around it. Activities give the group a prompt and a way to take part together.

## Look closer, listen again

![Under the Wires in a dark Entry card, with its real spectral waveform, playback control, title, and date.](public/readme/entry-card-dark-mobile.png)

The waveform above comes from a real recording: the opening 25 seconds of **The Mizzle Door · Under the Wires**. Its shape and color come from the same audio analysis. The color follows the balance and strength of bass, mids, and treble.

In the app, open an audio entry to listen, seek through the waveform, and discuss a particular moment. The waveform experiments live in Storybook alongside the production components.

## Inside the app

A Fire is built with TypeScript. The web app uses Expo Router, React Native Web, and SWR. NestJS and Prisma handle the API and PostgreSQL data; background workers process media, and WebSockets carry live updates.

| Start here | What you'll find |
| --- | --- |
| [`frontend/src/features`](frontend/src/features) | Projects, Rooms, entries, audio, and component stories |
| [`frontend/src/components`](frontend/src/components) | Shared interface controls |
| [`frontend/src/hooks`](frontend/src/hooks) | Reads, mutations, drafts, and playback |
| [`frontend/src/lib/spectralWaveform.ts`](frontend/src/lib/spectralWaveform.ts) | The waveform's spectral analysis and color mapping |
| [`server`](server) | API, authorization, media processing, and workers |
| [`tests`](tests) | Unit, integration, and browser coverage |
| [`plugins/a-fire`](plugins/a-fire) | The A Fire agent plugin |

The current target is desktop and mobile web. Native iOS and Android validation is still ahead.

## Run it locally

See [the development guide](DEVELOPING.md) for dependencies, database setup, first sign-in, and tests. To explore components after installing dependencies:

```sh
pnpm storybook
```

Storybook runs at `http://localhost:6007`. Its bundled audio fixtures are synthetic replacements; the README waveform is measured from the recording credited above. The original recording is not bundled.

## About this repository

Designed and built by William Kingston Davies.

This is a public source snapshot of A Fire. Private planning, deployment records, credentials, and original development media are excluded. The application is in active development.

Application code is [MIT licensed](LICENSE). Fonts, icons, and other bundled assets retain their own licenses; see [third-party notices](THIRD_PARTY_NOTICES.md).

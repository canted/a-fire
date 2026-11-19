import type { TiptapDoc } from "../../frontend/src/lib/tiptap"
/** Example content for the optional demo environment. */
export const DEMO_TEMPLATE_VERSION = "sunday-2026-11-13-v5"
export const demoRoomName = "Sunday listening party"
export const demoRoomArtwork = { file: "Room art/sunday-listening-party.jpg", source: "https://www.artic.edu/artworks/25825/woman-at-the-piano", artist: "Pierre-Auguste Renoir", title: "Woman at the Piano" }
export const demoPeople = [
  { key: "alex", name: "Alex", avatar: "alex-b.png", project: "mailboxing" },
  { key: "maya", name: "Maya Chen", avatar: "maya-a.png", project: "leeward" },
  { key: "theo", name: "Theo", avatar: "theo-b.png", project: "Kirby Cove" },
  { key: "dave", name: "Dave Patel", avatar: "dave-bass-v3.png", project: "all roads return" },
] as const
export type Persona = typeof demoPeople[number]["key"]
type Reply = { by: Persona; text: string; seconds?: number; keep?: boolean }
type Track = { key: string; owner: Persona; file: string; text: string; replies: Reply[] }
export const demoTracks: Track[] = [
  { key: "mailboxing-v1", owner: "alex", file: "mailboxing v1.mp3", text: "I'm experimenting with chopping up some guitars and trying to make something out of the pieces. Is this too disjointed?", replies: [
    { by: "maya", text: "a bit, yeah. maybe add something steadier underneath to ground it?" },
  ] },
  { key: "mailboxing-v2", owner: "alex", file: "mailboxing v2.mp3", text: "I added drums to this version. I'm keeping the guitar parts as they were for now.", replies: [
    { by: "maya", text: "yeah there it is. the guitar feels more like a feeling now, rather than the whole thing being disjointed." },
  ] },
  { key: "mailboxing-v3", owner: "alex", file: "mailboxing v3.mp3", text: "I added a bass part this time. I'm still working with the same guitar pieces.", replies: [
    { by: "dave", text: "the bass really pushes it along. makes me want to turn it up." },
  ] },
  { key: "mailboxing-v4", owner: "alex", file: "mailboxing v4.mp3", text: "I added some percussion to this one. I've been listening to it on repeat and I need to leave it alone for a bit.", replies: [
    { by: "theo", text: "yeah, it's getting nice and heavy. i'd let this run for a while", keep: true },
    { by: "maya", text: "nice" },
    { by: "dave", text: "really driving" },
    { by: "theo", seconds: 3.7, text: "the tone gets a bit wonky here. maybe try a different sample" },
  ] },
  { key: "leeward", owner: "maya", file: "Leeward.wav", text: "", replies: [
    { by: "alex", seconds: 84, text: "this part is like those brief moments of yearning hope in Twin Peaks where things seem like they might turn out okay. I keep going back to it" },
    { by: "theo", text: "this makes me feel like i'm about to fall apart, but i want it to actually fall apart at the end. pile more on, let it get completely overwhelmed. a bit of calamity" },
    { by: "dave", seconds: 108, text: "I found myself staring out the window at garbage trucks in the rain during this part and felt like that could last forever" },
    { by: "theo", seconds: 180, text: "MORE" },
  ] },
  { key: "kirby-cove", owner: "theo", file: "kirby cove.mp3", text: "going for density with this. everything compacted, no gaps. i want it to overwhelm a bit", replies: [
    { by: "alex", text: "the drums are too loud for me. I'd bring them down a little so I can hear the other stuff.", keep: true },
    { by: "theo", text: "actually i wanted them loud. i want everything filled up. maybe i need to make that more clear" },
  ] },
  { key: "all-roads-return-v1", owner: "dave", file: "All Roads Return v1 guitar build up.mp3", text: "trying to make a big build up with these guitars", replies: [
    { by: "alex", text: "could you leave a little more time between adding each part? I want to hear it keep building for longer." },
  ] },
  { key: "all-roads-return-v2", owner: "dave", file: "All Roads Return v2 add bass and drums.mp3", text: "I added some more layers", replies: [
    { by: "maya", text: "I'd try taking one guitar out when the next one comes in. I've been finding that cutting works better than adding recently." },
    { by: "theo", text: "i'd keep them all. i want everything piled. see how much you can cram on" },
  ] },
]
export const demoWall = ["mailboxing-v4", "leeward", "kirby-cove", "all-roads-return-v2"] as const

/** Keep a valid empty Body alongside media so the production editor can reopen it. */
export function demoAudioDocument(audioAssetId: number, title: string): TiptapDoc {
  return { type: "doc", content: [{ type: "paragraph", content: [] }, { type: "audio", attrs: { audioAssetId, title, status: "ready" } }] }
}

/** Individual posting habits; filenames remain upload metadata, never automatic entry titles. */
export function demoTrackPresentation(track: Track, audioAssetId: number) {
  const project = demoPeople.find(person => person.key === track.owner)!.project
  const content = demoAudioDocument(audioAssetId, project)
  return {
    content,
    formatData: { title: track.owner === "dave" ? (track.key.endsWith("v1") ? "starting with the guitars" : "one more layer") : null },
    roomStatement: track.text,
  }
}

/** Stable keys keep operator retries from duplicating the opening conversation. */
export const demoChat: ReadonlyArray<{ key: string; by: Persona; text: string }> = [
  { key: "show-1", by: "alex", text: "I meant to ask, how was the show last night?" },
  { key: "show-2", by: "dave", text: "really good I stayed hoping for a second set and missed the last train home" },
  { key: "show-3", by: "maya", text: "Was that the place with the chairs all facing slightly away from the stage?" },
  { key: "show-4", by: "dave", text: "yes and nobody moved them we all just sat sideways for two hours" },
  { key: "show-5", by: "theo", text: "good room for loud music though" },
];

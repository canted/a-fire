/** Example content for the optional demo environment. */
export const DEMO_TEMPLATE_VERSION = "subway-2026-11-12-v1"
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
  { key: "mailboxing-v1", owner: "alex", file: "mailboxing v1.mp3", text: "experimenting with chopping up some guitars. is this too disjointed?", replies: [
    { by: "maya", text: "a bit, yeah. maybe add something steadier underneath to ground it?" },
  ] },
  { key: "mailboxing-v2", owner: "alex", file: "mailboxing v2.mp3", text: "added drums", replies: [
    { by: "maya", text: "yeah there it is. the guitar feels more like a feeling now, rather than the whole thing being disjointed." },
  ] },
  { key: "mailboxing-v3", owner: "alex", file: "mailboxing v3.mp3", text: "added a bass part", replies: [
    { by: "dave", text: "the bass really pushes it along. makes me want to turn it up." },
  ] },
  { key: "mailboxing-v4", owner: "alex", file: "mailboxing v4.mp3", text: "some percussion on this one", replies: [
    { by: "theo", text: "yeah, it's getting nice and heavy. i'd let this run for a while." },
    { by: "maya", seconds: .5, text: "nice" },
    { by: "dave", seconds: 1, text: "really driving" },
    { by: "theo", seconds: 1.5, text: "a bit stadium rock here" },
  ] },
  { key: "leeward", owner: "maya", file: "Leeward.wav", text: "", replies: [
    { by: "alex", text: "this makes me feel like i'm about to fall apart. i like sitting on that edge." },
    { by: "theo", text: "same, but i want it to actually fall apart at the end. pile more on, let it get completely overwhelmed. a bit of calamity." },
    { by: "dave", text: "i'm happy just sitting with this looking out the window at the garbage trucks" },
    { by: "theo", seconds: 180, text: "MORE" },
  ] },
  { key: "kirby-cove", owner: "theo", file: "kirby cove.mp3", text: "going for density with this. everything compacted, no gaps. i want it to overwhelm a bit.", replies: [
    { by: "alex", text: "the drums are too loud for me. i'd bring them down a little so i can hear the other stuff.", keep: true },
    { by: "theo", text: "actually i wanted them loud. i want everything filled up. maybe i need to make that more clear." },
  ] },
  { key: "all-roads-return-v1", owner: "dave", file: "All Roads Return v1 guitar build up.mp3", text: "trying to make a big build up with these guitars", replies: [
    { by: "alex", text: "could you leave a little more time between adding each part? i want to hear it keep building for longer." },
  ] },
  { key: "all-roads-return-v2", owner: "dave", file: "All Roads Return v2 add bass and drums.mp3", text: "added some more layers", replies: [
    { by: "maya", text: "i'd try taking one guitar out when the next one comes in. i've been finding that cutting works better than adding recently." },
    { by: "theo", text: "i'd keep them all. i want everything piled. see how much you can cram on." },
  ] },
]
export const demoWall = ["mailboxing-v4", "leeward", "kirby-cove", "all-roads-return-v2"] as const

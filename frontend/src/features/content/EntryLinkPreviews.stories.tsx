import realLinks from "./entryLinkPreviewFixtures.json";
import { layout } from "../../styles/layout";
import { tokens } from "../../styles/tokens";
import { useState } from 'react';
import { Text, View } from 'react-native';
import { EntryContent } from './EntryContent';
import { Button } from '../../components/Button';
import type { EntryLinkPreview } from '../../lib/entryLinkPreviews';
export default { title: 'Expo/Content/Entry link previews', component: EntryContent };
const urls = ['https://example.org/synth#demo', 'https://example.org/process', 'https://example.org/unavailable'];
const snapshots: EntryLinkPreview[] = [
  { url: urls[0], hidden: false, preview: { id: 1, url: urls[0], title: 'A synthesizer built for slow-moving textures', description: 'An early instrument experiment, with a playable demo and a recording of the current sound.', site_name: 'Sound workshop', image_url: '/wall-study.jpg', status: 'ready' } },
  { url: urls[1], hidden: false, preview: { id: 2, url: urls[1], title: 'Workshop notes: making room for a new instrument', description: 'Notes from a work session.', status: 'ready' } },
  { url: urls[2], hidden: false, preview: null },
];
function Fixture({ editable = false, pending = false, empty = false }) {
  const [items, setItems] = useState(pending ? [] : snapshots);
  const [last, setLast] = useState<string>();
  return <View style={{ padding: 16, width: '100%', maxWidth: 660, alignSelf: 'center', gap: 12 }}>
    <EntryContent entry={{ format: 'mixed_media', format_data: { entry_link_previews: items }, content: { type: 'doc', content: empty ? [] : [...urls, urls[0]].map(url => ({ type: 'paragraph', content: [{ type: 'text', text: url, marks: [{ type: 'link', attrs: { href: url } }] }] })) } }} onLinkPreviewDismiss={editable ? url => { setItems(items.map(item => item.url === url ? { ...item, hidden: true } : item)); setLast(url); } : undefined} />
    {last && <Button onPress={() => { setItems(items.map(item => item.url === last ? { ...item, hidden: false } : item)); setLast(undefined); }}>Undo dismiss preview</Button>}
  </View>;
}
export const MixedMetadata = () => <Fixture />;
export const Editing = () => <Fixture editable />;
export const AwaitingCapture = () => <Fixture pending />;
export const Empty = () => <Fixture empty />;


const realSnapshots = realLinks.snapshots as EntryLinkPreview[];
function RealEntry({ indices, title }: { indices: number[]; title: string }) {
  const items = indices.map(index => realSnapshots[index]);
  return <View style={{ gap: 12, padding: 16, backgroundColor: tokens.surface, borderRadius: 16 }}>
    <Text accessibilityRole="header" style={layout.appBarTitle}>{title}</Text>
    <EntryContent entry={{ format: 'mixed_media', format_data: { entry_link_previews: items }, content: { type: 'doc', content: items.map(item => ({ type: 'paragraph', content: [{ type: 'text', text: item.url, marks: [{ type: 'link', attrs: { href: item.url } }] }] })) } }} />
  </View>;
}
function RealFrame({ children }: { children: React.ReactNode }) {
  return <View style={{ width: '100%', maxWidth: 720, alignSelf: 'center', padding: 12, gap: 24 }}>
    <Text style={layout.muted}>Real page metadata captured {new Date(realLinks.captured_at).toLocaleDateString()}. Tap a tile to open the full-screen media viewer. Images load from the original sites.</Text>
    {children}
  </View>;
}
export const SingleImageLink = () => <RealFrame><RealEntry indices={[0]} title="NASA — one link" /></RealFrame>;
export const SingleCreativeTool = () => <RealFrame><RealEntry indices={[1]} title="Blender — one link" /></RealFrame>;
export const SingleWithoutImage = () => <RealFrame><RealEntry indices={[5]} title="MDN — no preview image" /></RealFrame>;
export const AllTenRealLinks = () => <RealFrame><RealEntry indices={[0,1,2,3,4,5,6,7,8,9]} title="Ten links in one entry" /></RealFrame>;
export const RealLinkShowcase = () => <RealFrame>
  <RealEntry indices={[0]} title="NASA — one link" />
  <RealEntry indices={[1]} title="Blender — one link" />
  <RealEntry indices={[5]} title="MDN — no preview image" />
  <RealEntry indices={[0,1,2,3,4,5,6,7,8,9]} title="Ten links in one entry" />
</RealFrame>;

/** The same two links at Wall-card and reply-screen widths. */
export const ResponsiveImageOverlays = () => {
  const items = [
    { ...snapshots[0], preview: { ...snapshots[0].preview!, title: 'TE Stem Player' } },
    { ...snapshots[0], url: 'https://github.com/dustMason/sp-66', preview: { ...snapshots[0].preview!, title: 'GitHub - dustMason/sp-66: Teenage Engineering drum machine firmware' } },
  ];
  const entry: React.ComponentProps<typeof EntryContent>['entry'] = { format: 'mixed_media', format_data: { entry_link_previews: items }, content: { type: 'doc', content: items.map(item => ({ type: 'paragraph', content: [{ type: 'text', text: item.url, marks: [{ type: 'link', attrs: { href: item.url } }] }] })) } };
  return <View style={{ padding: 12, gap: 24, backgroundColor: tokens.surface }}>
    <View style={{ width: 172 }}><EntryContent entry={entry} interactive={false} mediaOnly /></View>
    <View style={{ width: '100%', maxWidth: 720 }}><EntryContent entry={entry} interactive={false} mediaOnly /></View>
  </View>;
};

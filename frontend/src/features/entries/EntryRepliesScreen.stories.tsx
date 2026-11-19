import { useState } from 'react';
import { Text } from 'react-native';
import { SWRConfig, unstable_serialize } from 'swr';
import { EntryFlow } from './EntryRepliesScreen';
import { ViewportShell } from '../../components/ViewportShell';
import { normalizeFeedbackRequest } from '../../lib/feedback';
import type { EntryShowResponse, Reply } from "../../lib/api/entries";
import { layout } from '../../styles/layout';

export default { title: 'Expo/Rooms/Entry feedback', component: EntryFlow };
const text = (value: string) => ({ type: 'doc' as const, content: [{ type: 'paragraph', content: [{ type: 'text', text: value }] }] });
const replies: Reply[] = [
  { id: 401, status: 'published', created_at: '2026-10-28T12:15:00Z', user: { id: 2, username: 'Maya' }, content: text('The open sky gives the trees room to breathe.') },
  { id: 402, status: 'published', created_at: '2026-10-28T12:16:00Z', user: { id: 3, username: 'Jon' }, content: { type: 'doc', content: [{ type: 'image', attrs: { src: '/wall-study.jpg', width: 843, height: 1116, alt: 'A visual response to the river study' } }, ...text('This is the part I kept returning to.').content] } },
];
function Fixture({ unavailable = false, missingSource = false, readOnly = false, empty = false, longName = false, audio = false, timestamp = false, statement = false, standalone = false }: { unavailable?: boolean; missingSource?: boolean; readOnly?: boolean; empty?: boolean; longName?: boolean; audio?: boolean; timestamp?: boolean; statement?: boolean; standalone?: boolean }) {
  const [cache] = useState(() => new Map());
  const [closed, setClosed] = useState(false);
  const data: EntryShowResponse = {
    entry: { id: 301, status: unavailable ? 'draft' : 'published', user: { id: 1, username: longName ? 'Alexandra with a deliberately long display name' : 'Alex' }, room_id: 101,
      ...(standalone ? { room: { id: 101, name: 'Music Workshop' } } : {}),
      room_statement: statement ? 'I’m trying to leave more of the paper visible and let the darker marks do less. Does the open sky feel unfinished, or does it give this enough room to breathe?' : undefined,
      format: 'mixed_media', format_data: { title: 'Leaving the sky unfinished' }, content: text('This is the version shared with the Room.'),
      feedback_request: normalizeFeedbackRequest(), viewer_access: { kind: readOnly ? 'visitor' : 'member', can_write: !readOnly, can_reply: !readOnly },
      can_keep_replies: !missingSource && !readOnly, ...(missingSource ? {} : { keep_project_id: 201, source_entry_id: 302 }),
    },
    replies: { data: empty ? [] : timestamp ? [{ ...replies[0], content: { type: "doc", content: [{ type: "paragraph", content: [{ type: "audioTimestamp", attrs: { audioAssetId: "99001", title: "mailboxing v4.mp3", seconds: 3.7, sourcePath: "/app/entries/301" } }, { type: "text", text: " the tone gets a bit wonky here. maybe try a different sample" }] }] } }] : audio ? [{ ...replies[0], content: { type: "doc", content: [{ type: "audio", attrs: { audioAssetId: 99001 } }] } }] : replies, pagination: { page: 1, per_page: 50, next_page: null } },
  };
  const fallback = { [unstable_serialize(['unseen-count'])]: { total: 1, entries: 0, replies: 1, replyIdsByEntry: { "301": [401] } }, [unstable_serialize(['post', '301'])]: data, memberships: { user: { id: readOnly ? 4 : 1, username: readOnly ? 'Visitor' : 'Alex' }, memberships: [] } };
  const screen = closed ? <Text style={layout.text}>Returned to the collection in this preview.</Text>
    : <EntryFlow id="301" embedded={!standalone} onBack={() => setClosed(true)} onClose={() => setClosed(true)} />;
  return <SWRConfig value={{ provider: () => cache, fallback, isPaused: () => true, revalidateOnMount: false, revalidateOnFocus: false, revalidateOnReconnect: false }}>
    {standalone ? screen : <ViewportShell>{screen}</ViewportShell>}
  </SWRConfig>;
}
export const EmbeddedTextAndImage = () => <Fixture />;
export const LongAuthorName = () => <Fixture longName />;
export const NoFeedbackYet = () => <Fixture empty />;
export const MissingPrivateSource = () => <Fixture missingSource />;
export const VisitorReadOnly = () => <Fixture readOnly />;
export const UnpublishedEntryUnavailable = () => <Fixture unavailable />;

export const AudioReply = () => <Fixture audio />;

export const ArtistStatement = () => <Fixture statement />;

export const SharedEntryFeedback = () => <Fixture standalone />;

export const TimestampFeedback = () => <Fixture standalone statement timestamp />;

export const UnseenReplyWithSaveStar = () => <Fixture standalone />;

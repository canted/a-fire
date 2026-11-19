import { audioTimestampLabel, withAudioTimestampTitle, audioTimestampTarget, buildAudioTimestampDoc } from "../../../../frontend/src/lib/audioTimestamp";

describe("audioTimestamp", () => {
  it("builds timestamp replies as an inline audio mention chip", () => {
    expect(
      buildAudioTimestampDoc({
        href: "/app/entries/107?audio=11&t=2.6",
        seconds: 2.6,
        audioAssetId: "11",
        title: "Bridge idea",
      }),
    ).toEqual({
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [
            {
              type: "audioTimestamp",
              attrs: {
                audioAssetId: "11",
                audioNodeId: null,
                sourcePath: "/app/entries/107?audio=11&t=2.6",
                title: "Bridge idea",
                seconds: 2.6,
                nodeId: null,
              },
            },
            { type: "text", text: " " },
          ],
        },
      ],
    });
  });
});

it('parses the shared timestamp URL contract without accepting invalid asset ids', () => {
  expect(audioTimestampTarget(new URLSearchParams('audio=11&t=2.66&audioNode=phrase-2'))).toEqual({ audioAssetId: '11', seconds: 2.7, audioNodeId: 'phrase-2' });
  expect(audioTimestampTarget(new URLSearchParams('audio=javascript:bad&t=4'))).toBeNull();
  expect(audioTimestampTarget(new URLSearchParams('audio=11&t=-4'))?.seconds).toBe(0);
});

it('formats precise timeline positions across minute boundaries', async () => {
  const { formatPreciseAudioTimestamp } = await import('../../../../frontend/src/lib/audioTimestamp');
  expect(formatPreciseAudioTimestamp(7.425)).toBe('00:07.43');
  expect(formatPreciseAudioTimestamp(59.999)).toBe('01:00.00');
  expect(formatPreciseAudioTimestamp(Number.NaN)).toBe('00:00.00');
});

it('uses compact filename context and a clear legacy fallback', () => {
  expect(audioTimestampLabel('mailboxing v4.mp3', 3.7)).toBe('mailboxi… at 0:03');
  expect(audioTimestampLabel('Leeward.wav', 84)).toBe('Leeward at 1:24');
  expect(audioTimestampLabel('Audio', 0)).toBe('at 0:00');
  expect(audioTimestampLabel(undefined, 108)).toBe('at 1:48');
});
it('fills a missing label without replacing an explicit title or reply content', () => {
  const doc = buildAudioTimestampDoc({ href: '/app/note/1', audioAssetId: '9', seconds: 4, nodeId: 'anchor' });
  const labeled = withAudioTimestampTitle(doc, '9', 'Leeward.wav');
  expect(labeled.content?.[0].content?.[0].attrs).toMatchObject({ title: 'Leeward.wav', nodeId: 'anchor' });
  expect(withAudioTimestampTitle(labeled, '9', 'Other.mp3')).toBe(labeled);
  expect(withAudioTimestampTitle(doc, '10', 'Other.mp3')).toBe(doc);
});

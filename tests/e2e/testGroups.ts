/** These specs intercept their API reads/writes and supply their own browser session.
 * Mixed live/mocked files remain integration tests. New files default to integration.
 */
export const uiTestFiles = [
  "chat/attachmentEntries.spec.ts",
  "chat/chatFiles.spec.ts",
  "chat/chatSwipe.spec.ts",
  "layout/appGrid.spec.ts",
  "layout/homeTiles.spec.ts",
  "layout/outlineInk.spec.ts",
  "layout/sharedGutters.spec.ts",
  "navigation/pageNavigation.spec.ts",
  "projects/entryHeader.spec.ts",
  "projects/projectMembers.spec.ts",
  "projects/projectOnboarding.spec.ts",
  "projects/freshEntry.spec.ts",
  "projects/readOnlyEntry.spec.ts",
  "rooms/roomNavigation.spec.ts",
  "rooms/inviteAutocomplete.spec.ts",
  "rooms/sideChatSelection.spec.ts",
  "rooms/wallControlMotion.spec.ts",
] as const;
export const uiTestMatch = uiTestFiles.map(file => `**/${file}`);

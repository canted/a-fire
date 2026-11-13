/** Native welcome presentation remains deferred until its platform flow is verified. */
export function useRoomOnboarding(_userId?: number, _roomId?: string) {
  return { ready: false, dismissed: false, dismiss: () => {} };
}

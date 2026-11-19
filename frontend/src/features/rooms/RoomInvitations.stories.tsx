import { SWRConfig } from "swr";
import { AllRoomsScreen } from "./AllRoomsScreen";
import { StorySearchParamsProvider } from "../../../.storybook/routerFixture";

export default { title: "Expo/Rooms/Invitations", component: AllRoomsScreen };
function Fixture({
  empty = false,
  failure = false,
}: {
  empty?: boolean;
  failure?: boolean;
}) {
  const invitations = empty
    ? []
    : [
        {
          id: "1",
          kind: "member",
          roomId: 6,
          roomName: "Upsailing",
          inviterName: "Maya",
          createdAt: "2026-11-13",
        },
        {
          id: "2",
          kind: "email",
          roomId: 7,
          roomName: "Field recordings and works in progress",
          inviterName: "Austin",
          createdAt: "2026-11-12",
        },
      ];
  return (
    <SWRConfig
      value={{
        provider: () =>
          new Map(
            failure
              ? [["incoming-room-invitations", { error: new Error("Offline") }]]
              : [],
          ),
        isPaused: () => true,
        fallback: {
          rooms: { rooms: [{ id: "4", name: "Music Workshop" }] },
          ...(!failure ? { "incoming-room-invitations": { invitations } } : {}),
        },
      }}
    >
      <StorySearchParamsProvider params={{ invitations: "1" }}>
        <AllRoomsScreen />
      </StorySearchParamsProvider>
    </SWRConfig>
  );
}
export const Pending = () => <Fixture />;
export const Empty = () => <Fixture empty />;
export const ErrorRecovery = () => <Fixture failure />;

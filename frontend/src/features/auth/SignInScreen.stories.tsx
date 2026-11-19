import { SWRConfig } from "swr";
import { StorySearchParamsProvider } from "../../../.storybook/routerFixture";
import { SignInScreen } from "./SignInScreen";

export default { title: "Expo/Auth/EmailVerification", component: SignInScreen };
export function AwaitingCode() {
  return <SWRConfig value={{ provider: () => new Map(), isPaused: () => true }}>
    <StorySearchParamsProvider params={{ email: "artist@example.com" }}><SignInScreen initialVerify /></StorySearchParamsProvider>
  </SWRConfig>;
}

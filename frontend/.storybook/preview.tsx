import { StoryTheme } from "./StoryTheme";
import type { Preview } from "@storybook/react";
import { SafeAreaProvider } from "react-native-safe-area-context";
import "../src/styles/tokens.css";
import "./preview.css";
import "../src/components/ViewportShell.module.css";
import { useKeyboardFocus } from "../src/hooks/useKeyboardFocus.web.ts";
function FixtureProvider({ children }: { children: React.ReactNode }) {
  useKeyboardFocus();
  return (
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 390, height: 844 },
        insets: { top: 0, left: 0, right: 0, bottom: 0 },
      }}
    >
      {children}
    </SafeAreaProvider>
  );
}
const preview: Preview = {
  parameters: { layout: "fullscreen" },
  globalTypes: { theme: { description: "Appearance", toolbar: { icon: "circlehollow", items: ["light", "dark"], dynamicTitle: true } } },
  initialGlobals: { theme: "light" },
  decorators: [
    (Story, context) => {
      document.documentElement.dataset.appTheme = context.globals.theme === "dark" ? "dark" : "light";
      return (
      <StoryTheme.Provider value={context.globals.theme === "dark" ? "dark" : "light"}><FixtureProvider>
        <Story />
      </FixtureProvider></StoryTheme.Provider>
    ); },
  ],
};
export default preview;

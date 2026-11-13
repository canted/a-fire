import { createContext } from "react";
/** Relay Storybook appearance into embedded viewport previews. */
export const StoryTheme = createContext<"light" | "dark">("light");

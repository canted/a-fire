import { useContext } from "react";
import { StoryTheme } from "./StoryTheme";
import preview from "./mobilePreview.module.css";

/** Give the actual story its own mobile viewport, including viewport observation. */
export function MobilePreview({ story, width = 390, group = "expo-interface-bottom-toolbar" }: { story: string; width?: number; group?: string }) {
  const theme = useContext(StoryTheme);
  return <div className={preview.canvas}>
    <iframe className={preview.phone} style={{ width }} title="Mobile bottom toolbar preview"
      src={`iframe.html?id=${group}--${story}&viewMode=story&globals=theme:${theme}`} />
  </div>;
}

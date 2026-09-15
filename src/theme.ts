import type { CSSProperties } from "react";

export type MediaLibraryTheme = {
  primaryColor?: CSSProperties["color"];
  primaryForeground?: CSSProperties["color"];
};

type ThemeStyle = CSSProperties & {
  "--mbox-primary"?: string;
  "--mbox-on-primary"?: string;
};

export function mediaLibraryThemeStyle(theme?: MediaLibraryTheme): ThemeStyle {
  return {
    "--mbox-primary": theme?.primaryColor?.trim() || undefined,
    "--mbox-on-primary": theme?.primaryForeground?.trim() || undefined,
  };
}

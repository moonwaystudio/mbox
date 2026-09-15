"use client";

import type { MouseEventHandler } from "react";
import { MediaIcon } from "./icons.js";
import { mediaLibraryThemeStyle, type MediaLibraryTheme } from "./theme.js";

export type MediaLibraryTriggerProps = {
  onClick: MouseEventHandler<HTMLButtonElement>;
  onMouseDown?: MouseEventHandler<HTMLButtonElement>;
  className?: string;
  label?: string;
  theme?: MediaLibraryTheme;
};

export function MediaLibraryTrigger({ onClick, onMouseDown, className = "", label = "图片管理器", theme }: MediaLibraryTriggerProps) {
  return <button type="button" className={`media-library-trigger ${className}`.trim()} style={mediaLibraryThemeStyle(theme)} onMouseDown={onMouseDown} onClick={onClick} title="打开图片管理器"><MediaIcon name="image" /><span>{label}</span></button>;
}

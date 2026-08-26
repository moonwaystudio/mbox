"use client";

import type { MouseEventHandler } from "react";
import { MediaIcon } from "./icons.js";

export type MediaLibraryTriggerProps = {
  onClick: MouseEventHandler<HTMLButtonElement>;
  onMouseDown?: MouseEventHandler<HTMLButtonElement>;
  className?: string;
  label?: string;
};

export function MediaLibraryTrigger({ onClick, onMouseDown, className = "", label = "图片管理器" }: MediaLibraryTriggerProps) {
  return <button type="button" className={`media-library-trigger ${className}`.trim()} onMouseDown={onMouseDown} onClick={onClick} title="打开图片管理器"><MediaIcon name="image" /><span>{label}</span></button>;
}

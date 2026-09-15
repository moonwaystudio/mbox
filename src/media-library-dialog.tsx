"use client";

import { MediaLibrary, type MediaLibraryProps } from "./media-library.js";
import { mediaLibraryThemeStyle, type MediaLibraryTheme } from "./theme.js";

export type MediaLibraryDialogProps = {
  open: boolean;
  title?: string;
  description?: string;
  onClose: () => void;
  libraryProps?: MediaLibraryProps;
  theme?: MediaLibraryTheme;
};

export function MediaLibraryDialog({ open, title = "图片管理器", description = "选择一张或多张图片", onClose, libraryProps, theme }: MediaLibraryDialogProps) {
  if (!open) return null;
  const resolvedTheme = libraryProps?.theme ?? theme;
  return <div className="media-dialog-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <section className="media-dialog" style={mediaLibraryThemeStyle(resolvedTheme)} role="dialog" aria-modal="true" aria-label={title}>
      <header><div><strong>{title}</strong><span>{description}</span></div><button type="button" onClick={onClose} aria-label="关闭图片管理器">×</button></header>
      <MediaLibrary {...libraryProps} theme={resolvedTheme} />
    </section>
  </div>;
}

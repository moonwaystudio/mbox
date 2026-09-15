import React from "react";
import { readFileSync } from "node:fs";
import { Window, type HTMLElement } from "happy-dom";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { MediaLibrary } from "./media-library.js";
import { MediaLibraryDialog } from "./media-library-dialog.js";
import { MediaLibraryTrigger } from "./media-library-trigger.js";
import { mediaLibraryThemeStyle } from "./theme.js";

function markup(element: React.ReactElement) {
  const host = new Window().document.createElement("div");
  host.innerHTML = renderToStaticMarkup(element);
  return host;
}

describe("mbox themes", () => {
  it("leaves omitted and blank colors to the default stylesheet", () => {
    expect(mediaLibraryThemeStyle()).toEqual({ "--mbox-primary": undefined, "--mbox-on-primary": undefined });
    expect(mediaLibraryThemeStyle({ primaryColor: "  ", primaryForeground: "" })).toEqual(mediaLibraryThemeStyle());
    const host = markup(<MediaLibrary />);
    expect(host.querySelector<HTMLElement>(".media-library")!.style.getPropertyValue("--mbox-primary")).toBe("");
  });

  it("accepts CSS colors and applies custom variables only to the themed instance", () => {
    const host = markup(<><MediaLibrary theme={{ primaryColor: " #087f5b ", primaryForeground: "#111827" }} /><MediaLibrary /></>);
    const libraries = host.querySelectorAll<HTMLElement>(".media-library");
    expect(libraries[0].style.getPropertyValue("--mbox-primary")).toBe("#087f5b");
    expect(libraries[0].style.getPropertyValue("--mbox-on-primary")).toBe("#111827");
    expect(libraries[1].style.getPropertyValue("--mbox-primary")).toBe("");
    expect(mediaLibraryThemeStyle({ primaryColor: "var(--brand-color)" })["--mbox-primary"]).toBe("var(--brand-color)");
  });

  it("themes the trigger and passes the dialog theme to its library", () => {
    const theme = { primaryColor: "#2563eb" };
    const host = markup(<><MediaLibraryTrigger theme={theme} onClick={vi.fn()} /><MediaLibraryDialog open theme={theme} onClose={vi.fn()} /></>);
    for (const element of host.querySelectorAll<HTMLElement>(".media-library-trigger, .media-dialog, .media-library")) {
      expect(element.style.getPropertyValue("--mbox-primary")).toBe("#2563eb");
    }
    expect(host.querySelectorAll(".media-library-trigger, .media-dialog, .media-library")).toHaveLength(3);
  });

  it("gives an explicit library theme precedence over the dialog theme", () => {
    const host = markup(<MediaLibraryDialog open theme={{ primaryColor: "#2563eb" }} libraryProps={{ theme: { primaryColor: "#087f5b" } }} onClose={vi.fn()} />);
    for (const element of host.querySelectorAll<HTMLElement>(".media-dialog, .media-library")) {
      expect(element.style.getPropertyValue("--mbox-primary")).toBe("#087f5b");
    }
  });

  it("derives accent states from the primary color while retaining semantic colors", () => {
    const css = readFileSync(new URL("../styles.css", import.meta.url), "utf8");
    expect(css).toContain("--mbox-primary: #5b4cf0");
    expect(css).toContain("color-mix(in srgb, var(--mbox-primary)");
    expect(css).toMatch(/\.media-asset-card\.selected\s*\{[^}]*border-color:\s*var\(--mbox-primary\)/s);
    expect(css).toMatch(/\.media-library-sidebar button\.active\s*\{[^}]*background:\s*var\(--mbox-primary-soft-hover\)/s);
    expect(css).toMatch(/\.media-favorite-action\[aria-pressed="true"\]\s*\{[^}]*color:\s*#c13b57/s);
    expect(css).toMatch(/\.media-danger-action\s*\{[^}]*color:\s*#b42335/s);
  });
});

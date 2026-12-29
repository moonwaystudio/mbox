// @vitest-environment happy-dom

import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { MediaAsset, MediaLibraryApi } from "./api.js";
import { MediaLibrary } from "./media-library.js";

let host: HTMLDivElement;
let root: Root;
let api: MediaLibraryApi;
let imageUrl: string;
const asset: MediaAsset = {
  id: "example", name: "example.webp", mimeType: "image/webp", byteSize: 1024,
  folderId: null, deletedAt: null, createdAt: "2026-09-15T00:00:00Z", updatedAt: "2026-09-15T00:00:00Z",
};

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  imageUrl = "/assets/example.webp";
  api = {
    list: vi.fn(async () => ({ assets: [asset], folders: [] })),
    upload: vi.fn(async () => []),
    createFolder: vi.fn(async () => ({ id: "folder" })),
    renameFolder: vi.fn(async (id, name) => ({ id, name })),
    updateAsset: vi.fn(async () => {}),
    deleteAsset: vi.fn(async () => {}),
    assetUrl: () => imageUrl,
  };
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

async function render() {
  await act(async () => root.render(<MediaLibrary api={api} />));
  await act(async () => { await vi.advanceTimersByTimeAsync(200); });
}

const card = () => host.querySelector<HTMLButtonElement>(".media-asset-card")!;
const image = () => card().querySelector("img");
const state = (img: HTMLImageElement | null) => img?.closest(".media-image-preview")?.getAttribute("data-state");

describe("mbox image previews", () => {
  it("requests native lazy loading for cards and detail and reveals each only after its load event", async () => {
    await render();
    const thumbnail = image()!;
    expect(thumbnail.getAttribute("loading")).toBe("lazy");
    expect(thumbnail.getAttribute("decoding")).toBe("async");
    expect(state(thumbnail)).toBe("loading");
    await act(async () => thumbnail.dispatchEvent(new Event("load")));
    expect(state(thumbnail)).toBe("ready");

    await act(async () => card().click());
    const preview = host.querySelector<HTMLImageElement>(".media-asset-detail img")!;
    expect(preview.getAttribute("loading")).toBe("lazy");
    expect(preview.alt).toBe("example.webp");
    expect(state(preview)).toBe("loading");
    await act(async () => preview.dispatchEvent(new Event("load")));
    expect(state(preview)).toBe("ready");
  });

  it("shows a failure placeholder and leaves cards selectable", async () => {
    await render();
    await act(async () => image()!.dispatchEvent(new Event("error")));
    expect(card().querySelector(".media-image-preview")?.getAttribute("data-state")).toBe("error");
    expect(card().textContent).toContain("图片加载失败");
    expect(image()).toBeNull();
    await act(async () => card().click());
    expect(card().getAttribute("aria-pressed")).toBe("true");
  });

  it("restarts loading when the image URL changes without losing the current choice", async () => {
    await render();
    const previous = image()!;
    await act(async () => previous.dispatchEvent(new Event("load")));
    await act(async () => card().click());
    imageUrl = "/assets/updated.webp";
    await render();
    expect(card().getAttribute("aria-pressed")).toBe("true");
    expect(image()).not.toBe(previous);
    expect(image()?.getAttribute("src")).toBe("/assets/updated.webp");
    expect(state(image())).toBe("loading");
  });

  it("reveals a cached image already complete when React attaches the element", async () => {
    vi.spyOn(HTMLImageElement.prototype, "complete", "get").mockReturnValue(true);
    vi.spyOn(HTMLImageElement.prototype, "naturalWidth", "get").mockReturnValue(128);
    await render();
    expect(state(image())).toBe("ready");
  });
});

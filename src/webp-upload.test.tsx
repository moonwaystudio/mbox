// @vitest-environment happy-dom

import React, { act } from "react";
import { readFileSync } from "node:fs";
import { URL as NodeURL } from "node:url";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createRestMediaLibraryApi, type MediaLibraryApi } from "./api.js";
import { MediaLibrary } from "./media-library.js";

const png = () => new File(["source png bytes"], "photo.v2.PNG", { type: "image/png" });
const jpeg = () => new File(["source jpeg bytes"], "photo.jpg", { type: "image/jpeg" });
const webp = () => new File(["existing webp bytes"], "keep.webp", { type: "image/webp" });
let host: HTMLDivElement;
let root: Root;
let api: MediaLibraryApi;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  localStorage.clear();
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  api = {
    list: vi.fn(async () => ({ assets: [], folders: [{ id: "folder", name: "测试文件夹", _count: { assets: 0 } }] })),
    upload: vi.fn(async () => []),
    createFolder: vi.fn(async () => ({ id: "new" })),
    renameFolder: vi.fn(async (id, name) => ({ id, name })),
    updateAsset: vi.fn(async () => undefined),
    deleteAsset: vi.fn(async () => undefined),
    assetUrl: () => "",
  };
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  localStorage.clear();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const toggle = () => host.querySelector<HTMLInputElement>('[role="switch"][aria-label="上传时转为 WebP"]');

async function render(canManage = true) {
  await act(async () => root.render(<MediaLibrary api={api} canManage={canManage} mode="picker" />));
}

async function choose(...files: File[]) {
  const picker = host.querySelector<HTMLInputElement>('input[type="file"]')!;
  Object.defineProperty(picker, "files", { configurable: true, value: files });
  await act(async () => picker.dispatchEvent(new Event("change", { bubbles: true })));
}

async function drop(...files: File[]) {
  const event = new Event("drop", { bubbles: true, cancelable: true });
  Object.defineProperty(event, "dataTransfer", { value: { files } });
  await act(async () => host.querySelector("main")!.dispatchEvent(event));
}

function browserEncoder(output: Blob | null = new Blob(["RIFF_TEST_WEBP"], { type: "image/webp" })) {
  const decode = vi.fn(async () => {});
  const release = vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
  vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:test-upload");
  vi.stubGlobal("Image", class {
    naturalWidth = 64;
    naturalHeight = 32;
    decode = decode;
  });
  const drawImage = vi.fn();
  const encode = vi.fn((callback: BlobCallback) => callback(output));
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({ drawImage } as unknown as CanvasRenderingContext2D);
  vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation(encode);
  return { decode, release, drawImage, encode };
}

describe("WebP upload switch", () => {
  it("defaults to off and uploads the original file unchanged", async () => {
    await render();
    await choose(png());
    expect(api.upload).toHaveBeenCalledWith([expect.objectContaining({ name: "photo.v2.PNG", type: "image/png" })], undefined);
    expect(toggle()?.checked).toBe(false);
  });

  it("encodes selected PNG and JPEG in order and leaves existing WebP untouched", async () => {
    const { decode, release, drawImage, encode } = browserEncoder();
    await render();
    expect(toggle()).not.toBeNull();
    await act(async () => toggle()!.click());
    const existing = webp();
    await choose(png(), existing, jpeg());
    const [files] = vi.mocked(api.upload).mock.calls[0];
    expect(files.map((file) => [file.name, file.type])).toEqual([["photo.v2.webp", "image/webp"], ["keep.webp", "image/webp"], ["photo.webp", "image/webp"]]);
    expect(await files[0].text()).toBe("RIFF_TEST_WEBP");
    expect(files[1]).toBe(existing);
    expect(decode).toHaveBeenCalledTimes(2);
    expect(release).toHaveBeenCalledTimes(2);
    expect(drawImage).toHaveBeenCalledWith(expect.anything(), 0, 0);
    expect(encode).toHaveBeenCalledWith(expect.any(Function), "image/webp", 0.9);
  });

  it("remembers the setting when reopening and uses it for drop uploads", async () => {
    browserEncoder();
    await render();
    expect(toggle()).not.toBeNull();
    await act(async () => toggle()!.click());
    await act(async () => root.render(null));
    await render();
    expect(toggle()?.checked).toBe(true);
    await drop(jpeg());
    expect(api.upload).toHaveBeenCalledWith([expect.objectContaining({ name: "photo.webp", type: "image/webp" })], undefined);
    await act(async () => toggle()!.click());
    await drop(jpeg());
    expect(api.upload).toHaveBeenLastCalledWith([expect.objectContaining({ name: "photo.jpg", type: "image/jpeg" })], undefined);
  });

  it("synchronizes multiple currently open libraries", async () => {
    browserEncoder();
    await act(async () => root.render(<>
      <MediaLibrary api={api} />
      <MediaLibrary api={api} mode="picker" />
    </>));
    const switches = host.querySelectorAll<HTMLInputElement>('[role="switch"]');
    expect(switches).toHaveLength(2);
    await act(async () => switches[0].click());
    expect(switches[1].checked).toBe(true);
    await act(async () => switches[1].click());
    expect(switches[0].checked).toBe(false);
  });

  it("reacts to the preference changing in another tab", async () => {
    await render();
    const key = "mbox:upload-as-webp";
    await act(async () => {
      localStorage.setItem(key, "true");
      window.dispatchEvent(new StorageEvent("storage", { key, newValue: "true", storageArea: localStorage }));
    });
    expect(toggle()?.checked).toBe(true);
  });

  it("still applies the shared switch if browser storage refuses writes", async () => {
    browserEncoder();
    await render();
    const setItem = vi.spyOn(window.localStorage, "setItem").mockImplementation(() => { throw new Error("storage is full"); });
    await act(async () => toggle()!.click());
    expect(setItem).toHaveBeenCalled();
    expect(localStorage.getItem("mbox:upload-as-webp")).toBeNull();
    expect(toggle()?.checked).toBe(true);
    await choose(jpeg());
    expect(api.upload).toHaveBeenCalledWith([expect.objectContaining({ name: "photo.webp" })], undefined);
    setItem.mockRestore();
    await act(async () => toggle()!.click());
  });

  it("applies the same setting to direct REST uploads used by the editor", async () => {
    browserEncoder();
    const request = vi.fn<typeof fetch>(async () => new Response(JSON.stringify({ assets: [] })));
    const direct = createRestMediaLibraryApi({ fetch: request });
    await render();
    await act(async () => toggle()!.click());
    await direct.upload([png()], "folder");
    const body = request.mock.calls[0][1]?.body as FormData;
    expect(body.get("folderId")).toBe("folder");
    expect(body.get("files")).toMatchObject({ name: "photo.v2.webp", type: "image/webp" });
    await act(async () => toggle()!.click());
    await direct.upload([png()]);
    const original = request.mock.calls[1][1]?.body as FormData;
    expect(original.get("files")).toMatchObject({ name: "photo.v2.PNG", type: "image/png" });
  });

  it("does not decode a file twice when uploading from the library via the REST adapter", async () => {
    const { decode } = browserEncoder();
    const request = vi.fn<typeof fetch>(async () => new Response(JSON.stringify({ assets: [], folders: [] })));
    const rest = createRestMediaLibraryApi({ fetch: request });
    await act(async () => root.render(<MediaLibrary api={rest} />));
    await act(async () => toggle()!.click());
    await choose(jpeg());
    const post = request.mock.calls.find(([, options]) => options?.method === "POST");
    expect((post?.[1]?.body as FormData).get("files")).toMatchObject({ name: "photo.webp", type: "image/webp" });
    expect(decode).toHaveBeenCalledTimes(1);
  });

  it("reports unsupported WebP encoding instead of uploading a mislabeled or partial batch", async () => {
    browserEncoder(new Blob(["browser fell back to PNG"], { type: "image/png" }));
    await render();
    expect(toggle()).not.toBeNull();
    await act(async () => toggle()!.click());
    await choose(webp(), jpeg());
    expect(api.upload).not.toHaveBeenCalled();
    expect(host.querySelector('[role="alert"]')?.textContent).toMatch(/photo\.jpg.*WebP/);
    expect(toggle()?.disabled).toBe(false);
  });

  it("does not offer conversion in read-only mode or the recycle bin", async () => {
    await render(false);
    expect(toggle()).toBeNull();
    await render();
    expect(toggle()).not.toBeNull();
    const trash = [...host.querySelectorAll("button")].find((button) => button.textContent === "回收站")!;
    await act(async () => trash.click());
    expect(toggle()).toBeNull();
  });

  it("keeps the upload label and icon white under competing host label styles", async () => {
    const css = document.createElement("style");
    css.textContent = readFileSync(new NodeURL("../styles.css", import.meta.url), "utf8")
      + "\n.host-form label.button { color: #334155; }";
    document.head.append(css);
    host.className = "host-form";
    try {
      await render();
      const label = host.querySelector<HTMLInputElement>('input[type="file"]')!.closest("label")!;
      const white = /^(#fff(?:fff)?|rgb\(255, 255, 255\))$/i;
      expect(getComputedStyle(label).color).toMatch(white);
      expect(getComputedStyle(label.querySelector("svg")!).color).toMatch(white);
    } finally { css.remove(); }
  });
});

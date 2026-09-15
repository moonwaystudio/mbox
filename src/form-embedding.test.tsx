// @vitest-environment happy-dom

import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MediaLibrary } from "./media-library.js";
import { MediaLibraryDialog } from "./media-library-dialog.js";
import type { MediaLibraryApi } from "./api.js";

let host: HTMLDivElement;
let root: Root;
let api: MediaLibraryApi;
const submit = vi.fn();
const parentKeyDown = vi.fn();

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("IntersectionObserver", class { observe() {} disconnect() {} });
  submit.mockClear(); parentKeyDown.mockClear();
  host = document.createElement("div"); document.body.appendChild(host); root = createRoot(host);
  api = {
    list: vi.fn(async () => ({ assets: [], folders: [{ id: "f1", name: "First", _count: { assets: 0 } }] })),
    upload: vi.fn(async () => []), createFolder: vi.fn(async () => ({ id: "new" })),
    renameFolder: vi.fn(async (id, name) => ({ id, name })), reorderFolders: vi.fn(async () => undefined),
    updateAsset: vi.fn(async () => undefined), deleteAsset: vi.fn(async () => undefined), assetUrl: () => "",
  };
});

afterEach(() => { act(() => root.unmount()); host.remove(); vi.useRealTimers(); vi.unstubAllGlobals(); });

async function render(dialog = true) {
  await act(async () => {
    root.render(<form onSubmit={(event) => { event.preventDefault(); submit(); }} onKeyDown={parentKeyDown}>
      {dialog ? <MediaLibraryDialog open onClose={() => undefined} libraryProps={{ api, mode: "picker" }} /> : <MediaLibrary api={api} />}
      <button type="submit" data-testid="product-save">Save product</button>
    </form>);
  });
  await act(async () => { await vi.advanceTimersByTimeAsync(200); });
}

async function click(selector: string) { await act(async () => { host.querySelector<HTMLButtonElement>(selector)!.click(); }); }
async function enterValue(input: HTMLInputElement, value: string) {
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}
async function key(input: HTMLInputElement, value: string, options: KeyboardEventInit = {}) {
  const event = new KeyboardEvent("keydown", { key: value, bubbles: true, cancelable: true, ...options });
  await act(async () => { input.dispatchEvent(event); });
  return event;
}
async function renameInput() {
  await click('button[aria-label="重命名文件夹 First"]');
  return host.querySelector<HTMLInputElement>('.media-folder-rename input')!;
}

describe("mbox inside a host form", () => {
  it.each([true, false])("renames without nested forms or submitting the host (dialog=%s)", async (dialog) => {
    await render(dialog);
    const input = await renameInput();
    expect(host.querySelectorAll("form")).toHaveLength(1);
    expect(host.querySelector("form form")).toBeNull();
    expect(host.querySelector('[aria-label="保存文件夹名称"]')?.getAttribute("type")).toBe("button");
    await enterValue(input, "Renamed");
    expect((await key(input, "Enter")).defaultPrevented).toBe(true);
    expect(api.renameFolder).toHaveBeenCalledExactlyOnceWith("f1", "Renamed");
    expect(host.querySelector(".media-folder-select b")?.textContent).toBe("Renamed");
    expect(parentKeyDown).not.toHaveBeenCalled();
    expect(submit).not.toHaveBeenCalled();
    await click('[data-testid="product-save"]');
    expect(submit).toHaveBeenCalledOnce();
  });

  it("saves by button and keeps failed renames editable for retry", async () => {
    vi.mocked(api.renameFolder).mockRejectedValueOnce(new Error("保存失败"));
    await render();
    const input = await renameInput();
    await enterValue(input, "Renamed");
    await click('[aria-label="保存文件夹名称"]');
    expect(host.querySelector('[role="alert"]')?.textContent).toBe("保存失败");
    expect(host.querySelector(".media-folder-rename input")).not.toBeNull();
    await click('[aria-label="保存文件夹名称"]');
    expect(host.querySelector(".media-folder-select b")?.textContent).toBe("Renamed");
    expect(submit).not.toHaveBeenCalled();
  });

  it("cancels with Escape and ignores empty names, held Enter and IME confirmation", async () => {
    await render();
    const input = await renameInput();
    await enterValue(input, "");
    await key(input, "Enter");
    await enterValue(input, "中文目录");
    await key(input, "Enter", { isComposing: true });
    await key(input, "Enter", { keyCode: 229 });
    await key(input, "Enter", { repeat: true });
    expect(api.renameFolder).not.toHaveBeenCalled();
    expect((await key(input, "Escape")).defaultPrevented).toBe(true);
    expect(host.querySelector(".media-folder-rename")).toBeNull();
    expect(submit).not.toHaveBeenCalled();
    expect(parentKeyDown).not.toHaveBeenCalled();
  });

  it("creates a folder once and blocks empty, composing and in-flight Enter submissions", async () => {
    let complete!: (value: { id: string }) => void;
    vi.mocked(api.createFolder).mockImplementation(() => new Promise((resolve) => { complete = resolve; }));
    await render();
    await click('.media-toolbar-actions button');
    const input = host.querySelector<HTMLInputElement>('.media-folder-form input')!;
    await key(input, "Enter");
    await enterValue(input, " New folder ");
    await key(input, "Enter", { isComposing: true });
    expect(api.createFolder).not.toHaveBeenCalled();
    expect((await key(input, "Enter")).defaultPrevented).toBe(true);
    await key(input, "Enter");
    expect(api.createFolder).toHaveBeenCalledExactlyOnceWith("New folder");
    await act(async () => { complete({ id: "new" }); });
    expect(host.querySelector('.media-folder-form')).toBeNull();
    expect(submit).not.toHaveBeenCalled();
  });

  it("prevents a search Enter from implicitly submitting the product", async () => {
    await render();
    const input = host.querySelector<HTMLInputElement>('[aria-label="搜索图片"]')!;
    expect((await key(input, "Enter")).defaultPrevented).toBe(true);
    expect(submit).not.toHaveBeenCalled();
    expect(parentKeyDown).not.toHaveBeenCalled();
  });
});

// @vitest-environment happy-dom

import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MediaLibrary } from "./media-library.js";
import type { MediaAsset, MediaLibraryApi } from "./api.js";

const example = (id: string, deletedAt: string | null = null): MediaAsset => ({
  id, name: `${id}.png`, mimeType: "image/png", byteSize: 100, folderId: null,
  deletedAt, createdAt: "2026-09-01", updatedAt: "2026-09-01",
});
const a = example("cat");
const b = example("dog");
const trash = example("old", "2026-10-01");
let host: HTMLDivElement;
let root: Root;
let api: MediaLibraryApi;
const choose = vi.fn();
const submit = vi.fn();

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  choose.mockClear();
  submit.mockClear();
  api = {
    list: vi.fn(async ({ query, view, folderId }) => ({ assets: (view === "trash" ? [trash] : folderId ? [b] : [a, b]).filter(asset => !query || asset.name.includes(query)), folders: [{ id: "folder", name: "文件夹一", _count: { assets: 1 } }] })),
    upload: vi.fn(async () => []), createFolder: vi.fn(async () => ({ id: "new" })),
    renameFolder: vi.fn(async (id, name) => ({ id, name })),
    updateAsset: vi.fn(async () => {}), deleteAsset: vi.fn(async () => {}),
    assetUrl: ({ id }) => `/assets/${id}`,
  };
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

async function render(canManage = true, mode: "picker" | "manage" = "picker") {
  await act(async () => root.render(<form onSubmit={event => { event.preventDefault(); submit(); }}>
    <MediaLibrary mode={mode} canManage={canManage} api={api} onChoose={choose} />
  </form>));
  await settle();
}
const settle = () => act(async () => { await vi.advanceTimersByTimeAsync(200); });
const button = (label: string, area: ParentNode = host) =>
  [...area.querySelectorAll<HTMLButtonElement>("button")].find(el => el.getAttribute("aria-label") === label || el.textContent === label)!;
const click = (el: HTMLButtonElement) => act(async () => el.click());
const card = (asset: MediaAsset) => host.querySelector<HTMLElement>(`.media-asset-name[title="${asset.name}"]`)?.closest("button");
const sidebar = () => host.querySelector<HTMLElement>(".media-library-sidebar")!;
const chosenNames = () => [...sidebar().querySelectorAll(".media-chosen-name")].map(el => el.textContent);

describe("mbox selected pictures", () => {
  const emptyDetails = () => host.querySelector(".media-detail-empty");

  it("fills the reserved details column until an image is selected and after deselecting it", async () => {
    await render();
    expect(emptyDetails()?.textContent ?? "").toContain("尚未选择图片");
    expect(emptyDetails()?.textContent).toContain("点击中间列表中的图片");
    expect(emptyDetails()?.querySelector("button, input, select")).toBeNull();
    await click(card(a)!);
    expect(emptyDetails()).toBeNull();
    expect(host.querySelector(".media-asset-detail img")?.getAttribute("alt")).toBe(a.name);
    await click(button("取消选择：cat.png", sidebar()));
    expect(emptyDetails()?.textContent).toContain("尚未选择图片");
  });

  it("does not render an empty detail panel for read-only pickers", async () => {
    await render(false);
    expect(host.querySelector(".media-asset-detail")).toBeNull();
  });

  it.each([true, false])("lists selected thumbnails in the left sidebar and cancels without submitting the form (canManage=%s)", async (canManage) => {
    await render(canManage);
    const originalCard = card(a)!;
    await click(originalCard);
    expect(card(a)).toBe(originalCard);
    expect(originalCard.getAttribute("aria-pressed")).toBe("true");
    expect(chosenNames()).toEqual(["cat.png"]);
    expect(sidebar().querySelector('img[src="/assets/cat"]')).not.toBeNull();
    await click(button("取消选择：cat.png", sidebar()));
    expect(originalCard.getAttribute("aria-pressed")).toBe("false");
    expect(chosenNames()).toEqual([]);
    expect(button("插入所选图片").disabled).toBe(true);
    expect(submit).not.toHaveBeenCalled();
  });

  it("retains choices outside the current folder and confirms in choice order", async () => {
    await render();
    await click(card(a)!);
    await click(button("文件夹一1", sidebar()));
    await settle();
    expect(card(a)).toBeUndefined();
    expect(chosenNames()).toEqual(["cat.png"]);
    expect(emptyDetails()?.textContent ?? "").toContain("已选图片不在当前列表");
    expect(emptyDetails()?.textContent).toContain("左侧");
    await click(card(b)!);
    await click(button("插入所选图片"));
    expect(choose).toHaveBeenCalledWith([a, b]);
    await click(button("清空已选", sidebar()));
    expect(chosenNames()).toEqual([]);
    expect(card(b)?.getAttribute("aria-pressed")).toBe("false");
  });

  it("allows deselection after a search hides the chosen card and keeps picker choices after sorting", async () => {
    await render(false);
    await click(card(b)!);
    const input = host.querySelector<HTMLInputElement>('[aria-label="搜索图片"]')!;
    await act(async () => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, "cat"); input.dispatchEvent(new Event("input", { bubbles: true })); });
    await settle();
    expect(card(b)).toBeUndefined();
    const sort = host.querySelector<HTMLSelectElement>('[aria-label="图片排序"]')!;
    await act(async () => { sort.value = "oldest"; sort.dispatchEvent(new Event("change", { bubbles: true })); });
    await settle();
    expect(chosenNames()).toEqual(["dog.png"]);
    await click(button("取消选择：dog.png", sidebar()));
    expect(button("插入所选图片").disabled).toBe(true);
  });

  it("keeps recycle bin operations separate from the picker selection", async () => {
    await render();
    await click(card(a)!);
    await click(button("回收站", sidebar()));
    await settle();
    await click(card(trash)!);
    expect(button("插入所选图片").disabled).toBe(true);
    await click(button("恢复所选"));
    expect(api.updateAsset).toHaveBeenCalledExactlyOnceWith("old", { action: "restore" });
    await click(button("全部图片", sidebar()));
    await settle();
    expect(chosenNames()).toEqual(["cat.png"]);
    await click(button("插入所选图片"));
    expect(choose).toHaveBeenCalledExactlyOnceWith([a]);
  });

  it("guides users to the recycle-bin toolbar when selecting several deleted images", async () => {
    const another = example("older", trash.deletedAt);
    vi.mocked(api.list).mockResolvedValue({ assets: [trash, another], folders: [] });
    await render();
    await click(button("回收站", sidebar()));
    await settle();
    await click(card(trash)!);
    await click(card(another)!);
    expect(emptyDetails()?.textContent ?? "").toContain("已选择 2 张回收站图片");
    expect(emptyDetails()?.textContent).toContain("列表上方");
  });

  it("does not include hidden picker choices in destructive actions on the current folder", async () => {
    await render();
    await click(card(a)!);
    await click(button("文件夹一1", sidebar()));
    await settle();
    await click(card(b)!);
    await click(button("删除所选"));
    await click(button("删除所选图片"));
    expect(api.updateAsset).toHaveBeenCalledExactlyOnceWith("dog", { action: "trash" });
    expect(chosenNames()).toEqual(["cat.png"]);
  });

  it("keeps an uploaded file available in the picker even when the search filters it out", async () => {
    const uploaded = example("upload");
    vi.mocked(api.upload).mockResolvedValue([uploaded]);
    await render();
    await click(card(a)!);
    const input = host.querySelector<HTMLInputElement>('input[type="file"]')!;
    Object.defineProperty(input, "files", { value: [new File(["image"], uploaded.name, { type: "image/png" })] });
    await act(async () => input.dispatchEvent(new Event("change", { bubbles: true })));
    expect(card(uploaded)).toBeUndefined();
    expect(chosenNames()).toEqual(["cat.png", "upload.png"]);
    await click(button("插入所选图片"));
    expect(choose).toHaveBeenCalledWith([a, uploaded]);
  });
});

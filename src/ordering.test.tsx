// @vitest-environment happy-dom

import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MediaLibrary } from "./media-library.js";
import type { MediaAsset, MediaLibraryApi } from "./api.js";
import type { MediaLibraryTheme } from "./theme.js";

let host: HTMLDivElement;
let root: Root;
let assets: MediaAsset[];
let api: MediaLibraryApi;
beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("IntersectionObserver", class { observe() {} disconnect() {} });
  host = document.createElement("div"); document.body.appendChild(host); root = createRoot(host);
  assets = ["first", "second"].map((id) => ({ id, name: `${id}.png`, mimeType: "image/png", byteSize: 1024, folderId: null, deletedAt: null, isPinned: false, createdAt: "2026-09-14T00:00:00Z", updatedAt: "2026-09-14T00:00:00Z" }));
  api = {
    list: vi.fn(async ({ view }) => { const visible = assets.filter((asset) => view !== "favorites" || asset.isFavorite); return { assets: [...visible].sort((a, b) => Number(b.isPinned) - Number(a.isPinned)), folders: [{ id: "f1", name: "First folder", _count: { assets: 0 } }], totalItems: visible.length, page: 1, pageSize: 10 }; }),
    upload: vi.fn(async () => []), createFolder: vi.fn(async () => ({ id: "f1" })), renameFolder: vi.fn(async () => ({ id: "f1", name: "Renamed" })),
    reorderFolders: vi.fn(async () => undefined),
    updateAsset: vi.fn(async (id, body) => { const { action, ...data } = body as { action: string; isPinned?: boolean; isFavorite?: boolean }; if (["pin", "favorite"].includes(action)) assets = assets.map((asset) => asset.id === id ? { ...asset, ...data } : asset); }),
    deleteAsset: vi.fn(async () => undefined), assetUrl: (asset) => `/assets/${asset.id}`,
  };
});
afterEach(() => { act(() => root.unmount()); host.remove(); vi.useRealTimers(); vi.unstubAllGlobals(); });
async function render(canManage = true, theme?: MediaLibraryTheme) {
  await act(async () => { root.render(<React.StrictMode><MediaLibrary mode="picker" canManage={canManage} api={api} theme={theme} /></React.StrictMode>); });
  await act(async () => { await vi.advanceTimersByTimeAsync(200); });
}
function pinButton(name: string) { return host.querySelector<HTMLButtonElement>(`[aria-label="${name}"]`)!; }

describe("mbox ordering controls", () => {
  it.each(["最近上传", "收藏图片"])("keeps sorting available and forwards the chosen order in %s", async (menu) => {
    await render();
    await act(async () => {
      const select = host.querySelector<HTMLSelectElement>('[aria-label="图片排序"]')!;
      select.value = "name-asc";
      select.dispatchEvent(new Event("change", { bubbles: true }));
    });
    await act(async () => { [...host.querySelectorAll<HTMLButtonElement>(".media-library-sidebar > button")].find((button) => button.textContent === menu)!.click(); });
    await act(async () => { await vi.advanceTimersByTimeAsync(200); });
    const select = host.querySelector<HTMLSelectElement>('[aria-label="图片排序"]')!;
    expect(select.value).toBe("name-asc");
    const view = menu === "最近上传" ? "recent" : "favorites";
    expect(vi.mocked(api.list).mock.calls.at(-1)?.[0]).toMatchObject({ view, sort: "name-asc", page: 1 });
    await act(async () => { select.value = "oldest"; select.dispatchEvent(new Event("change", { bubbles: true })); });
    await act(async () => { await vi.advanceTimersByTimeAsync(200); });
    expect(vi.mocked(api.list).mock.calls.at(-1)?.[0]).toMatchObject({ view, sort: "oldest", page: 1 });
  });

  it("changes and clears the theme without losing selection or reloading data", async () => {
    await render(true, { primaryColor: "#087f5b" });
    await act(async () => { host.querySelector<HTMLButtonElement>(".media-asset-card")!.click(); });
    const calls = vi.mocked(api.list).mock.calls.length;
    await render(true, { primaryColor: "#2563eb" });
    expect(host.querySelector<HTMLElement>(".media-library")!.style.getPropertyValue("--mbox-primary")).toBe("#2563eb");
    expect(host.querySelectorAll(".media-asset-card.selected")).toHaveLength(1);
    await render();
    expect(host.querySelector<HTMLElement>(".media-library")!.style.getPropertyValue("--mbox-primary")).toBe("");
    expect(host.querySelectorAll(".media-asset-card.selected")).toHaveLength(1);
    expect(api.list).toHaveBeenCalledTimes(calls);
  });

  it("groups card actions separately from selection and retains file metadata", async () => {
    assets[0].folderId = "f1";
    await render();
    for (const item of host.querySelectorAll(".media-asset-item")) {
      expect(item.classList.contains("has-actions")).toBe(true);
      const actions = item.querySelector(":scope > .media-asset-actions")!;
      expect([...actions.querySelectorAll("button")].map((button) => button.className)).toEqual(["media-pin-action", "media-favorite-action"]);
      expect(item.querySelector(".media-asset-card button")).toBeNull();
      expect(item.querySelector(".media-asset-meta small")?.textContent).toBe("1 KB");
    }
    expect(host.querySelector(".media-asset-meta b")?.textContent).toBe("First folder");
  });

  it("refreshes the active favorites view when a mutation finishes after switching menus", async () => {
    let complete!: () => void;
    vi.mocked(api.updateAsset).mockImplementation(async () => { await new Promise<void>((resolve) => { complete = resolve; }); assets[1].isFavorite = true; });
    await render();
    await act(async () => { pinButton("收藏图片：second.png").click(); });
    await act(async () => { [...host.querySelectorAll<HTMLButtonElement>(".media-library-sidebar > button")].find((button) => button.textContent === "收藏图片")!.click(); });
    await act(async () => { await vi.advanceTimersByTimeAsync(200); });
    await act(async () => { complete(); });
    expect(host.querySelector(".media-content-heading strong")?.textContent).toBe("收藏图片");
    expect([...host.querySelectorAll(".media-asset-name")].map((node) => node.textContent)).toEqual(["second.png"]);
  });

  it("shows favorites in their own menu and removes a card when unfavorited", async () => {
    await render();
    await act(async () => { pinButton("收藏图片：second.png").click(); });
    expect(api.updateAsset).toHaveBeenCalledWith("second", { action: "favorite", isFavorite: true });
    await act(async () => { [...host.querySelectorAll<HTMLButtonElement>(".media-library-sidebar > button")].find((button) => button.textContent === "收藏图片")!.click(); });
    await act(async () => { await vi.advanceTimersByTimeAsync(200); });
    expect(host.querySelector(".media-content-heading strong")?.textContent).toBe("收藏图片");
    expect([...host.querySelectorAll(".media-asset-name")].map((node) => node.textContent)).toEqual(["second.png"]);
    await act(async () => { pinButton("取消收藏：second.png").click(); });
    expect(host.querySelectorAll(".media-asset-card")).toHaveLength(0);
    expect(host.querySelector(".media-empty strong")?.textContent).toBe("暂无收藏图片");
  });

  it.each([
    { menu: "收藏图片", canManage: true, expectedCount: 1 },
    { menu: "收藏图片", canManage: false, expectedCount: 1 },
    { menu: "最近上传", canManage: true, expectedCount: 2 },
    { menu: "最近上传", canManage: false, expectedCount: 2 },
  ])("hides pin controls and badges in $menu without changing pin state (canManage=$canManage)", async ({ menu, canManage, expectedCount }) => {
    assets[0].isPinned = true;
    assets[0].isFavorite = true;
    await render(canManage);
    await act(async () => { [...host.querySelectorAll<HTMLButtonElement>(".media-library-sidebar > button")].find((button) => button.textContent === menu)!.click(); });
    await act(async () => { await vi.advanceTimersByTimeAsync(200); });
    expect(host.querySelector(".media-content-heading strong")?.textContent).toBe(menu);
    expect(host.querySelectorAll(".media-asset-card")).toHaveLength(expectedCount);
    expect(host.querySelector(".media-pin-action")).toBeNull();
    expect(host.querySelector(".media-pinned-badge")).toBeNull();
    expect(host.querySelectorAll(".media-favorite-action")).toHaveLength(canManage ? expectedCount : 0);

    await act(async () => { [...host.querySelectorAll<HTMLButtonElement>(".media-library-sidebar > button")].find((button) => button.textContent === "全部图片")!.click(); });
    await act(async () => { await vi.advanceTimersByTimeAsync(200); });
    expect(host.querySelector(".media-pinned-badge")?.textContent).toBe("已置顶");
    if (canManage) expect(pinButton("取消置顶：first.png").getAttribute("aria-pressed")).toBe("true");
    expect(api.updateAsset).not.toHaveBeenCalled();
  });

  it("pins without selecting a card, reloads server order and supports unpinning", async () => {
    await render();
    await act(async () => { pinButton("置顶图片：second.png").click(); });
    expect(api.updateAsset).toHaveBeenCalledWith("second", { action: "pin", isPinned: true });
    expect(host.querySelector(".media-asset-name")?.textContent).toBe("second.png");
    expect(host.querySelector(".media-pinned-badge")?.textContent).toBe("已置顶");
    expect(host.querySelectorAll(".media-asset-card.selected")).toHaveLength(0);
    await act(async () => { pinButton("取消置顶：second.png").click(); });
    expect(api.updateAsset).toHaveBeenLastCalledWith("second", { action: "pin", isPinned: false });
    expect(host.querySelector(".media-pinned-badge")).toBeNull();
  });

  it("shows failure without claiming that a pin was saved", async () => {
    vi.mocked(api.updateAsset).mockRejectedValue(new Error("保存失败"));
    await render();
    await act(async () => { pinButton("置顶图片：second.png").click(); });
    expect(host.querySelector('[role="alert"]')?.textContent).toBe("保存失败");
    expect(pinButton("置顶图片：second.png").disabled).toBe(false);
    expect(host.querySelector(".media-pinned-badge")).toBeNull();
  });

  it("exposes folder drag handles only when supported and editable", async () => {
    await render();
    expect(host.querySelector('[aria-label="调整文件夹顺序：First folder"]')).not.toBeNull();
    delete api.reorderFolders;
    await render();
    expect(host.querySelector(".media-folder-drag")).toBeNull();
  });

  it("keeps readonly browsing free of pin and drag actions", async () => {
    assets[0].isPinned = true;
    await render(false);
    expect(host.querySelector(".media-pin-action")).toBeNull();
    expect(host.querySelector(".media-favorite-action")).toBeNull();
    expect(host.querySelector(".media-asset-actions")).toBeNull();
    expect(host.querySelector(".media-asset-item.has-actions")).toBeNull();
    expect(host.querySelector(".media-folder-drag")).toBeNull();
    expect(host.querySelector(".media-pinned-badge")).not.toBeNull();
  });

  it("does not expose pinning for trashed assets", async () => {
    await render();
    await act(async () => { [...host.querySelectorAll<HTMLButtonElement>(".media-library-sidebar > button")].find((button) => button.textContent === "回收站")!.click(); });
    await act(async () => { await vi.advanceTimersByTimeAsync(200); });
    expect(host.querySelector(".media-pin-action")).toBeNull();
    expect(host.querySelector(".media-favorite-action")).toBeNull();
    expect(host.querySelector(".media-asset-actions")).toBeNull();
    expect(host.querySelector(".media-asset-item.has-actions")).toBeNull();
  });
});

// @vitest-environment happy-dom

import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MediaLibrary } from "./media-library.js";
import type { MediaAsset, MediaFolder, MediaLibraryApi } from "./api.js";

let host: HTMLDivElement;
let root: Root;
let api: MediaLibraryApi;
let folders: MediaFolder[];
let assets: MediaAsset[];
const submit = vi.fn();
const parentKeyDown = vi.fn();

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("IntersectionObserver", class { observe() {} disconnect() {} });
  submit.mockClear();
  parentKeyDown.mockClear();
  host = document.createElement("div"); document.body.appendChild(host); root = createRoot(host);
  folders = [{ id: "f1", name: "First", _count: { assets: 1 } }, { id: "f2", name: "Second", _count: { assets: 1 } }];
  assets = ["f1", "f2"].map((folderId, index) => ({
    id: `a${index + 1}`, folderId, name: `image-${index + 1}.png`, mimeType: "image/png", byteSize: 100,
    createdAt: "2026-09-01T00:00:00Z", updatedAt: "2026-09-01T00:00:00Z", deletedAt: null,
    isFavorite: true, isPinned: true,
  }));
  api = {
    list: vi.fn(async (input) => {
      const list = assets.filter((asset) => (input.view === "trash" ? asset.deletedAt : !asset.deletedAt)
        && (!input.folderId || asset.folderId === input.folderId)
        && (input.folderId || !folders.find((folder) => folder.id === asset.folderId)?.deletedAt)
        && (input.view !== "favorites" || asset.isFavorite));
      return { assets: list, folders: folders.filter((folder) => !folder.deletedAt), trashFolders: input.view === "trash" && !input.folderId ? folders.filter((folder) => folder.deletedAt) : [], currentFolder: folders.find((folder) => folder.id === input.folderId), totalItems: list.length, page: 1 };
    }),
    upload: vi.fn(async () => []), createFolder: vi.fn(async () => ({ id: "new" })),
    renameFolder: vi.fn(async (id, name) => ({ id, name })), reorderFolders: vi.fn(async () => undefined),
    deleteFolder: vi.fn(async (folderId) => removeFolder(folderId)),
    restoreFolder: vi.fn(async (folderId) => {
      folders = folders.map((folder) => folder.id === folderId ? { ...folder, deletedAt: null } : folder);
      assets = assets.map((asset) => asset.folderId === folderId ? { ...asset, deletedAt: null } : asset);
    }),
    permanentlyDeleteFolder: vi.fn(async (folderId) => { folders = folders.filter((folder) => folder.id !== folderId); assets = assets.filter((asset) => asset.folderId !== folderId); }),
    batchAssets: vi.fn(async (ids, action) => {
      assets = action === "delete" ? assets.filter((asset) => !ids.includes(asset.id)) : assets.map((asset) => ids.includes(asset.id) ? { ...asset, deletedAt: action === "trash" ? "2026-09-15T00:00:00Z" : null, isPinned: false, isFavorite: false } : asset);
    }),
    updateAsset: vi.fn(async () => undefined), deleteAsset: vi.fn(async () => undefined), assetUrl: () => "",
  };
});

function removeFolder(id: string) {
  folders = folders.map((folder) => folder.id === id ? { ...folder, deletedAt: "2026-09-14T00:00:00Z" } : folder);
  assets = assets.map((asset) => asset.folderId === id
    ? { ...asset, deletedAt: "2026-09-14T00:00:00Z", isPinned: false, isFavorite: false } : asset);
}

afterEach(() => {
  act(() => root.unmount()); host.remove(); vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks();
});

async function render(canManage = true) {
  await act(async () => root.render(<form onSubmit={(event) => { event.preventDefault(); submit(); }} onKeyDown={parentKeyDown}>
    <MediaLibrary api={api} canManage={canManage} mode="picker" />
  </form>));
  await settle();
}
async function settle() { await act(async () => { await vi.advanceTimersByTimeAsync(200); }); }
async function click(selector: string) { await act(async () => host.querySelector<HTMLButtonElement>(selector)!.click()); }
const deleteButton = () => host.querySelector<HTMLButtonElement>('[aria-label="删除文件夹 First"]');
const confirmSelector = '.media-folder-delete-confirm button:not(.secondary)';
async function confirmDeletion() { await click('[aria-label="删除文件夹 First"]'); await click(confirmSelector); }

describe("folder deletion in mbox", () => {
  it("asks for confirmation, and cancellation leaves the folder and images intact", async () => {
    await render();
    expect(deleteButton()?.type).toBe("button");
    await click('[aria-label="删除文件夹 First"]');
    expect(host.querySelector('[role="alertdialog"]')?.textContent).toMatch(/First.*所有图片.*回收站.*整夹恢复/);
    expect(api.deleteFolder).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(host.querySelector('.media-folder-delete-confirm button.secondary'));
    await click('.media-folder-delete-confirm button.secondary');
    expect(host.querySelector('[role="alertdialog"]')).toBeNull();
    expect(document.activeElement).toBe(deleteButton());
    expect(deleteButton()).not.toBeNull();
    expect(host.querySelectorAll(".media-asset-card")).toHaveLength(2);
    expect(submit).not.toHaveBeenCalled();
  });

  it("removes the active folder and its selected images, then returns to all images", async () => {
    await render();
    await click(".media-folder-select"); await settle();
    await click(".media-asset-card");
    expect(host.querySelector<HTMLButtonElement>(".media-picker-footer button")!.disabled).toBe(false);
    await confirmDeletion(); await settle();
    expect(api.deleteFolder).toHaveBeenCalledExactlyOnceWith("f1");
    expect(deleteButton()).toBeNull();
    expect(host.querySelector(".media-content-heading strong")?.textContent).toBe("全部图片");
    expect(host.querySelectorAll(".media-asset-card")).toHaveLength(1);
    expect(host.querySelector(".media-asset-name")?.textContent).toBe("image-2.png");
    expect(host.querySelector(".media-detail-empty strong")?.textContent).toBe("尚未选择图片");
    expect(host.querySelector<HTMLButtonElement>(".media-picker-footer button")!.disabled).toBe(true);
    expect(host.querySelectorAll("form")).toHaveLength(1);
    expect(submit).not.toHaveBeenCalled();
  });

  it("refreshes favorites and the trash without changing the current view", async () => {
    await render();
    await click('.media-library-sidebar > button:nth-of-type(3)'); await settle();
    await confirmDeletion();
    expect(host.querySelector(".media-content-heading strong")?.textContent).toBe("收藏图片");
    expect(host.querySelectorAll(".media-asset-card")).toHaveLength(1);
    await click('.media-library-sidebar > button:nth-of-type(4)'); await settle();
    expect(host.querySelector('[aria-label="打开回收站文件夹 First"]')).not.toBeNull();
    expect(host.querySelectorAll(".media-asset-card")).toHaveLength(0);
    await click('[aria-label="打开回收站文件夹 First"]'); await settle();
    expect(host.querySelectorAll(".media-asset-card")).toHaveLength(1);
    expect(host.querySelector(".media-asset-name")?.textContent).toBe("image-1.png");
  });

  it("preserves the folder and selection on failure and allows retry", async () => {
    vi.mocked(api.deleteFolder!).mockRejectedValueOnce(new Error("文件夹删除失败"));
    await render(); await click(".media-asset-card");
    await confirmDeletion();
    expect(host.querySelector('[role="alert"]')?.textContent).toBe("文件夹删除失败");
    expect(deleteButton()?.disabled).toBe(false);
    expect(host.querySelectorAll(".media-asset-card")).toHaveLength(2);
    expect(host.querySelector(".media-asset-card.selected")).not.toBeNull();
    await click(confirmSelector);
    expect(deleteButton()).toBeNull();
    expect(host.querySelector('[role="alert"]')).toBeNull();
  });

  it("blocks duplicate deletion and choosing stale images during deletion", async () => {
    let finish!: () => void;
    vi.mocked(api.deleteFolder!).mockImplementation((id) => new Promise((resolve) => {
      finish = () => { removeFolder(id); resolve(); };
    }));
    await render(); await click(".media-asset-card");
    await confirmDeletion();
    expect(deleteButton()?.disabled).toBe(true);
    expect(host.querySelector<HTMLButtonElement>(".media-picker-footer button")!.disabled).toBe(true);
    await click(confirmSelector);
    expect(api.deleteFolder).toHaveBeenCalledOnce();
    await act(async () => finish());
    expect(deleteButton()).toBeNull();
  });

  it("keeps a different folder opened while deletion was pending", async () => {
    let finish!: () => void;
    vi.mocked(api.deleteFolder!).mockImplementation((id) => new Promise((resolve) => {
      finish = () => { removeFolder(id); resolve(); };
    }));
    await render(); await click(".media-folder-select"); await settle();
    await confirmDeletion();
    await click('.media-sortable-folder:nth-child(2) .media-folder-select'); await settle();
    await act(async () => finish()); await settle();
    expect(host.querySelector(".media-content-heading strong")?.textContent).toBe("Second");
    expect(host.querySelector(".media-asset-name")?.textContent).toBe("image-2.png");
  });

  it("hides deletion for read-only users", async () => {
    await render(false);
    expect(deleteButton()).toBeNull();
    expect(api.deleteFolder).not.toHaveBeenCalled();
  });

  it("cancels with Escape without bubbling to the host form", async () => {
    await render();
    await click('[aria-label="删除文件夹 First"]');
    const escape = new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true });
    await act(async () => { document.activeElement!.dispatchEvent(escape); });
    expect(escape.defaultPrevented).toBe(true);
    expect(parentKeyDown).not.toHaveBeenCalled();
    expect(host.querySelector('[role="alertdialog"]')).toBeNull();
    expect(api.deleteFolder).not.toHaveBeenCalled();
  });

  it("remains compatible with adapters that do not support folder deletion", async () => {
    delete api.deleteFolder;
    await render();
    expect(deleteButton()).toBeNull();
    expect(host.querySelector(".media-folder-edit")).not.toBeNull();
  });

  it("deletes multiple selected images only after confirmation without submitting the host form", async () => {
    await render();
    await click('[aria-label="全选已加载图片"]');
    await click('.media-selection-toolbar .media-danger-action');
    expect(host.querySelector('[role="alertdialog"]')?.textContent).toContain("所选 2 张图片");
    expect(api.batchAssets).not.toHaveBeenCalled();
    await click('.media-folder-delete-confirm button.secondary');
    expect(api.batchAssets).not.toHaveBeenCalled();
    await click('.media-selection-toolbar .media-danger-action');
    await click(confirmSelector);
    expect(api.batchAssets).toHaveBeenCalledExactlyOnceWith(["a1", "a2"], "trash");
    expect(host.querySelectorAll(".media-asset-card")).toHaveLength(0);
    expect(submit).not.toHaveBeenCalled();
  });

  it("keeps failed batch selections and disables duplicate submissions while waiting", async () => {
    let reject!: (error: Error) => void;
    vi.mocked(api.batchAssets!).mockImplementationOnce(() => new Promise((_resolve, fail) => { reject = fail; }));
    await render(); await click('[aria-label="全选已加载图片"]');
    await click('.media-selection-toolbar .media-danger-action'); await click(confirmSelector);
    expect(host.querySelector<HTMLButtonElement>(confirmSelector)?.disabled).toBe(true);
    expect(host.querySelector<HTMLButtonElement>('.media-picker-footer button')?.disabled).toBe(true);
    await click(confirmSelector);
    expect(api.batchAssets).toHaveBeenCalledOnce();
    await act(async () => reject(new Error("批量操作失败")));
    expect(host.querySelectorAll('.media-asset-card.selected')).toHaveLength(2);
    expect(host.querySelector('[role="alert"]')?.textContent).toBe("批量操作失败");
    await click(confirmSelector);
    expect(host.querySelectorAll('.media-asset-card')).toHaveLength(0);
  });

  it("offers batch recovery and permanent deletion in trash", async () => {
    assets = assets.map((asset) => ({ ...asset, deletedAt: "2026-09-15T00:00:00Z" }));
    await render(); await click('.media-library-sidebar > button:nth-of-type(4)'); await settle();
    await click('[aria-label="全选已加载图片"]');
    await click('.media-selection-toolbar .button.secondary');
    expect(api.batchAssets).toHaveBeenCalledWith(["a1", "a2"], "restore");
    expect(host.querySelectorAll('.media-asset-card')).toHaveLength(0);
    assets = assets.map((asset) => ({ ...asset, deletedAt: "2026-09-15T00:00:00Z" }));
    await click('.media-library-sidebar > button:nth-of-type(1)'); await settle();
    await click('.media-library-sidebar > button:nth-of-type(4)'); await settle();
    await click('[aria-label="全选已加载图片"]');
    await click('.media-selection-toolbar .media-danger-action');
    expect(host.querySelector('[role="alertdialog"]')?.textContent).toContain("永久删除，无法恢复");
    await click(confirmSelector);
    expect(api.batchAssets).toHaveBeenCalledWith(["a1", "a2"], "delete");
    expect(submit).not.toHaveBeenCalled();
  });

  it("opens a trashed folder and restores it as a folder", async () => {
    removeFolder("f1");
    await render(); await click('.media-library-sidebar > button:nth-of-type(4)'); await settle();
    await click('[aria-label="打开回收站文件夹 First"]'); await settle();
    expect(host.querySelector('.media-content-heading strong')?.textContent).toBe("First");
    expect(host.querySelector('.media-asset-name')?.textContent).toBe("image-1.png");
    expect(host.querySelector<HTMLButtonElement>('.media-picker-footer button')?.disabled).toBe(true);
    await click('.media-trash-folder-tools .button'); await settle();
    expect(api.restoreFolder).toHaveBeenCalledExactlyOnceWith("f1");
    expect(host.querySelector('.media-content-heading strong')?.textContent).toBe("回收站");
    expect(deleteButton()).not.toBeNull();
    expect(host.querySelector('[aria-label="打开回收站文件夹 First"]')).toBeNull();
  });

  it("shows empty trashed folders and requires confirmation to permanently delete them", async () => {
    assets = assets.filter((asset) => asset.folderId !== "f1");
    removeFolder("f1"); folders[0]._count.assets = 0;
    await render(); await click('.media-library-sidebar > button:nth-of-type(4)'); await settle();
    expect(host.querySelector('.media-trash-folder')?.textContent).toContain("0 张图片");
    expect(host.querySelector('.media-empty')).toBeNull();
    await click('[aria-label="永久删除文件夹 First"]');
    expect(api.permanentlyDeleteFolder).not.toHaveBeenCalled();
    await click(confirmSelector);
    expect(api.permanentlyDeleteFolder).toHaveBeenCalledExactlyOnceWith("f1");
    expect(host.querySelector('.media-trash-folder')).toBeNull();
  });
});

import { describe, expect, it, vi } from "vitest";
import { createRestMediaLibraryApi } from "./api";

describe("createRestMediaLibraryApi", () => {
  it("supports batch operations, folder recovery and explicit permanent deletion", async () => {
    const request = vi.fn(async () => new Response(JSON.stringify({ ok: true })));
    const api = createRestMediaLibraryApi({ assetsEndpoint: "/media", fetch: request as typeof fetch });
    await api.batchAssets!(["a1", "a2"], "trash");
    await api.restoreFolder!("f1");
    await api.permanentlyDeleteFolder!("f1");
    expect(request).toHaveBeenNthCalledWith(1, "/media/batch", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ assetIds: ["a1", "a2"], action: "trash" }) });
    expect(request).toHaveBeenNthCalledWith(2, "/media/folders/f1", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "restore" }) });
    expect(request).toHaveBeenNthCalledWith(3, "/media/folders/f1?permanent=true", { method: "DELETE" });
  });

  it("deletes a folder through the configured endpoint with an encoded identifier", async () => {
    const request = vi.fn(async () => new Response(JSON.stringify({ ok: true, trashedAssets: 3 })));
    const api = createRestMediaLibraryApi({ assetsEndpoint: "/media", fetch: request as typeof fetch });
    await api.deleteFolder!("folder/1");
    expect(request).toHaveBeenCalledExactlyOnceWith("/media/folders/folder%2F1", { method: "DELETE" });
  });

  it("reports folder deletion failures", async () => {
    const request = vi.fn(async () => new Response(JSON.stringify({ error: "无图片管理权限" }), { status: 403 }));
    const api = createRestMediaLibraryApi({ fetch: request as typeof fetch });
    await expect(api.deleteFolder!("f1")).rejects.toThrow("无图片管理权限");
    request.mockResolvedValueOnce(new Response("Unavailable", { status: 503 }));
    await expect(api.deleteFolder!("f1")).rejects.toThrow("文件夹删除失败");
  });

  it("persists pin state and complete folder order through the configured endpoint", async () => {
    const request = vi.fn(async () => new Response(JSON.stringify({ ok: true })));
    const api = createRestMediaLibraryApi({ assetsEndpoint: "/media", fetch: request as typeof fetch });
    await api.updateAsset("asset-1", { action: "pin", isPinned: true });
    await api.reorderFolders!(["folder-2", "folder-1"]);
    expect(request).toHaveBeenNthCalledWith(1, "/media/asset-1", {
      method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "pin", isPinned: true }),
    });
    expect(request).toHaveBeenNthCalledWith(2, "/media/folders/reorder", {
      method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ folderIds: ["folder-2", "folder-1"] }),
    });
  });

  it("maps reusable library queries to the configured REST endpoint", async () => {
    const request = vi.fn(async () => new Response(JSON.stringify({ assets: [], folders: [] }), {
      headers: { "Content-Type": "application/json" },
    }));
    const api = createRestMediaLibraryApi({
      assetsEndpoint: "/media",
      assetFileEndpoint: "/files",
      fetch: request as typeof fetch,
    });

    await api.list({ view: "recent", folderId: "folder-1", query: "banner", sort: "name-asc" });

    expect(request).toHaveBeenCalledWith(
      "/media?view=recent&sort=name-asc&folderId=folder-1&query=banner",
      { cache: "no-store", signal: undefined },
    );
    expect(api.assetUrl({
      id: "asset-1",
      name: "banner.png",
      mimeType: "image/png",
      byteSize: 1024,
      folderId: null,
      deletedAt: null,
      createdAt: "2026-08-26T00:00:00.000Z",
      updatedAt: "2026-08-26T00:00:00.000Z",
    })).toBe("/files/asset-1");
  });

  it("surfaces an API error instead of coupling consumers to a response shape", async () => {
    const request = vi.fn(async () => new Response(JSON.stringify({ error: "没有权限" }), {
      status: 403,
      headers: { "Content-Type": "application/json" },
    }));
    const api = createRestMediaLibraryApi({ fetch: request as typeof fetch });

    await expect(api.list({ view: "all", sort: "newest" })).rejects.toThrow("没有权限");
  });
});

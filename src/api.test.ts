import { describe, expect, it, vi } from "vitest";
import { createRestMediaLibraryApi } from "./api";

describe("createRestMediaLibraryApi", () => {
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

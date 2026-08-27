import React from "react";
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { MediaLibraryApi } from "./api";
import { MediaLibrary } from "./media-library";

const api: MediaLibraryApi = {
  list: vi.fn(async () => ({ assets: [], folders: [] })),
  upload: vi.fn(async () => []),
  createFolder: vi.fn(async () => ({ id: "folder-1" })),
  renameFolder: vi.fn(async (_folderId, name) => ({ id: "folder-1", name })),
  updateAsset: vi.fn(async () => undefined),
  deleteAsset: vi.fn(async () => undefined),
  assetUrl: (asset) => `/assets/${asset.id}`,
};

describe("MediaLibrary picker", () => {
  it("keeps the complete management navigation while adding selection controls", () => {
    const html = renderToStaticMarkup(<MediaLibrary mode="picker" api={api} />);

    expect(html).toContain("回收站");
    expect(html).toContain("新建文件夹");
    expect(html).toContain("插入所选图片");
  });

  it("isolates the search input from host form focus styles", () => {
    const styles = readFileSync(new URL("../styles.css", import.meta.url), "utf8");

    expect(styles).toMatch(/\.media-library \.media-search input\s*\{[^}]*padding:\s*0[^}]*box-shadow:\s*none/s);
    expect(styles).toMatch(/\.media-library \.media-search input:focus\s*\{[^}]*box-shadow:\s*none/s);
  });
});

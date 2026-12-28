import { prepareWebpUploads, webpUploadEnabled } from "./webp-upload.js";

export const assetSortValues = ["newest", "oldest", "name-asc", "name-desc", "size-asc", "size-desc"] as const;

export type AssetSort = (typeof assetSortValues)[number];
export type LibraryView = "all" | "recent" | "favorites" | "trash";

export type MediaAsset = {
  id: string;
  name: string;
  mimeType: string;
  byteSize: number;
  folderId: string | null;
  isPinned?: boolean;
  isFavorite?: boolean;
  deletedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type MediaFolder = { id: string; name: string; deletedAt?: string | null; _count: { assets: number } };
export type MediaBatchAction = "trash" | "restore" | "delete";

export type MediaLibraryListInput = {
  view: LibraryView;
  sort: AssetSort;
  folderId?: string;
  query?: string;
  page?: number;
};

export type MediaLibraryListResult = {
  assets: MediaAsset[];
  folders: MediaFolder[];
  trashFolders?: MediaFolder[];
  currentFolder?: MediaFolder | null;
  totalItems?: number;
  page?: number;
  pageSize?: number;
};

export interface MediaLibraryApi {
  list(input: MediaLibraryListInput, signal?: AbortSignal): Promise<MediaLibraryListResult>;
  upload(files: File[], folderId?: string): Promise<MediaAsset[]>;
  createFolder(name: string): Promise<{ id: string }>;
  renameFolder(folderId: string, name: string): Promise<{ id: string; name: string }>;
  deleteFolder?(folderId: string): Promise<void>;
  restoreFolder?(folderId: string): Promise<void>;
  permanentlyDeleteFolder?(folderId: string): Promise<void>;
  batchAssets?(assetIds: string[], action: MediaBatchAction): Promise<void>;
  reorderFolders?(folderIds: string[]): Promise<void>;
  updateAsset(assetId: string, body: unknown): Promise<void>;
  deleteAsset(assetId: string): Promise<void>;
  assetUrl(asset: MediaAsset): string;
}

export type RestMediaLibraryApiOptions = {
  assetsEndpoint?: string;
  assetFileEndpoint?: string;
  fetch?: typeof fetch;
};

async function responseData<T>(response: Response, fallback: string): Promise<T> {
  const data = await response.json().catch(() => ({})) as T & { error?: string };
  if (!response.ok) throw new Error(data.error ?? fallback);
  return data;
}

export function createRestMediaLibraryApi({
  assetsEndpoint = "/api/merchant/assets",
  assetFileEndpoint = "/api/assets",
  fetch: request = globalThis.fetch,
}: RestMediaLibraryApiOptions = {}): MediaLibraryApi {
  const folderEndpoint = `${assetsEndpoint}/folders`;

  return {
    async list(input, signal) {
      const params = new URLSearchParams({ view: input.view, sort: input.sort });
      if (input.folderId) params.set("folderId", input.folderId);
      if (input.query?.trim()) params.set("query", input.query.trim());
      if (input.page && input.page > 1) params.set("page", String(input.page));
      const response = await request(`${assetsEndpoint}?${params}`, { cache: "no-store", signal });
      const data = await responseData<MediaLibraryListResult>(response, "图片加载失败");
      return { ...data, assets: data.assets ?? [], folders: data.folders ?? [], trashFolders: data.trashFolders ?? [] };
    },

    async upload(files, folderId) {
      const prepared = webpUploadEnabled() && files.some((file) => file.type !== "image/webp") ? await prepareWebpUploads(files) : files;
      const form = new FormData();
      prepared.forEach((file) => form.append("files", file));
      if (folderId) form.set("folderId", folderId);
      const response = await request(assetsEndpoint, { method: "POST", body: form });
      const data = await responseData<{ assets?: MediaAsset[] }>(response, "上传失败");
      return data.assets ?? [];
    },

    async createFolder(name) {
      const response = await request(folderEndpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      });
      const data = await responseData<{ folder?: { id: string } }>(response, "文件夹创建失败");
      if (!data.folder) throw new Error("文件夹创建失败");
      return data.folder;
    },

    async renameFolder(folderId, name) {
      const response = await request(`${folderEndpoint}/${folderId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      });
      const data = await responseData<{ folder?: { id: string; name: string } }>(response, "文件夹重命名失败");
      if (!data.folder) throw new Error("文件夹重命名失败");
      return data.folder;
    },

    async deleteFolder(folderId) {
      const response = await request(`${folderEndpoint}/${encodeURIComponent(folderId)}`, { method: "DELETE" });
      await responseData(response, "文件夹删除失败");
    },

    async restoreFolder(folderId) {
      const response = await request(`${folderEndpoint}/${encodeURIComponent(folderId)}`, {
        method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "restore" }),
      });
      await responseData(response, "文件夹恢复失败");
    },

    async permanentlyDeleteFolder(folderId) {
      const response = await request(`${folderEndpoint}/${encodeURIComponent(folderId)}?permanent=true`, { method: "DELETE" });
      await responseData(response, "文件夹永久删除失败");
    },

    async batchAssets(assetIds, action) {
      const response = await request(`${assetsEndpoint}/batch`, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ assetIds, action }),
      });
      await responseData(response, "图片批量操作失败");
    },

    async reorderFolders(folderIds) {
      const response = await request(`${folderEndpoint}/reorder`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ folderIds }),
      });
      await responseData(response, "文件夹排序失败");
    },

    async updateAsset(assetId, body) {
      const response = await request(`${assetsEndpoint}/${assetId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      await responseData(response, "图片更新失败");
    },

    async deleteAsset(assetId) {
      const response = await request(`${assetsEndpoint}/${assetId}`, { method: "DELETE" });
      await responseData(response, "删除失败");
    },

    assetUrl(asset) {
      if (asset.deletedAt) return `${assetsEndpoint}/${encodeURIComponent(asset.id)}/preview`;
      return `${assetFileEndpoint}/${asset.id}`;
    },
  };
}

export const defaultMediaLibraryApi = createRestMediaLibraryApi();

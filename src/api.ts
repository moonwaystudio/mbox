export const assetSortValues = ["newest", "oldest", "name-asc", "name-desc", "size-asc", "size-desc"] as const;

export type AssetSort = (typeof assetSortValues)[number];
export type LibraryView = "all" | "recent" | "trash";

export type MediaAsset = {
  id: string;
  name: string;
  mimeType: string;
  byteSize: number;
  folderId: string | null;
  deletedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type MediaFolder = { id: string; name: string; _count: { assets: number } };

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
  totalItems?: number;
  page?: number;
  pageSize?: number;
};

export interface MediaLibraryApi {
  list(input: MediaLibraryListInput, signal?: AbortSignal): Promise<MediaLibraryListResult>;
  upload(files: File[], folderId?: string): Promise<MediaAsset[]>;
  createFolder(name: string): Promise<{ id: string }>;
  renameFolder(folderId: string, name: string): Promise<{ id: string; name: string }>;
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
      const data = await responseData<{ assets?: MediaAsset[]; folders?: MediaFolder[]; totalItems?: number; page?: number; pageSize?: number }>(response, "图片加载失败");
      return { assets: data.assets ?? [], folders: data.folders ?? [], totalItems: data.totalItems, page: data.page, pageSize: data.pageSize };
    },

    async upload(files, folderId) {
      const form = new FormData();
      files.forEach((file) => form.append("files", file));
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
      return `${assetFileEndpoint}/${asset.id}`;
    },
  };
}

export const defaultMediaLibraryApi = createRestMediaLibraryApi();

"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { defaultMediaLibraryApi, type AssetSort, type LibraryView, type MediaAsset, type MediaFolder, type MediaLibraryApi } from "./api.js";
import { MediaIcon } from "./icons.js";

function formatBytes(value: number) {
  if (value < 1024) return `${value} B`;
  if (value < 1024 * 1024) return `${Math.round(value / 1024)} KB`;
  return `${(value / 1024 / 1024).toFixed(1)} MB`;
}

export type MediaLibraryProps = {
  mode?: "manage" | "picker";
  onChoose?: (assets: MediaAsset[]) => void;
  confirmLabel?: string;
  api?: MediaLibraryApi;
};

function toggleAssetSelection(selectedIds: string[], assetId: string) {
  return selectedIds.includes(assetId) ? selectedIds.filter((id) => id !== assetId) : [...selectedIds, assetId];
}

export function MediaLibrary({ mode = "manage", onChoose, confirmLabel = "插入所选图片", api = defaultMediaLibraryApi }: MediaLibraryProps) {
  const [assets, setAssets] = useState<MediaAsset[]>([]);
  const [folders, setFolders] = useState<MediaFolder[]>([]);
  const [view, setView] = useState<LibraryView>("all");
  const [folderId, setFolderId] = useState("");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<AssetSort>("newest");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const hasLoaded = useRef(false);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");
  const [showFolderForm, setShowFolderForm] = useState(false);
  const [newFolderName, setNewFolderName] = useState("");
  const [editingFolderId, setEditingFolderId] = useState("");
  const [editingFolderName, setEditingFolderName] = useState("");
  const [batchFolderId, setBatchFolderId] = useState("");
  const [renameName, setRenameName] = useState("");

  const loadAssets = useCallback(async (signal?: AbortSignal) => {
    if (!hasLoaded.current) setLoading(true);
    const data = await api.list({ view, sort, folderId: folderId || undefined, query: query.trim() || undefined }, signal);
    setAssets(data.assets);
    setFolders(data.folders);
    setSelectedIds((current) => current.filter((id) => data.assets.some((asset) => asset.id === id)));
    hasLoaded.current = true;
    setLoading(false);
  }, [api, folderId, query, sort, view]);

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => void loadAssets(controller.signal).catch((loadError) => {
      if (loadError instanceof DOMException && loadError.name === "AbortError") return;
      setError(loadError instanceof Error ? loadError.message : "图片加载失败");
      setLoading(false);
    }), 180);
    return () => { controller.abort(); window.clearTimeout(timer); };
  }, [loadAssets]);

  const selectedAssets = useMemo(() => selectedIds.map((id) => assets.find((asset) => asset.id === id)).filter((asset): asset is MediaAsset => Boolean(asset)), [assets, selectedIds]);
  const selectedAsset = selectedAssets.length === 1 ? selectedAssets[0] : null;

  useEffect(() => { setRenameName(selectedAsset?.name ?? ""); }, [selectedAsset]);
  useEffect(() => { if (selectedIds.length < 2) setBatchFolderId(""); }, [selectedIds.length]);

  function chooseView(nextView: LibraryView) {
    setView(nextView);
    setFolderId("");
    setSelectedIds([]);
  }

  function chooseFolder(id: string) {
    setView("all");
    setFolderId(id);
    setSelectedIds([]);
  }

  function toggleAsset(asset: MediaAsset) {
    setSelectedIds((current) => toggleAssetSelection(current, asset.id));
  }

  async function upload(files: FileList | File[]) {
    const images = Array.from(files).filter((file) => file.type.startsWith("image/"));
    if (!images.length) { setError("请选择 JPEG、PNG 或 WebP 图片"); return; }
    setWorking(true); setError("");
    try {
      const uploadedAssets = await api.upload(images, folderId || undefined);
      await loadAssets();
      setSelectedIds(uploadedAssets.map((asset) => asset.id));
    } catch (uploadError) { setError(uploadError instanceof Error ? uploadError.message : "上传失败"); }
    finally { setWorking(false); }
  }

  async function createFolder() {
    setWorking(true); setError("");
    try {
      const folder = await api.createFolder(newFolderName);
      setNewFolderName(""); setShowFolderForm(false); setFolderId(folder.id); setView("all");
      await loadAssets();
    } catch (folderError) { setError(folderError instanceof Error ? folderError.message : "文件夹创建失败"); }
    finally { setWorking(false); }
  }

  async function renameFolder(folder: MediaFolder) {
    const name = editingFolderName.trim();
    if (!name || name === folder.name) { setEditingFolderId(""); return; }
    setWorking(true); setError("");
    try {
      const renamedFolder = await api.renameFolder(folder.id, name);
      setFolders((current) => current.map((item) => item.id === renamedFolder.id ? { ...item, name: renamedFolder.name } : item));
      setEditingFolderId(""); setEditingFolderName("");
    } catch (folderError) { setError(folderError instanceof Error ? folderError.message : "文件夹重命名失败"); }
    finally { setWorking(false); }
  }

  async function updateAsset(assetId: string, body: unknown) {
    setWorking(true); setError("");
    try {
      await api.updateAsset(assetId, body);
      setSelectedIds([]);
      await loadAssets();
    } catch (assetError) { setError(assetError instanceof Error ? assetError.message : "图片更新失败"); }
    finally { setWorking(false); }
  }

  async function moveSelectedAssets() {
    setWorking(true); setError("");
    try {
      await Promise.all(selectedIds.map((assetId) => api.updateAsset(assetId, { action: "move", folderId: batchFolderId || null })));
      setSelectedIds([]); setBatchFolderId("");
      await loadAssets();
    } catch (assetError) {
      setError(assetError instanceof Error ? assetError.message : "部分图片移动失败");
      await loadAssets();
    } finally { setWorking(false); }
  }

  async function permanentlyDelete(assetId: string) {
    if (!window.confirm("确定永久删除这张图片吗？此操作无法撤销。")) return;
    setWorking(true); setError("");
    try {
      await api.deleteAsset(assetId);
      setSelectedIds([]);
      await loadAssets();
    } catch (assetError) { setError(assetError instanceof Error ? assetError.message : "删除失败"); }
    finally { setWorking(false); }
  }

  return <div className={`media-library media-library-${mode}`}>
    <header className="media-library-toolbar">
      <label className="media-search"><span><MediaIcon name="search" /></span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="搜索图片" aria-label="搜索图片" /></label>
      <div className="media-toolbar-actions">
        <button type="button" className="button secondary small" onClick={() => setShowFolderForm((current) => !current)}>＋ 新建文件夹</button>
        {view !== "trash" ? <label className={`button small ${working ? "disabled" : ""}`}>{working ? "处理中…" : <><MediaIcon name="upload" />上传图片</>}<input type="file" accept="image/jpeg,image/png,image/webp" multiple disabled={working} onChange={(event) => { if (event.target.files) void upload(event.target.files); event.target.value = ""; }} /></label> : null}
      </div>
    </header>

    {showFolderForm ? <div className="media-folder-form"><input value={newFolderName} onChange={(event) => setNewFolderName(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); void createFolder(); } }} maxLength={40} autoFocus placeholder="文件夹名称" /><button type="button" className="button small" onClick={() => void createFolder()} disabled={working || !newFolderName.trim()}>创建</button><button type="button" className="button secondary small" onClick={() => setShowFolderForm(false)}>取消</button></div> : null}
    {error ? <div className="form-error media-library-error" role="alert">{error}</div> : null}

    <div className="media-library-body">
      <aside className="media-library-sidebar">
        <button type="button" className={view === "all" && !folderId ? "active" : ""} onClick={() => chooseView("all")}><span><MediaIcon name="image" /></span>全部图片</button>
        <button type="button" className={view === "recent" ? "active" : ""} onClick={() => chooseView("recent")}><span><MediaIcon name="clock" /></span>最近上传</button>
        <button type="button" className={view === "trash" ? "active" : ""} onClick={() => chooseView("trash")}><span><MediaIcon name="trash" /></span>回收站</button>
        <div className="media-sidebar-label">文件夹</div>
        {folders.map((folder) => editingFolderId === folder.id ? <div className="media-folder-rename" key={folder.id}>
          <span><MediaIcon name="folder" /></span>
          <input value={editingFolderName} onChange={(event) => setEditingFolderName(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); void renameFolder(folder); } else if (event.key === "Escape") { event.preventDefault(); setEditingFolderId(""); } }} maxLength={40} autoFocus aria-label={`重命名文件夹 ${folder.name}`} />
          <button type="button" onClick={() => void renameFolder(folder)} disabled={working || !editingFolderName.trim() || editingFolderName.trim() === folder.name} title="保存名称" aria-label="保存文件夹名称"><MediaIcon name="check" /></button>
          <button type="button" onClick={() => setEditingFolderId("")} title="取消" aria-label="取消重命名"><MediaIcon name="x" /></button>
        </div> : <div className="media-folder-row" key={folder.id}>
          <button type="button" className={`media-folder-select ${folderId === folder.id ? "active" : ""}`} onClick={() => chooseFolder(folder.id)}><span><MediaIcon name="folder" /></span><b>{folder.name}</b><small>{folder._count.assets}</small></button>
          <button type="button" className="media-folder-edit" onClick={() => { setEditingFolderId(folder.id); setEditingFolderName(folder.name); setError(""); }} title={`重命名 ${folder.name}`} aria-label={`重命名文件夹 ${folder.name}`}><MediaIcon name="edit" /></button>
        </div>)}
        {!folders.length ? <p>还没有文件夹</p> : null}
      </aside>

      <main className="media-library-content" onDragOver={(event) => { if (view !== "trash" && event.dataTransfer.types.includes("Files")) event.preventDefault(); }} onDrop={(event) => { if (view === "trash" || !event.dataTransfer.files.length) return; event.preventDefault(); void upload(event.dataTransfer.files); }}>
        <div className="media-content-heading"><div><strong>{folderId ? folders.find((folder) => folder.id === folderId)?.name : view === "recent" ? "最近上传" : view === "trash" ? "回收站" : "全部图片"}</strong><span>{assets.length} 个项目</span></div><div className="media-content-tools">{selectedIds.length ? <span>已选择 {selectedIds.length} 张</span> : <small>支持拖拽上传</small>}<select value={sort} onChange={(event) => setSort(event.target.value as AssetSort)} aria-label="图片排序"><option value="newest">最新上传</option><option value="oldest">最早上传</option><option value="name-asc">名称升序</option><option value="name-desc">名称降序</option><option value="size-desc">文件大小降序</option><option value="size-asc">文件大小升序</option></select></div></div>
        {loading ? <div className="media-initial-loading" role="status"><span aria-hidden />正在加载图片…</div> : assets.length ? <div className="media-asset-grid">{assets.map((asset) => {
          const assetFolderName = folders.find((folder) => folder.id === asset.folderId)?.name;
          return <button type="button" className={`media-asset-card ${selectedIds.includes(asset.id) ? "selected" : ""}`} onClick={() => toggleAsset(asset)} key={asset.id} aria-pressed={selectedIds.includes(asset.id)}><span className="media-type-badge">{asset.mimeType.split("/")[1]?.toUpperCase()}</span><img src={api.assetUrl(asset)} alt="" draggable={false} /><span className="media-asset-name" title={asset.name}>{asset.name}</span><span className="media-asset-meta">{assetFolderName ? <span title={assetFolderName}><MediaIcon name="folder" /><b>{assetFolderName}</b></span> : null}<small>{formatBytes(asset.byteSize)}</small></span><i aria-hidden>{selectedIds.includes(asset.id) ? "✓" : ""}</i></button>;
        })}</div> : <div className="media-empty"><span><MediaIcon name="image" /></span><strong>{query ? "没有匹配的图片" : view === "trash" ? "回收站为空" : "上传第一张图片"}</strong><p>{query ? "试试其他关键词" : "支持 JPEG、PNG、WebP，单张不超过 5MB"}</p></div>}
      </main>

      {selectedAsset ? <aside className="media-asset-detail">
        <img src={api.assetUrl(selectedAsset)} alt={selectedAsset.name} draggable={false} />
        <div className="field"><label>图片名称</label><input value={renameName} onChange={(event) => setRenameName(event.target.value)} maxLength={120} /></div>
        <button type="button" className="button secondary small full" disabled={working || !renameName.trim() || renameName === selectedAsset.name} onClick={() => void updateAsset(selectedAsset.id, { action: "rename", name: renameName })}>保存名称</button>
        {view !== "trash" ? <><div className="field"><label>移动到</label><select value={selectedAsset.folderId ?? ""} onChange={(event) => void updateAsset(selectedAsset.id, { action: "move", folderId: event.target.value || null })}><option value="">全部图片</option>{folders.map((folder) => <option value={folder.id} key={folder.id}>{folder.name}</option>)}</select></div><dl><div><dt>格式</dt><dd>{selectedAsset.mimeType}</dd></div><div><dt>大小</dt><dd>{formatBytes(selectedAsset.byteSize)}</dd></div><div><dt>上传时间</dt><dd>{new Date(selectedAsset.createdAt).toLocaleString("zh-CN")}</dd></div></dl><button type="button" className="media-danger-action" disabled={working} onClick={() => void updateAsset(selectedAsset.id, { action: "trash" })}><MediaIcon name="trash" />移入回收站</button></> : <><button type="button" className="button secondary small full" disabled={working} onClick={() => void updateAsset(selectedAsset.id, { action: "restore" })}>恢复图片</button><button type="button" className="media-danger-action" disabled={working} onClick={() => void permanentlyDelete(selectedAsset.id)}><MediaIcon name="trash" />永久删除</button></>}
      </aside> : null}
      {selectedAssets.length > 1 && view !== "trash" ? <aside className="media-asset-detail media-batch-detail">
        <div className="media-batch-summary"><span><MediaIcon name="image" /></span><strong>已选择 {selectedAssets.length} 张图片</strong><p>将所选图片移动到同一个位置</p></div>
        <div className="field"><label>移动到</label><select value={batchFolderId} onChange={(event) => setBatchFolderId(event.target.value)} aria-label="批量移动到"><option value="">全部图片</option>{folders.map((folder) => <option value={folder.id} key={folder.id}>{folder.name}</option>)}</select></div>
        <button type="button" className="button small full" disabled={working} onClick={() => void moveSelectedAssets()}>{working ? "移动中…" : `移动 ${selectedAssets.length} 张图片`}</button>
        <button type="button" className="button secondary small full" disabled={working} onClick={() => { setSelectedIds([]); setBatchFolderId(""); }}>取消选择</button>
      </aside> : null}
    </div>

    {mode === "picker" ? <footer className="media-picker-footer"><span>{view === "trash" ? "回收站图片不能直接使用" : selectedIds.length ? `已选择 ${selectedIds.length} 张图片` : "请选择需要使用的图片"}</span><button type="button" className="button" disabled={view === "trash" || !selectedIds.length} onClick={() => onChoose?.(selectedAssets)}>{confirmLabel}</button></footer> : null}
  </div>;
}

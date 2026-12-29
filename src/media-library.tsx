"use client";

import { useCallback, useEffect, useId, useMemo, useRef, useState, useSyncExternalStore, type KeyboardEvent } from "react";
import { defaultMediaLibraryApi, type AssetSort, type LibraryView, type MediaAsset, type MediaFolder, type MediaLibraryApi, type MediaBatchAction } from "./api.js";
import { MediaIcon } from "./icons.js";
import { MediaImagePreview } from "./media-image-preview.js";
import { ArrowLeft, Folder, Heart, Pin, PinOff, RotateCcw, Trash2 } from "lucide-react";
import { SortableFolders } from "./sortable-folders.js";
import { mediaLibraryThemeStyle, type MediaLibraryTheme } from "./theme.js";
import { prepareWebpUploads, setWebpUploadEnabled, subscribeToWebpUpload, webpUploadEnabled } from "./webp-upload.js";

const webpUploadServerSnapshot = () => false;

function formatBytes(value: number) {
  if (value < 1024) return `${value} B`;
  if (value < 1024 * 1024) return `${Math.round(value / 1024)} KB`;
  return `${(value / 1024 / 1024).toFixed(1)} MB`;
}

export type MediaLibraryProps = {
  mode?: "manage" | "picker";
  canManage?: boolean;
  onChoose?: (assets: MediaAsset[]) => void;
  confirmLabel?: string;
  api?: MediaLibraryApi;
  theme?: MediaLibraryTheme;
};

function isComposing(event: KeyboardEvent) {
  return event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229;
}

function handleFolderNameKey(event: KeyboardEvent<HTMLInputElement>, save: () => void, cancel: () => void) {
  if (isComposing(event)) return;
  if (event.key === "Enter" || event.key === "Escape") {
    event.preventDefault();
    event.stopPropagation();
    if (!event.repeat) (event.key === "Enter" ? save : cancel)();
  }
}

type LoadAssetsOptions = {
  pageToLoad?: number;
  append?: boolean;
  signal?: AbortSignal;
};

type PendingDeletion = { kind: "folder"; folder: MediaFolder; permanent: boolean } | { kind: "assets"; assets: MediaAsset[]; permanent: boolean };

export function MediaLibrary({ mode = "manage", canManage = true, onChoose, confirmLabel = "插入所选图片", api = defaultMediaLibraryApi, theme }: MediaLibraryProps) {
  const [assets, setAssets] = useState<MediaAsset[]>([]);
  const [folders, setFolders] = useState<MediaFolder[]>([]);
  const [trashFolders, setTrashFolders] = useState<MediaFolder[]>([]);
  const [currentFolder, setCurrentFolder] = useState<MediaFolder | null>(null);
  const [view, setView] = useState<LibraryView>("all");
  const [folderId, setFolderId] = useState("");
  const activeFolderIdRef = useRef(folderId);
  useEffect(() => { activeFolderIdRef.current = folderId; }, [folderId]);
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<AssetSort>("newest");
  const [nextPage, setNextPage] = useState(1);
  const [totalItems, setTotalItems] = useState(0);
  // Picker choices must remain available even when their cards are not in the current result set.
  const [pickedAssets, setPickedAssets] = useState<MediaAsset[]>([]);
  const [localSelectionIds, setLocalSelectionIds] = useState<string[]>([]);
  const isPicking = mode === "picker" && view !== "trash";
  const selectedIds = useMemo(() => new Set(isPicking ? pickedAssets.map(({ id }) => id) : localSelectionIds), [isPicking, pickedAssets, localSelectionIds]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const loadMoreRef = useRef<HTMLDivElement>(null);
  const loadingMoreRef = useRef(false);
  const loadRequestRef = useRef(0);
  const [working, setWorking] = useState(false);
  const uploadAsWebp = useSyncExternalStore(subscribeToWebpUpload, webpUploadEnabled, webpUploadServerSnapshot);
  const [error, setError] = useState("");
  const [showFolderForm, setShowFolderForm] = useState(false);
  const [newFolderName, setNewFolderName] = useState("");
  const [editingFolderId, setEditingFolderId] = useState("");
  const [editingFolderName, setEditingFolderName] = useState("");
  const [deletion, setDeletion] = useState<PendingDeletion | null>(null);
  const deleteFolderButtonRef = useRef<HTMLButtonElement | null>(null);
  const deleteFolderDescriptionId = useId();
  const [batchFolderId, setBatchFolderId] = useState("");
  const [renameName, setRenameName] = useState("");

  const loadAssets = useCallback(async ({ pageToLoad = 1, append = false, signal }: LoadAssetsOptions = {}) => {
    const requestId = ++loadRequestRef.current;
    if (append) {
      loadingMoreRef.current = true;
      setLoadingMore(true);
    } else {
      setLoading(true);
    }

    try {
      const data = await api.list({ view, sort, folderId: folderId || undefined, query: query.trim() || undefined, page: pageToLoad }, signal);
      if (signal?.aborted || requestId !== loadRequestRef.current) return;
      setAssets((current) => {
        const loadedIds = new Set<string>();
        const nextAssets = append ? [...current] : [];
        nextAssets.forEach((asset) => loadedIds.add(asset.id));
        data.assets.forEach((asset) => {
          if (!loadedIds.has(asset.id)) {
            loadedIds.add(asset.id);
            nextAssets.push(asset);
          }
        });
        return nextAssets;
      });
      setFolders(data.folders);
      setTrashFolders(data.trashFolders ?? []);
      setCurrentFolder(data.currentFolder ?? null);
      setTotalItems((currentTotal) => data.totalItems ?? (append ? Math.max(currentTotal, data.assets.length) : data.assets.length));
      setNextPage((data.page ?? pageToLoad) + 1);
      if (isPicking) {
        const updated = new Map(data.assets.map((asset) => [asset.id, asset]));
        setPickedAssets((current) => current.map((asset) => updated.get(asset.id) ?? asset));
      } else if (!append) {
        const loaded = new Set(data.assets.map(({ id }) => id));
        setLocalSelectionIds((current) => current.filter((id) => loaded.has(id)));
      }
    } finally {
      if (requestId === loadRequestRef.current && append) {
        loadingMoreRef.current = false;
        setLoadingMore(false);
      } else if (requestId === loadRequestRef.current) {
        setLoading(false);
      }
    }
  }, [api, folderId, isPicking, query, sort, view]);
  const reloadAssetsRef = useRef(loadAssets);
  useEffect(() => { reloadAssetsRef.current = loadAssets; }, [loadAssets]);

  useEffect(() => {
    ++loadRequestRef.current;
    loadingMoreRef.current = false;
    setLoadingMore(false);
    const controller = new AbortController();
    setAssets([]);
    setCurrentFolder(null);
    setLocalSelectionIds([]);
    setTotalItems(0);
    setNextPage(1);
    setLoading(true);
    setError("");
    const timer = window.setTimeout(() => void loadAssets({ pageToLoad: 1, append: false, signal: controller.signal }).catch((loadError) => {
      if (loadError instanceof DOMException && loadError.name === "AbortError") return;
      setError(loadError instanceof Error ? loadError.message : "图片加载失败");
      setLoading(false);
    }), 180);
    return () => { ++loadRequestRef.current; controller.abort(); window.clearTimeout(timer); };
  }, [loadAssets]);

  const loadedItems = assets.length;
  const hasMore = totalItems > loadedItems;

  useEffect(() => {
    if (working || loading || !hasMore || loadingMoreRef.current) return;
    const sentinel = loadMoreRef.current;
    if (!sentinel) return;

    const controller = new AbortController();
    const observer = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting) || loadingMoreRef.current) return;
      observer.disconnect();
      void loadAssets({ pageToLoad: nextPage, append: true, signal: controller.signal }).catch((loadError) => {
        if (loadError instanceof DOMException && loadError.name === "AbortError") return;
        setError(loadError instanceof Error ? loadError.message : "图片加载失败");
      });
    }, { root: null, rootMargin: "240px 0px" });

    observer.observe(sentinel);
    return () => { controller.abort(); observer.disconnect(); };
  }, [hasMore, loadAssets, loading, nextPage, working]);

  // Management operations use visible results only; the picker confirms the independent ordered list.
  const selectedAssets = useMemo(() => assets.filter(({ id }) => selectedIds.has(id)), [assets, selectedIds]);
  const sidebarSelection = isPicking ? pickedAssets : selectedAssets;
  const selectedAsset = selectedAssets.length === 1 ? selectedAssets[0] : null;

  useEffect(() => { setRenameName(selectedAsset?.name ?? ""); }, [selectedAsset]);
  useEffect(() => { if (selectedAssets.length < 2) setBatchFolderId(""); }, [selectedAssets.length]);

  function chooseView(nextView: LibraryView) {
    setView(nextView);
    setFolderId("");
    setNextPage(1);
    setLocalSelectionIds([]);
    if (!working) setDeletion(null);
  }

  function chooseFolder(id: string, nextView: LibraryView = "all") {
    setView(nextView);
    setFolderId(id);
    setNextPage(1);
    setLocalSelectionIds([]);
    if (!working) setDeletion(null);
  }

  function toggleAsset(asset: MediaAsset) {
    if (working || deletion) return;
    if (isPicking) {
      setPickedAssets((current) => current.some(({ id }) => id === asset.id) ? current.filter(({ id }) => id !== asset.id) : [...current, asset]);
    } else {
      setLocalSelectionIds((current) => current.includes(asset.id) ? current.filter((id) => id !== asset.id) : [...current, asset.id]);
    }
  }

  function deselectAssets(items: MediaAsset[]) {
    const ids = new Set(items.map(({ id }) => id));
    if (isPicking) setPickedAssets((current) => current.filter(({ id }) => !ids.has(id)));
    else setLocalSelectionIds((current) => current.filter((id) => !ids.has(id)));
  }

  function selectVisibleAssets(checked: boolean) {
    if (!checked) { deselectAssets(assets); return; }
    if (isPicking) {
      setPickedAssets((current) => {
        const ids = new Set(current.map(({ id }) => id));
        return [...current, ...assets.filter(({ id }) => !ids.has(id))];
      });
    } else setLocalSelectionIds(assets.map(({ id }) => id));
  }

  async function upload(files: FileList | File[]) {
    if (working) return;
    const images = Array.from(files).filter((file) => file.type.startsWith("image/"));
    if (!images.length) { setError("请选择 JPEG、PNG 或 WebP 图片"); return; }
    setWorking(true); setError("");
    try {
      const prepared = webpUploadEnabled() ? await prepareWebpUploads(images) : images;
      const uploadedAssets = await api.upload(prepared, folderId || undefined);
      await reloadAssetsRef.current();
      if (isPicking) {
        setPickedAssets((current) => [...new Map([...current, ...uploadedAssets].map((asset) => [asset.id, asset])).values()]);
      } else setLocalSelectionIds(uploadedAssets.map(({ id }) => id));
    } catch (uploadError) { setError(uploadError instanceof Error ? uploadError.message : "上传失败"); }
    finally { setWorking(false); }
  }

  async function createFolder() {
    const name = newFolderName.trim();
    if (working || !name) return;
    setWorking(true); setError("");
    try {
      const folder = await api.createFolder(name);
      setNewFolderName(""); setShowFolderForm(false); setFolderId(folder.id); setView("all"); setNextPage(1);
    } catch (folderError) { setError(folderError instanceof Error ? folderError.message : "文件夹创建失败"); }
    finally { setWorking(false); }
  }

  async function renameFolder(folder: MediaFolder) {
    const name = editingFolderName.trim();
    if (working || !name) return;
    if (name === folder.name) { setEditingFolderId(""); return; }
    setWorking(true); setError("");
    try {
      const renamedFolder = await api.renameFolder(folder.id, name);
      setFolders((current) => current.map((item) => item.id === renamedFolder.id ? { ...item, name: renamedFolder.name } : item));
      setEditingFolderId(""); setEditingFolderName("");
    } catch (folderError) { setError(folderError instanceof Error ? folderError.message : "文件夹重命名失败"); }
    finally { setWorking(false); }
  }

  async function reorderFolders(nextFolders: MediaFolder[]) {
    if (!canManage || !api.reorderFolders || working) return;
    const previousFolders = folders;
    setFolders(nextFolders);
    setWorking(true); setError("");
    try {
      await api.reorderFolders(nextFolders.map((folder) => folder.id));
    } catch (folderError) {
      setFolders(previousFolders);
      setError(folderError instanceof Error ? folderError.message : "文件夹排序失败");
    } finally { setWorking(false); }
  }

  async function deleteFolder(folder: MediaFolder, permanent = false) {
    const remove = permanent ? api.permanentlyDeleteFolder : api.deleteFolder;
    if (!canManage || !remove || working || loading || loadingMore) return;
    setWorking(true); setError("");
    try {
      await remove(folder.id);
      ++loadRequestRef.current;
      setFolders((current) => current.filter((item) => item.id !== folder.id));
      setAssets((current) => current.filter((asset) => asset.folderId !== folder.id));
      if (!permanent) setPickedAssets((current) => current.filter((asset) => asset.folderId !== folder.id));
      setLocalSelectionIds([]); setBatchFolderId(""); setEditingFolderId("");
      setDeletion(null);
      if (activeFolderIdRef.current === folder.id) {
        chooseView(permanent ? "trash" : "all");
      } else {
        await reloadAssetsRef.current();
      }
    } catch (folderError) { setError(folderError instanceof Error ? folderError.message : "文件夹删除失败"); }
    finally { setWorking(false); }
  }

  function cancelFolderDeletion() {
    if (working) return;
    setDeletion(null);
    deleteFolderButtonRef.current?.focus();
  }

  async function restoreFolder(folder: MediaFolder) {
    if (!canManage || !api.restoreFolder || working) return;
    setWorking(true); setError("");
    try {
      await api.restoreFolder(folder.id);
      setLocalSelectionIds([]);
      if (activeFolderIdRef.current === folder.id) chooseView("trash");
      else await reloadAssetsRef.current();
    } catch (restoreError) { setError(restoreError instanceof Error ? restoreError.message : "文件夹恢复失败"); }
    finally { setWorking(false); }
  }

  function askAssetDeletion(items: MediaAsset[], button: HTMLButtonElement, permanent = false) {
    deleteFolderButtonRef.current = button;
    setDeletion({ kind: "assets", assets: [...items], permanent });
    setError("");
  }

  async function mutateAssets(items: MediaAsset[], action: MediaBatchAction) {
    if (!canManage || working || loading || loadingMore || !items.length) return;
    setWorking(true); setError("");
    try {
      if (items.length === 1) {
        if (action === "delete") await api.deleteAsset(items[0].id);
        else await api.updateAsset(items[0].id, { action });
      } else {
        if (!api.batchAssets) throw new Error("当前图片服务未提供批量操作");
        await api.batchAssets(items.map((asset) => asset.id), action);
      }
      setDeletion(null);
      deselectAssets(items);
      await reloadAssetsRef.current();
    } catch (assetError) { setError(assetError instanceof Error ? assetError.message : "图片操作失败"); }
    finally { setWorking(false); }
  }

  async function updateAsset(assetId: string, body:
    | { action: "rename"; name: string }
    | { action: "move"; folderId: string | null }
    | { action: "pin"; isPinned: boolean }
    | { action: "favorite"; isFavorite: boolean }) {
    setWorking(true); setError("");
    try {
      await api.updateAsset(assetId, body);
      const changes = body.action === "rename" ? { name: body.name } : body.action === "move" ? { folderId: body.folderId } : body.action === "pin" ? { isPinned: body.isPinned } : { isFavorite: body.isFavorite };
      setPickedAssets((current) => current.map((asset) => asset.id === assetId ? { ...asset, ...changes } : asset));
      if (!isPicking) setLocalSelectionIds([]);
      await reloadAssetsRef.current();
    } catch (assetError) { setError(assetError instanceof Error ? assetError.message : "图片更新失败"); }
    finally { setWorking(false); }
  }

  async function moveSelectedAssets() {
    setWorking(true); setError("");
    const folderId = batchFolderId || null;
    try {
      const results = await Promise.allSettled(selectedAssets.map((asset) => api.updateAsset(asset.id, { action: "move", folderId })));
      const moved = new Set(selectedAssets.filter((_, i) => results[i].status === "fulfilled").map(({ id }) => id));
      setPickedAssets((current) => current.map((asset) => moved.has(asset.id) ? { ...asset, folderId } : asset));
      if (!isPicking) setLocalSelectionIds((current) => current.filter((id) => !moved.has(id)));
      setBatchFolderId("");
      if (moved.size !== selectedAssets.length) setError("部分图片移动失败");
      await reloadAssetsRef.current();
    } catch (assetError) {
      setError(assetError instanceof Error ? assetError.message : "部分图片移动失败");
    } finally { setWorking(false); }
  }

  const canEditInLibrary = canManage;
  const showBatchDetails = selectedAssets.length > 1 && view !== "trash";
  const detailHint = selectedAssets.length > 1 && view === "trash"
    ? { title: `已选择 ${selectedAssets.length} 张回收站图片`, description: "可在图片列表上方批量恢复或删除。" }
    : isPicking && pickedAssets.length
      ? { title: "已选图片不在当前列表", description: "可在左侧「已选图片」取消勾选，或继续选择其他图片。" }
      : { title: "尚未选择图片", description: "点击中间列表中的图片，即可在这里查看预览和详情。" };
  const canUpload = canManage && view !== "trash" && view !== "favorites";
  const viewTitle = folderId ? currentFolder?.name ?? folders.find((folder) => folder.id === folderId)?.name : view === "recent" ? "最近上传" : view === "favorites" ? "收藏图片" : view === "trash" ? "回收站" : "全部图片";
  const visibleTrashFolders = view === "trash" && !folderId ? trashFolders : [];
  const selectionBusy = working || loading || loadingMore;
  const deletionTitle = deletion?.kind === "folder" ? `${deletion.permanent ? "永久删除" : "删除"}文件夹“${deletion.folder.name}”？` : `${deletion?.permanent ? "永久删除" : "删除"}所选 ${deletion?.kind === "assets" ? deletion.assets.length : 0} 张图片？`;
  const deletionLabel = deletion?.kind === "folder" ? `${deletion.permanent ? "永久删除" : "删除"}文件夹及图片` : `${deletion?.permanent ? "永久删除" : "删除"}所选图片`;

  return <div className={`media-library media-library-${mode}`} style={mediaLibraryThemeStyle(theme)} onKeyDown={(event) => {
    // Text inputs must not implicitly submit a form hosting the library.
    if (event.key === "Enter" && event.target instanceof HTMLInputElement && ["text", "search"].includes(event.target.type)) {
      event.stopPropagation();
      if (!isComposing(event)) event.preventDefault();
    }
  }}>
    <header className="media-library-toolbar">
      <label className="media-search"><span><MediaIcon name="search" /></span><input value={query} onChange={(event) => { setQuery(event.target.value); setNextPage(1); }} placeholder="搜索图片" aria-label="搜索图片" /></label>
      <div className="media-toolbar-actions">
        {canManage ? <button type="button" className="button secondary small" onClick={() => setShowFolderForm((current) => !current)}>＋ 新建文件夹</button> : <small>只读浏览</small>}
        {canUpload ? <label className="media-webp-switch">
          <input type="checkbox" role="switch" aria-label="上传时转为 WebP" checked={uploadAsWebp} disabled={working} onChange={(event) => setWebpUploadEnabled(event.currentTarget.checked)} />
          <span className="media-webp-track" aria-hidden="true" />上传时转为 WebP
        </label> : null}
        {canUpload ? <label className={`button small media-upload-button ${working ? "disabled" : ""}`}>{working ? "处理中…" : <><MediaIcon name="upload" />上传图片</>}<input type="file" accept="image/jpeg,image/png,image/webp" multiple disabled={working} onChange={(event) => { if (event.target.files) void upload(event.target.files); event.target.value = ""; }} /></label> : null}
      </div>
    </header>

    {showFolderForm && canManage ? <div className="media-folder-form"><input value={newFolderName} onChange={(event) => setNewFolderName(event.target.value)} onKeyDown={(event) => handleFolderNameKey(event, () => void createFolder(), () => setShowFolderForm(false))} maxLength={40} autoFocus placeholder="文件夹名称" /><button type="button" className="button small" onClick={() => void createFolder()} disabled={working || !newFolderName.trim()}>创建</button><button type="button" className="button secondary small" onClick={() => setShowFolderForm(false)}>取消</button></div> : null}
    {error ? <div className="form-error media-library-error" role="alert">{error}</div> : null}
    {deletion && canManage ? <section className="media-folder-delete-confirm" role="alertdialog" aria-label={deletion.kind === "folder" ? "删除文件夹确认" : "删除图片确认"} aria-describedby={deleteFolderDescriptionId} onKeyDown={(event) => {
      if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); cancelFolderDeletion(); }
    }}>
      <div><strong>{deletionTitle}</strong><p id={deleteFolderDescriptionId}>{deletion.permanent ? "这些内容将被永久删除，无法恢复。" : deletion.kind === "folder" ? "文件夹及其中所有图片将一并移入回收站，可整夹恢复。" : "所选图片将移入回收站，可批量恢复。"}已引用这些图片的内容可能无法显示。</p></div>
      <div className="media-folder-delete-confirm-actions">
        <button type="button" className="button secondary small" autoFocus disabled={working} onClick={cancelFolderDeletion}>取消</button>
        <button type="button" className="button small" disabled={selectionBusy} onClick={() => void (deletion.kind === "folder" ? deleteFolder(deletion.folder, deletion.permanent) : mutateAssets(deletion.assets, deletion.permanent ? "delete" : "trash"))}>{working ? "删除中…" : deletionLabel}</button>
      </div>
    </section> : null}

    <div className={`media-library-body ${canEditInLibrary ? "has-detail-column" : ""}`}>
      <aside className="media-library-sidebar">
        <button type="button" className={view === "all" && !folderId ? "active" : ""} onClick={() => chooseView("all")}><span><MediaIcon name="image" /></span>全部图片</button>
        <button type="button" className={view === "recent" ? "active" : ""} onClick={() => chooseView("recent")}><span><MediaIcon name="clock" /></span>最近上传</button>
        <button type="button" className={view === "favorites" ? "active" : ""} onClick={() => chooseView("favorites")}><span><Heart size={16} aria-hidden="true" /></span>收藏图片</button>
        {canManage ? <button type="button" className={view === "trash" ? "active" : ""} onClick={() => chooseView("trash")}><span><MediaIcon name="trash" /></span>回收站</button> : null}
        {sidebarSelection.length ? <section className="media-chosen" aria-label="已选图片">
          <div className="media-chosen-heading"><strong>已选图片 <span>{sidebarSelection.length}</span></strong><button type="button" disabled={working || Boolean(deletion)} onClick={() => deselectAssets(sidebarSelection)}>清空已选</button></div>
          <ul>{sidebarSelection.map((asset) => <li key={asset.id}>
            <MediaImagePreview src={api.assetUrl(asset)} alt="" />
            <span className="media-chosen-name" title={asset.name}>{asset.name}</span>
            <button type="button" disabled={working || Boolean(deletion)} aria-label={`取消选择：${asset.name}`} title="取消选择" onClick={() => deselectAssets([asset])}><MediaIcon name="x" /></button>
          </li>)}</ul>
        </section> : null}
        <div className="media-sidebar-label">文件夹</div>
        <SortableFolders folders={folders} disabled={working || loading || loadingMore || Boolean(editingFolderId)} onReorder={canManage && api.reorderFolders ? (nextFolders) => void reorderFolders(nextFolders) : undefined}>{(folder) => editingFolderId === folder.id ? <div className="media-folder-rename" role="group" aria-label={`重命名文件夹 ${folder.name}`} key={folder.id}>
          <span><MediaIcon name="folder" /></span>
          <input value={editingFolderName} onChange={(event) => setEditingFolderName(event.target.value)} onKeyDown={(event) => handleFolderNameKey(event, () => void renameFolder(folder), () => setEditingFolderId(""))} maxLength={40} autoFocus aria-label={`重命名文件夹 ${folder.name}`} />
          <button type="button" onClick={() => void renameFolder(folder)} disabled={working || !editingFolderName.trim() || editingFolderName.trim() === folder.name} title="保存名称" aria-label="保存文件夹名称"><MediaIcon name="check" /></button>
          <button type="button" onClick={() => setEditingFolderId("")} title="取消" aria-label="取消重命名"><MediaIcon name="x" /></button>
        </div> : <div className="media-folder-row" key={folder.id}>
          <button type="button" className={`media-folder-select ${folderId === folder.id ? "active" : ""}`} onClick={() => chooseFolder(folder.id)}><span><MediaIcon name="folder" /></span><b>{folder.name}</b><small>{folder._count.assets}</small></button>
          {canManage ? <button type="button" className="media-folder-edit" disabled={working} onClick={() => { setEditingFolderId(folder.id); setEditingFolderName(folder.name); setError(""); }} title={`重命名 ${folder.name}`} aria-label={`重命名文件夹 ${folder.name}`}><MediaIcon name="edit" /></button> : null}
          {canManage && api.deleteFolder ? <button type="button" className="media-folder-delete" disabled={selectionBusy} onClick={(event) => { deleteFolderButtonRef.current = event.currentTarget; setDeletion({ kind: "folder", folder, permanent: false }); setError(""); }} title={`删除文件夹及图片：${folder.name}`} aria-label={`删除文件夹 ${folder.name}`}><Trash2 size={14} aria-hidden="true" /></button> : null}
        </div>}</SortableFolders>
        {!folders.length ? <p>还没有文件夹</p> : null}
      </aside>

      <main className="media-library-content" onDragOver={(event) => { if (canUpload && event.dataTransfer.types.includes("Files")) event.preventDefault(); }} onDrop={(event) => { if (!canUpload || !event.dataTransfer.files.length) return; event.preventDefault(); void upload(event.dataTransfer.files); }}>
        <div className="media-content-heading"><div>{view === "trash" && folderId ? <button type="button" className="media-back-action" aria-label="返回回收站" title="返回回收站" onClick={() => chooseView("trash")}><ArrowLeft size={16} /></button> : null}<strong>{viewTitle}</strong><span>{totalItems + visibleTrashFolders.length} 个项目</span></div><div className="media-content-tools">{sidebarSelection.length ? <span>已选择 {sidebarSelection.length} 张</span> : !canManage ? <small>只读浏览</small> : null}<select value={sort} onChange={(event) => { setSort(event.target.value as AssetSort); setNextPage(1); }} aria-label="图片排序"><option value="newest">最新上传</option><option value="oldest">最早上传</option><option value="name-asc">名称升序</option><option value="name-desc">名称降序</option><option value="size-desc">文件大小降序</option><option value="size-asc">文件大小升序</option></select></div></div>
        {view === "trash" && folderId && !loading && currentFolder?.deletedAt && canManage ? <div className="media-trash-folder-tools">
          {api.restoreFolder ? <button type="button" className="button secondary small" disabled={selectionBusy} onClick={() => void restoreFolder(currentFolder)}><RotateCcw size={14} />恢复文件夹</button> : null}
          {api.permanentlyDeleteFolder ? <button type="button" className="media-danger-action" disabled={selectionBusy} onClick={(event) => { deleteFolderButtonRef.current = event.currentTarget; setDeletion({ kind: "folder", folder: currentFolder, permanent: true }); }}><Trash2 size={14} />永久删除文件夹</button> : null}
        </div> : null}
        {!loading && visibleTrashFolders.length ? <div className="media-trash-folders">{visibleTrashFolders.map((folder) => <div className="media-trash-folder" key={folder.id}>
          <button type="button" className="media-trash-folder-open" onClick={() => chooseFolder(folder.id, "trash")} aria-label={`打开回收站文件夹 ${folder.name}`}><Folder size={30} aria-hidden="true" /><span><strong title={folder.name}>{folder.name}</strong><small>{folder._count.assets} 张图片</small></span></button>
          <div className="media-trash-folder-actions">
            {canManage && api.restoreFolder ? <button type="button" disabled={selectionBusy} onClick={() => void restoreFolder(folder)} title={`恢复文件夹 ${folder.name}`} aria-label={`恢复文件夹 ${folder.name}`}><RotateCcw size={15} /></button> : null}
            {canManage && api.permanentlyDeleteFolder ? <button type="button" className="media-trash-folder-purge" disabled={selectionBusy} onClick={(event) => { deleteFolderButtonRef.current = event.currentTarget; setDeletion({ kind: "folder", folder, permanent: true }); }} title={`永久删除文件夹 ${folder.name}`} aria-label={`永久删除文件夹 ${folder.name}`}><Trash2 size={15} /></button> : null}
          </div>
        </div>)}</div> : null}
        {!loading && assets.length && canManage ? <div className="media-selection-toolbar">
          <label><input type="checkbox" aria-label="全选已加载图片" checked={selectedAssets.length === assets.length} ref={(node) => { if (node) node.indeterminate = selectedAssets.length > 0 && selectedAssets.length < assets.length; }} disabled={selectionBusy || Boolean(deletion)} onChange={(event) => selectVisibleAssets(event.target.checked)} />全选已加载图片</label>
          {selectedAssets.length ? <div>
            {view === "trash" && (selectedAssets.length === 1 || api.batchAssets) ? <button type="button" className="button secondary small" disabled={selectionBusy || Boolean(deletion)} onClick={() => void mutateAssets(selectedAssets, "restore")}><RotateCcw size={14} />恢复所选</button> : null}
            {selectedAssets.length === 1 || api.batchAssets ? <button type="button" className="media-danger-action" disabled={selectionBusy || Boolean(deletion)} onClick={(event) => askAssetDeletion(selectedAssets, event.currentTarget, view === "trash")}><Trash2 size={14} />{view === "trash" ? "永久删除所选" : "删除所选"}</button> : null}
            <button type="button" className="button secondary small" disabled={selectionBusy || Boolean(deletion)} onClick={() => deselectAssets(selectedAssets)}>取消选择</button>
          </div> : null}
        </div> : null}
        {loading ? <div className="media-initial-loading" role="status"><span aria-hidden />正在加载图片…</div> : assets.length ? <div className="media-asset-grid">{assets.map((asset) => {
          const assetFolderName = folders.find((folder) => folder.id === asset.folderId)?.name;
          return <div className={`media-asset-item ${view !== "trash" && canManage ? "has-actions" : ""}`} key={asset.id}>
            <button type="button" className={`media-asset-card ${selectedIds.has(asset.id) ? "selected" : ""}`} onClick={() => toggleAsset(asset)} aria-pressed={selectedIds.has(asset.id)}><span className="media-type-badge">{asset.mimeType.split("/")[1]?.toUpperCase()}</span><MediaImagePreview src={api.assetUrl(asset)} alt="" /><span className="media-asset-name" title={asset.name}>{asset.name}</span><span className="media-asset-meta">{assetFolderName ? <span title={assetFolderName}><MediaIcon name="folder" /><b>{assetFolderName}</b></span> : null}<small>{formatBytes(asset.byteSize)}</small></span><i aria-hidden>{selectedIds.has(asset.id) ? "✓" : ""}</i></button>
            {view !== "trash" && canManage ? <div className="media-asset-actions">
              {view === "all" ? <button type="button" className="media-pin-action" title={asset.isPinned ? "取消置顶" : "置顶图片"} aria-label={`${asset.isPinned ? "取消置顶" : "置顶图片"}：${asset.name}`} aria-pressed={Boolean(asset.isPinned)} disabled={working || loadingMore} onClick={() => void updateAsset(asset.id, { action: "pin", isPinned: !asset.isPinned })}>{asset.isPinned ? <PinOff size={15} aria-hidden="true" /> : <Pin size={15} aria-hidden="true" />}</button> : null}
              <button type="button" className="media-favorite-action" title={asset.isFavorite ? "取消收藏" : "收藏图片"} aria-label={`${asset.isFavorite ? "取消收藏" : "收藏图片"}：${asset.name}`} aria-pressed={Boolean(asset.isFavorite)} disabled={working || loadingMore} onClick={() => void updateAsset(asset.id, { action: "favorite", isFavorite: !asset.isFavorite })}><Heart size={15} fill={asset.isFavorite ? "currentColor" : "none"} aria-hidden="true" /></button>
            </div> : null}
            {asset.isPinned && view === "all" ? <span className="media-pinned-badge"><Pin size={12} aria-hidden="true" />已置顶</span> : null}
          </div>;
        })}</div> : !visibleTrashFolders.length ? <div className="media-empty"><span>{view === "favorites" ? <Heart aria-hidden="true" /> : <MediaIcon name="image" />}</span><strong>{query ? "没有匹配的图片" : view === "favorites" ? "暂无收藏图片" : view === "trash" ? folderId ? "文件夹内暂无图片" : "回收站为空" : canManage ? "上传第一张图片" : "暂无图片"}</strong>{view !== "favorites" && view !== "trash" ? <p>{query ? "试试其他关键词" : "支持 JPEG、PNG、WebP，单张不超过 5MB"}</p> : null}</div> : null}
        {assets.length ? <div className="media-load-status" ref={loadMoreRef} aria-live="polite">{loadingMore ? <><span aria-hidden />继续加载图片…</> : hasMore ? `已加载 ${loadedItems} / ${totalItems}，继续向下滚动` : `已加载全部 ${totalItems} 张图片`}</div> : null}
      </main>

      {canEditInLibrary && selectedAsset ? <aside className="media-asset-detail">
        <MediaImagePreview src={api.assetUrl(selectedAsset)} alt={selectedAsset.name} />
        <div className="field"><label>图片名称</label><input value={renameName} onChange={(event) => setRenameName(event.target.value)} maxLength={120} /></div>
        <button type="button" className="button secondary small full" disabled={working || !renameName.trim() || renameName === selectedAsset.name} onClick={() => void updateAsset(selectedAsset.id, { action: "rename", name: renameName })}>保存名称</button>
        {view !== "trash" ? <><div className="field"><label>移动到</label><select value={selectedAsset.folderId ?? ""} disabled={working} onChange={(event) => void updateAsset(selectedAsset.id, { action: "move", folderId: event.target.value || null })}><option value="">全部图片</option>{folders.map((folder) => <option value={folder.id} key={folder.id}>{folder.name}</option>)}</select></div><dl><div><dt>格式</dt><dd>{selectedAsset.mimeType}</dd></div><div><dt>大小</dt><dd>{formatBytes(selectedAsset.byteSize)}</dd></div><div><dt>上传时间</dt><dd>{new Date(selectedAsset.createdAt).toLocaleString("zh-CN")}</dd></div></dl><button type="button" className="media-danger-action" disabled={selectionBusy} onClick={(event) => askAssetDeletion([selectedAsset], event.currentTarget)}><MediaIcon name="trash" />移入回收站</button></> : <><button type="button" className="button secondary small full" disabled={selectionBusy} onClick={() => void mutateAssets([selectedAsset], "restore")}>恢复图片</button><button type="button" className="media-danger-action" disabled={selectionBusy} onClick={(event) => askAssetDeletion([selectedAsset], event.currentTarget, true)}><MediaIcon name="trash" />永久删除</button></>}
      </aside> : null}
      {canEditInLibrary && showBatchDetails ? <aside className="media-asset-detail media-batch-detail">
        <div className="media-batch-summary"><span><MediaIcon name="image" /></span><strong>已选择 {selectedAssets.length} 张图片</strong><p>将所选图片移动到同一个位置</p></div>
        <div className="field"><label>移动到</label><select value={batchFolderId} onChange={(event) => setBatchFolderId(event.target.value)} aria-label="批量移动到"><option value="">全部图片</option>{folders.map((folder) => <option value={folder.id} key={folder.id}>{folder.name}</option>)}</select></div>
        <button type="button" className="button small full" disabled={working} onClick={() => void moveSelectedAssets()}>{working ? "移动中…" : `移动 ${selectedAssets.length} 张图片`}</button>
        <button type="button" className="button secondary small full" disabled={working || Boolean(deletion)} onClick={() => { deselectAssets(selectedAssets); setBatchFolderId(""); }}>取消选择</button>
      </aside> : null}
      {canEditInLibrary && !selectedAsset && !showBatchDetails ? <aside className="media-asset-detail media-detail-empty" aria-label="图片详情">
        <div className="media-detail-empty-content">
          <span><MediaIcon name={view === "trash" && selectedAssets.length > 1 ? "trash" : "image"} /></span>
          <strong>{detailHint.title}</strong>
          <p>{detailHint.description}</p>
        </div>
      </aside> : null}
    </div>

    {mode === "picker" ? <footer className="media-picker-footer"><span aria-live="polite">{view === "trash" ? "回收站图片不能直接使用" : pickedAssets.length ? `已选择 ${pickedAssets.length} 张图片` : "请选择需要使用的图片"}</span><button type="button" className="button" disabled={working || loading || Boolean(deletion) || view === "trash" || !pickedAssets.length} onClick={() => onChoose?.(pickedAssets)}>{confirmLabel}</button></footer> : null}
  </div>;
}

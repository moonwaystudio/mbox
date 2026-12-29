# @moonways/mbox

可复用的 React 图片管理器。当前版本：`0.1.8`。

支持图片多选上传、搜索、连续加载、排序、置顶、收藏、文件夹管理、回收站，以及嵌入表单的图片选择弹窗。支持 TypeScript 和实例级自定义配色。

mbox 提供前端组件和 REST 适配器，**不包含数据库、文件存储或服务端路由**。图片、文件夹和权限由你的后端管理。[版本记录](./CHANGELOG.md)

## 安装与快速开始

需要 React / React DOM 18 或以上版本，以及支持 `IntersectionObserver`、CSS `color-mix()` 的现代浏览器。包采用 ESM，包含 TypeScript 类型。

```bash
npm install @moonways/mbox@0.1.8
```

```tsx
"use client";

import { MediaLibrary, createRestMediaLibraryApi } from "@moonways/mbox";
import "@moonways/mbox/styles.css";

// 保持 api 引用稳定，避免每次渲染都重新加载列表。
const api = createRestMediaLibraryApi({
  assetsEndpoint: "/api/merchant/assets",
  assetFileEndpoint: "/api/assets",
});

export function AssetsPage() {
  return <MediaLibrary api={api} />;
}
```

以上也是默认接口地址。Next.js App Router 中请在客户端组件内接入交互组件，样式可统一在根布局导入。若你的接口地址不同，修改适配器参数，不要修改组件源码。

## 图片选择弹窗

`mode="picker"` 增加底部确认按钮，仍保留管理功能。`onChoose` 接收按选择顺序排列的 `MediaAsset[]`，不会自动关闭弹窗。回收站图片不能直接插入。

左侧「已选图片」可查看缩略图、逐张取消或清空。选图时切换搜索、排序或文件夹会保留已选图片。工具栏的全选、移动和删除只作用于当前列表中已加载的图片，不会影响其他结果中的勾选项。回收站的勾选单独处理。

```tsx
"use client";

import { useState } from "react";
import {
  MediaLibraryDialog,
  MediaLibraryTrigger,
  createRestMediaLibraryApi,
  type MediaAsset,
} from "@moonways/mbox";
import "@moonways/mbox/styles.css";

const api = createRestMediaLibraryApi();

export function ImagePicker({ onChange }: { onChange: (images: MediaAsset[]) => void }) {
  const [open, setOpen] = useState(false);

  return <>
    <MediaLibraryTrigger onClick={() => setOpen(true)} label="选择图片" />
    <MediaLibraryDialog
      open={open}
      title="选择商品图片"
      onClose={() => setOpen(false)}
      libraryProps={{
        api,
        mode: "picker",
        confirmLabel: "使用所选图片",
        onChoose: (images) => {
          onChange(images);
          setOpen(false);
        },
      }}
    />
  </>;
}
```

组件内部不创建嵌套 `<form>`，操作按钮使用 `type="button"`，可用于商品编辑等外层表单。图片地址通过 `api.assetUrl(image)` 获取。组件不提供最大选择数量参数，业务限制请在 `onChoose` 中校验，通过后再保存和关闭弹窗。

## 组件参数

### MediaLibrary

| 参数 | 默认值 | 说明 |
| --- | --- | --- |
| `api` | `defaultMediaLibraryApi` | `MediaLibraryApi` 实例。 |
| `mode` | `"manage"` | `"manage"` 或 `"picker"`。 |
| `canManage` | `true` | `false` 时仅浏览、搜索、排序和选择，不提供上传、修改或回收站入口。 |
| `onChoose` | 无 | 选择确认回调 `(assets: MediaAsset[]) => void`。 |
| `confirmLabel` | `"插入所选图片"` | 选择模式确认按钮文字。 |
| `theme` | 默认紫色 | 当前实例的配色，详见下节。 |

`canManage` 只控制界面，不是安全边界。后端必须独立验证当前用户的权限和图片、文件夹归属。

### MediaLibraryDialog

| 参数 | 默认值 | 说明 |
| --- | --- | --- |
| `open` | 必填 | 是否显示弹窗。 |
| `onClose` | 必填 | 关闭回调。 |
| `title` | `"图片管理器"` | 弹窗标题。 |
| `description` | `"选择一张或多张图片"` | 标题下方文字。 |
| `libraryProps` | 无 | 传给内部 `MediaLibrary` 的参数；选择弹窗请显式传 `mode: "picker"`。 |
| `theme` | 默认紫色 | 弹窗配色；`libraryProps.theme` 优先。 |

`MediaLibraryTrigger` 是独立的打开按钮，支持 `onClick`、`onMouseDown`、`label`、`className` 和 `theme`。默认文字为「图片管理器」。

## 自定义配色

```tsx
import { MediaLibrary, type MediaLibraryTheme } from "@moonways/mbox";

const theme: MediaLibraryTheme = {
  primaryColor: "#087f5b",
  primaryForeground: "#ffffff",
};

export function GreenAssets() {
  return <MediaLibrary theme={theme} />;
}
```

| 参数 | 默认值 | 说明 |
| --- | --- | --- |
| `theme.primaryColor` | `#5b4cf0` | 按钮、导航、选中态、焦点框、加载动画和拖拽高亮的主色。 |
| `theme.primaryForeground` | `#ffffff` | 主色背景上的文字和勾选颜色，浅主色可搭配深色文字。 |

支持十六进制、`rgb()`、`hsl()`、`var(--brand-color)` 等有效 CSS 颜色。背景和悬停色由 CSS `color-mix()` 派生。收藏、置顶和危险操作保留独立语义色。

主题只影响当前实例，不修改宿主页面。运行时更新配色不会重置选择或重新请求列表。空字符串或移除主题参数恢复默认值。弹窗与打开按钮是独立组件，请给二者传入同一个 `theme`。

## 上传时转为 WebP

工具栏里的「上传时转为 WebP」默认关闭，开启后，从 mbox 选择文件或拖入的 JPEG、PNG 会在浏览器里转换为 `.webp` 后再上传；已有 WebP 原样上传。转换保留原像素尺寸与透明区域，使用 0.9 编码质量；不保留原始元数据或动画帧，也不保证文件更小。

同一浏览器、同一站点的所有 mbox 实例（管理页、选择弹窗和标签页）共用并同步这个开关。使用 `createRestMediaLibraryApi()` 或默认适配器直接上传也遵循同一设置，例如集成 mbox 的富文本上传、拖拽和粘贴。关闭后上传保持原格式，不会修改素材库里已上传的图片。若浏览器不支持 WebP 编码或某张图片转换失败，该批不会上传，可检查图片或关闭开关后重试。无需修改后端接口，但上传接口仍需接收并验证 `image/webp`。自定义适配器从 mbox 界面收到的是已处理的文件；若在界面外自行调用自定义上传方法，则不受 mbox 控制。

## 交互与排序规则

- 列表没有页码控件，滚动到末尾会继续加载。搜索、切换视图和排序时重新从第一页加载。
- 缩略图和侧栏预览使用浏览器原生懒加载与异步解码。占位保留图片区域大小，加载完成后从模糊过渡到清晰；系统开启减少动态效果时不播放过渡。失败图片显示占位提示，不影响选择或管理。
- 「全部图片」和活动文件夹按置顶优先，再按用户选择的排序方式排列。
- 「最近上传」和「收藏图片」不显示置顶按钮或标记，也不使用置顶优先。默认按上传时间从新到旧，不是按收藏操作时间排序。
- 六种排序值为 `newest`、`oldest`、`name-asc`、`name-desc`、`size-asc`、`size-desc`。排序必须由后端在分页前完成，相同值需追加稳定 ID 排序。
- 卡片底部可置顶、取消置顶、收藏或取消收藏。收藏视图仅展示未删除的收藏图片；最近上传的时间窗口由后端定义，参考实现为最近 7 天。
- 文件夹可新建、重命名、删除，支持鼠标、触屏、键盘拖动排序。后端应保存完整的活动文件夹顺序，新文件夹追加到末尾。
- 可多选图片移动到文件夹，也可全选**已加载**图片后删除。全选不会自动获取尚未加载的图片。
- 上传选择器接受 JPEG、PNG、WebP；文件类型、体积、数量必须由后端校验。参考平台限制为单张 5MB、每次 20 张。

## 回收站规则

删除图片或文件夹均先显示页面内二次确认；永久删除会明确提示不可恢复。

- 图片删除为软删除，清除置顶和收藏状态。恢复不会自动恢复这些状态。
- 文件夹删除时整夹保留在回收站，包括空文件夹。根目录展示文件夹卡片，展开后查看其中图片，不在根目录重复展示这些图片。
- 整夹恢复只恢复与文件夹同时删除的图片，不恢复此前已单独删除的图片。后端应保存明确的整夹删除标记，不要仅凭时间戳推断。
- 单独恢复图片时，如果原文件夹仍在回收站，则移出该文件夹并恢复到「全部图片」。
- 回收站支持多选恢复和永久删除，也支持整夹恢复、永久删除。
- 永久删除只能处理已经进入回收站的内容。整夹永久删除会删除其中剩余的回收站图片。
- 参考实现中回收站文件夹仍占用名称；创建同名文件夹前须恢复或永久删除旧文件夹。

## REST 接口约定

下面的 `BASE` 是 `assetsEndpoint`，默认 `/api/merchant/assets`；`FILES` 是 `assetFileEndpoint`，默认 `/api/assets`。适配器期望错误响应为非 2xx 状态及 `{ "error": "可显示的错误信息" }`。

| 方法与路径 | 请求 | 成功响应 |
| --- | --- | --- |
| `GET BASE` | 查询参数 `view`、`sort`、`folderId?`、`query?`、`page?` | `MediaLibraryListResult`，见下文。 |
| `POST BASE` | `multipart/form-data`，多个 `files`、可选 `folderId` | `{ assets: MediaAsset[] }` |
| `PATCH BASE/:assetId` | 下表中的单图操作对象 | `{ asset: { id } }` 或其他 JSON 对象 |
| `DELETE BASE/:assetId` | 永久删除已在回收站的图片 | `{ ok: true }` |
| `POST BASE/batch` | `{ assetIds: string[], action: "trash" \| "restore" \| "delete" }` | `{ ok: true }` 或其他 JSON 对象 |
| `POST BASE/folders` | `{ name: string }` | `{ folder: { id: string } }` |
| `PATCH BASE/folders/:folderId` | `{ name: string }` | `{ folder: { id: string, name: string } }` |
| `PATCH BASE/folders/reorder` | `{ folderIds: string[] }`，完整活动文件夹列表 | `{ ok: true }` |
| `DELETE BASE/folders/:folderId` | 整夹软删除 | `{ ok: true }` |
| `PATCH BASE/folders/:folderId` | `{ action: "restore" }` | `{ ok: true }` |
| `DELETE BASE/folders/:folderId?permanent=true` | 整夹永久删除 | `{ ok: true }` |
| `GET FILES/:assetId` | 正常图片内容 | 图片二进制与正确 `Content-Type`。 |
| `GET BASE/:assetId/preview` | 回收站图片内容 | 仅归属用户有权限时返回图片，使用 `private, no-store`。 |

单图 `PATCH` 操作对象：

```ts
{ action: "rename", name: string }
{ action: "move", folderId: string | null }
{ action: "pin", isPinned: boolean }
{ action: "favorite", isFavorite: boolean }
{ action: "trash" }
{ action: "restore" }
```

批量接口应接受 1–500 个不重复 ID，在一个事务内验证归属和当前状态，任何一项失败时整批不变。整夹删除、恢复、永久删除也应使用事务。不要通过公开图片地址返回已删除内容；回收站预览必须认证并检查所有权。上传、移动时禁止选择已删除的文件夹。

### 列表数据与连续加载

```ts
type MediaAsset = {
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

type MediaFolder = {
  id: string;
  name: string;
  deletedAt?: string | null;
  _count: { assets: number };
};

type MediaLibraryListResult = {
  assets: MediaAsset[];
  folders: MediaFolder[];
  trashFolders?: MediaFolder[];
  currentFolder?: MediaFolder | null;
  totalItems?: number;
  page?: number;
  pageSize?: number;
};
```

时间字段使用 ISO 字符串。`folders` 只返回活动文件夹，按保存顺序排列；其计数不含已删除图片。`trashFolders` 仅在回收站根目录返回，包含空文件夹及其中已删除图片数量。展开回收站文件夹时返回 `currentFolder` 和其中图片；根目录的 `assets` 不重复返回整夹内图片。

连续加载使用从 1 开始的页码：返回当前页 `assets`、过滤后的图片总数 `totalItems`、实际 `page`、固定 `pageSize`。`totalItems` **只计图片，不计文件夹卡片**。组件以已加载图片数和总数判断是否继续；返回页码必须递增，不能在还有更多数据时返回空页。文件夹卡片不使用图片的分页计数。

为兼容旧服务，只返回 `{ assets, folders }` 也能展示，但会视作已经加载全部内容。若后端限制单次返回数量，就必须同时返回分页元数据，才能继续加载后续图片。

### 自定义适配器和认证

可以实现导出的 `MediaLibraryApi`，或在 REST 适配器中替换 `fetch`：

```ts
import { createRestMediaLibraryApi } from "@moonways/mbox";

const api = createRestMediaLibraryApi({
  assetsEndpoint: "https://api.example.com/media",
  assetFileEndpoint: "https://api.example.com/files",
  fetch: (input, init) => fetch(input, { ...init, credentials: "include" }),
});
```

自定义 `fetch` 应保留传入的 `signal`、请求体和请求头；上传时不要自行指定 multipart 的 `Content-Type`。跨域 Cookie 需要后端正确配置 CORS、Cookie 和 CSRF 防护。`assetUrl` 的图片由浏览器直接请求，不经过适配器的 `fetch`；需要特殊认证头的存储服务应提供适当的授权图片 URL，而不是把长期密钥放进 URL。

必须实现 `list`、`upload`、`createFolder`、`renameFolder`、`updateAsset`、`deleteAsset`、`assetUrl`。下列能力是可选的，未实现时隐藏对应入口：

| 适配器方法 | 作用 |
| --- | --- |
| `reorderFolders(folderIds)` | 保存文件夹顺序。 |
| `deleteFolder(folderId)` | 文件夹及图片移入回收站。 |
| `restoreFolder(folderId)` | 整夹恢复。 |
| `permanentlyDeleteFolder(folderId)` | 整夹永久删除。 |
| `batchAssets(assetIds, action)` | 多张图片的删除、恢复、永久删除。单张仍可使用原有接口。 |

REST 适配器默认实现上述方法，因此后端必须同步提供路由。后端尚未升级时，请使用自定义适配器并省略不支持的方法，避免显示不可用入口。

## 从 0.1.3 升级

1. 更新 npm 包并重新导入最新 `styles.css`；原有组件导入名称保持不变。
2. 后端增加 `isPinned`、`isFavorite`、文件夹排序持久化，以及相应 `PATCH` 操作和 `favorites` 查询支持。
3. 接入整夹回收站、批量操作和私有预览接口，按上述约定返回 `trashFolders`、`currentFolder` 和连续加载数据。
4. 对现有数据先备份再迁移。参考平台使用 `MerchantAssetFolder.deletedAt` 和 `MerchantAsset.trashedWithFolder` 区分文件夹状态与随整夹删除的图片；其他后端可采用等价结构。

## 开发与验证

```bash
npm install
npm run build
npm test
npm pack --dry-run
```

发布包包含编译后的 ESM、类型定义、样式、使用说明和版本记录，不包含后端实现、数据库或上传文件。

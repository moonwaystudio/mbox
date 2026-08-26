# @virtual-marketplace/media-library

可复用的 React 图片管理器，支持多图上传、搜索、排序、文件夹、回收站、多选和选择器模式。

```tsx
import { MediaLibrary, createRestMediaLibraryApi } from "@virtual-marketplace/media-library";
import "@virtual-marketplace/media-library/styles.css";

const api = createRestMediaLibraryApi({
  assetsEndpoint: "/api/assets",
  assetFileEndpoint: "/api/files",
});

export function AssetsPage() {
  return <MediaLibrary api={api} />;
}
```

后端不是同一套 REST 路由时，实现 `MediaLibraryApi` 并传给 `api` 属性即可。选择图片时使用 `mode="picker"` 和 `onChoose`；选择器仍保留删除、回收站、移动图片和重命名文件夹等完整管理功能，只在底部额外提供确认选择按钮。

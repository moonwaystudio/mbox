# @moonways/mbox

[简体中文](./README.md) | [npm package](https://www.npmjs.com/package/@moonways/mbox) | [Changelog](./CHANGELOG.md)

mbox is a reusable React and TypeScript image manager for applications that need a media library or an image picker. It provides a frontend and a configurable REST adapter, not a database, storage service, authentication system, or server routes.

## Features

- Full-page management and an embeddable, multi-select image picker.
- Multiple image uploads, search, infinite loading, six sorting options, pinning and favorites.
- Folder creation, renaming, and mouse, touch and keyboard reordering.
- Soft deletion, a folder-aware trash view, batch restore and permanent deletion with confirmation.
- Per-instance colors, ESM exports, TypeScript declarations and a separate stylesheet.

## Installation

React and React DOM 18+ are required, as is a modern browser with IntersectionObserver and CSS color-mix() support.

```sh
npm install @moonways/mbox
```

## Full-page manager

```tsx
"use client";

import { MediaLibrary, createRestMediaLibraryApi } from '@moonways/mbox';
import '@moonways/mbox/styles.css';

const api = createRestMediaLibraryApi({
  assetsEndpoint: '/api/merchant/assets',
  assetFileEndpoint: '/api/assets',
});

export function AssetsPage() {
  return <MediaLibrary api={api} />;
}
```

These are the default endpoint paths; implement them in your backend or supply your own adapter. Keep the API instance stable between renders. In Next.js App Router, use a client component for the interactive manager and import the stylesheet in your application.

## Image picker

```tsx
"use client";

import { useState } from 'react';
import {
  MediaLibraryDialog,
  MediaLibraryTrigger,
  createRestMediaLibraryApi,
  type MediaAsset,
} from '@moonways/mbox';
import '@moonways/mbox/styles.css';

const api = createRestMediaLibraryApi();

export function ImagePicker({ onChange }: { onChange: (images: MediaAsset[]) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <MediaLibraryTrigger onClick={() => setOpen(true)} label="Choose images" />
      <MediaLibraryDialog
        open={open}
        title="Select product images"
        onClose={() => setOpen(false)}
        libraryProps={{
          api,
          mode: 'picker',
          confirmLabel: 'Use selected images',
          onChoose: (images) => { onChange(images); setOpen(false); },
        }}
      />
    </>
  );
}
```

Picker mode preserves management functions. `onChoose` receives assets in selection order; the host controls dialog closing and any maximum-selection rule. Use `api.assetUrl(asset)` for the image URL. The component does not create a nested HTML form.

## Component options

| Option | Purpose |
| --- | --- |
| `MediaLibrary.api` | Stable `MediaLibraryApi` implementation |
| `mode` | `manage` (default) or `picker` |
| `canManage` | Hide mutation controls when false; not an authorization boundary |
| `onChoose` / `confirmLabel` | Picker callback and confirmation label |
| `theme` | Instance-level `primaryColor` and `primaryForeground` |
| `MediaLibraryDialog.open` / `onClose` | Controlled dialog visibility |
| `MediaLibraryDialog.libraryProps` | Props forwarded to the inner manager |

Default theme colors are `#5b4cf0` and `#ffffff`. Pass the same theme to the dialog and trigger when customizing both. Labels can be set through documented props; full internationalization is a proposed roadmap item, not a current feature.

## REST integration

The default adapter uses `BASE = /api/merchant/assets` and `FILES = /api/assets`. Implement the following operations in your backend. See the [complete Chinese API reference](./README.md#rest-接口约定) for payloads and response types.

| Method and path | Purpose |
| --- | --- |
| `GET BASE` | List assets, folders, view, sort, search and pagination |
| `POST BASE` | Multipart upload with `files` and optional `folderId` |
| `PATCH BASE/:assetId` | Rename, move, pin, favorite, trash or restore |
| `DELETE BASE/:assetId` | Permanently delete an already trashed image |
| `POST BASE/batch` | Batch trash, restore or permanently delete |
| `POST BASE/folders` | Create a folder |
| `PATCH BASE/folders/:folderId` | Rename or restore a folder |
| `PATCH BASE/folders/reorder` | Persist the entire active folder order |
| `DELETE BASE/folders/:folderId` | Soft-delete a folder; `?permanent=true` permanently deletes a trashed folder |
| `GET FILES/:assetId` | Authorized image content |
| `GET BASE/:assetId/preview` | Authenticated trash preview |

List results include `assets` and `folders`; use `totalItems`, `page` (starting at 1) and `pageSize` together for infinite loading. Sort on the backend before pagination, with a stable ID tie-breaker. The recent and favorites views do not prioritize pinned items. The all-assets and active-folder views do.

A custom `MediaLibraryApi` must implement `list`, `upload`, `createFolder`, `renameFolder`, `updateAsset`, `deleteAsset` and `assetUrl`. Folder ordering, folder trash operations and `batchAssets` are optional. Omit unsupported methods to hide the matching UI controls. Non-2xx REST errors should contain a displayable `error` string.

## Security and trash semantics

The backend must independently authorize assets and folders, validate uploads and enforce file type, size and count limits. Client-side `canManage` and the file picker are not security controls. Use transactions for batch operations and folder deletion/recovery; reject unauthorized or invalid IDs before changing any data.

Track which assets were deleted with a folder so restoring the folder does not restore images deleted earlier. Trash previews must be authenticated and private (`Cache-Control: private, no-store`); never serve deleted images through normal public URLs. For authenticated cross-origin requests, configure CORS, cookies and CSRF protection. Do not put long-lived credentials in image URLs.

See [SECURITY.md](./SECURITY.md) and the [detailed integration reference](./README.md).

## Related project

[`@moonways/meditor`](https://github.com/moonwaystudio/meditor) integrates the mbox image manager into a React rich-text editor. It is a companion project maintained under the same GitHub account, not evidence of independent third-party adoption.

## Development

```sh
npm install
npm run build
npm test
npm pack --dry-run
```

See [CONTRIBUTING.md](./CONTRIBUTING.md) for the contribution workflow and [ROADMAP.md](./ROADMAP.md) for proposed improvements.

## License

[MIT](./LICENSE).

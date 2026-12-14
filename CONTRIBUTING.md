# Contributing to mbox

Thank you for helping improve the React media library.

## Getting started

Use Node.js 22 or 24 and npm. Fork and clone the repository, then run:

```sh
npm install
npm run build
npm test
npm pack --dry-run
```

Build before running tests because the package includes checks of compiled ESM exports. No lockfile is currently committed, so use npm install rather than npm ci until a lockfile is adopted.

## Issues and pull requests

- Search existing issues before opening one. For a bug, include the package version, React version, browser, minimal reproduction and expected vs. actual behavior. Redact credentials, private image URLs and customer data.
- Keep changes focused. Describe the motivation, implementation, tests and any API or compatibility implications.
- Add regression tests for fixes, especially pagination, folder recovery, sorting, form embedding and the REST adapter. Use the existing Vitest tests under src as examples.
- Preserve the public exports and REST contract unless a breaking change is explicitly discussed and documented.
- Run the commands above and update both documentation languages and CHANGELOG.md when behavior changes.
- Do not publish to npm or modify release credentials from a contribution PR. A maintainer reviews and publishes releases separately.

Report suspected security vulnerabilities through the private process in [SECURITY.md](./SECURITY.md), not a public issue.

By contributing, you agree that your contribution may be distributed under the [MIT license](./LICENSE). Only submit code that you have the right to contribute.

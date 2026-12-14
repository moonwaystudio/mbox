# Roadmap

This is a proposed maintenance backlog, not a guarantee of delivery dates. Priorities may change based on actual user feedback and maintainer capacity.

## Near-term maintenance (0.1.x)

- [ ] Verify the CI build, test suite, and npm package contents on supported Node.js versions.
- [ ] Adopt a reviewed npm lockfile and switch CI to reproducible npm ci installs.
- [ ] Expand regression tests for request cancellation, pagination, partial failures, and batch trash/restore.
- [ ] Document the security boundaries of the REST adapter and add integration test cases for authorization-sensitive behavior.
- [ ] Prepare minimal React and Next.js integration examples with a documented mock backend.

## Next minor release (proposed)

- [ ] Improve keyboard navigation, focus management and accessible labels.
- [ ] Investigate configurable localization for visible UI strings.
- [ ] Review React version compatibility and document a tested support matrix.
- [ ] Establish a release checklist with changelog, package contents, tests and dependency review.

Contributions and use cases are welcome through [GitHub issues](https://github.com/moonwaystudio/mbox/issues). See [CONTRIBUTING.md](./CONTRIBUTING.md).

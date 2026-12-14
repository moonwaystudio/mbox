# Security policy

## Scope

mbox is a frontend media manager and REST adapter. It does not provide server-side authentication, storage, authorization or upload validation. Applications integrating mbox must enforce those controls independently.

The repository currently tracks the 0.1.x series. There is no committed long-term support schedule or guaranteed response time.

## Reporting vulnerabilities

Please use GitHub's private vulnerability reporting feature under the repository's Security tab if available:

https://github.com/moonwaystudio/mbox/security

If private reporting is unavailable, open a public issue asking for a private reporting channel without including vulnerability details, credentials, exploit data or private images. Coordinate disclosure with the maintainer before sharing technical details publicly.

A useful private report includes the affected version, environment, reproduction steps, impact, and a proposed fix if available. Never send live secrets or other users' data.

## Integration responsibilities

- Authorize every asset and folder request on the server, including batch and trash operations.
- Validate file types, sizes, counts and content; do not rely on the browser file picker.
- Keep deletion and restore operations transactional, and validate ownership and state before mutation.
- Authenticate trash previews and prevent public access to soft-deleted content.
- Configure CORS, cookie attributes and CSRF protections for authenticated cross-origin requests.
- Avoid long-lived tokens in image URLs and avoid logging credentials.

For the current REST contract, see [README.md](./README.md).

# AGENTS.md

Guidelines for coding agents integrating `@moodymusic/sdk` from official GitHub Releases.

## Integration Pointers
- Release tarball install: `npm install https://github.com/moodymusic-labs/Moody-SDK/releases/download/v1.0.0/moodymusic-sdk-1.0.0.tgz`
- Endpoint & scope contracts: [docs/API_REFERENCE.md](docs/API_REFERENCE.md)
- Developer Portal & key provisioning: `https://labs.moodymusic.xyz`

## Rules
1. Require Node.js >= 18 (`fetch` and `crypto.subtle`) with zero external dependencies.
2. Isolate browser embed usage (`@moodymusic/sdk/player`) from Discord/server byte-stream helpers (`@moodymusic/sdk/voice`).
3. Always send `X-Moody-Api-Key` headers for partner requests (`playback:stream` requires Admin `LABS_PARTNER` approval) and reject automatic `3xx` redirects on audio streams.

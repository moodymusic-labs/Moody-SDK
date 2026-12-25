# AGENTS.md

Guidelines for coding agents working in `@moodymusic/sdk`.

## Architecture Pointers
- Client HTTP wrapper & OAuth helpers: [src/MoodyClient.js](src/MoodyClient.js)
- Voice/Bot audio streaming & FFmpeg EQ helper: [src/MoodyVoiceStream.js](src/MoodyVoiceStream.js)
- Browser Embed IFrame controller: [src/MoodyPlayer.js](src/MoodyPlayer.js)
- Unit tests: [tests/sdk.test.js](tests/sdk.test.js)
- Endpoint & scope contracts: [docs/API_REFERENCE.md](docs/API_REFERENCE.md)

## Rules
1. Keep runtime dependencies zero (`package.json` has zero `dependencies`). Use Node >=18 built-in `fetch` and WebCrypto (`globalThis.crypto.subtle`).
2. Keep root exports browser-compatible; isolate Node/FFmpeg stream helpers cleanly in `MoodyVoiceStream.js`.
3. Never follow automatic redirects on stream downloads (`redirect: 'manual'`), and always scrub/never reference internal provider names in public docs or code.
4. Run `npm test` after every edit and verify all tests pass before committing.

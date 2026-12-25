# Changelog

## v1.1.0 (2026-12-25)

- **TypeScript Support:** Added complete zero-dependency declaration file (`src/index.d.ts`) wired into `package.json` `types` and conditional `exports`.
- **Search v3 Parity (`client.catalog`):** Added `durMinSec`/`durMaxSec`/`yearMin`/`yearMax`/`mood`/`genre`/`seed` filters to `search()`, plus `getSuggestions`, `getTrendingSearches`, `getSearchHistory`, `recordSearchHistory`, `deleteSearchHistoryItem`, `clearSearchHistory`, `getAlbum`, `getTrackSuggestions`, and clean `recordPlay`.
- **Keyset Cursor Pagination:** Added `paginateCursor()` async generator (with duplicate-cursor & `maxPages` guards), `client.history` (`list`/`iterate`), and `client.reviews` (Track & Playlist cursor pagination + review submission).
- **EQ, Discovery & QoE Telemetry:** Added `client.eq.activatePreset()`, `client.discovery` (`nextTracks`, `getDailyMixes`, `getCharts`, `getOEmbed`), and `client.telemetry.reportQoe()` (max 25 events/batch, supporting `app_version`, `country`, `device_class`, `network_type`).
- **OAuth 2.1 & Client Hardening:** Enforced `S256`-only PKCE in `oauth.getAuthorizeUrl()` (`plain` throws `UNSUPPORTED_PKCE_METHOD`), added `timeoutMs` + `AbortSignal` support, `204 No Content` safety, and `requestId`/`retryAfter`/`resetAt` metadata on `MoodyError` and `client.lastRateLimit`.
- **Embed SDK Protocol Fix (`MoodyPlayer`):** Switched from legacy `moody-sdk` to `moody-embed-sdk` so `play`, `pause`, `togglePlay`, `seek` (`positionSec`), `setPreset` (`presetName`), `setSpeed` (`playbackRate`, `preservesPitch`), and `loadEntity` work across `/embed/track/:id`, `/embed/playlist/:id`, and new `/embed/blend/:inviteCode` embeds.
- **Voice / FFmpeg DSP & Reverb Parity (`MoodyVoiceStream`):** Updated `buildFfmpegEqualizerArgs()` to honor modular ON/OFF flags (`dsp_enabled`, `preamp_enabled`, `bass_boost_enabled`, `eq_bands_enabled`, per-band `enabled`) and added clipping-safe gain-compensated `aecho` reverb before the `-1.5dB` `alimiter`. Added optional `signal` passthrough on `openMoodyAudioStream()`.

## v1.0.0 (2026-12-08)

- Initial public release of `@moodymusic/sdk`.
- Added zero-dependency `MoodyClient` covering Catalog, Podcasts, 10-Band EQ Studio, Library, OAuth 2.0 + PKCE (`S256`), `client_credentials`, and Moody Open Access HS256 JWS signing.
- Added `@moodymusic/sdk/voice` (`openMoodyAudioStream`, `getPlayableStream`, `buildFfmpegEqualizerArgs`) for Discord bot and server-side audio streaming with redirect blocking.
- Added `MoodyPlayer` browser Embed DSP IFrame SDK.

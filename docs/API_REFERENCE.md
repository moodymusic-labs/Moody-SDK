# API Reference (`@moodymusic/sdk` v1.1.0)

Base URL: `https://api.moodymusic.xyz/api/v1`

## Scopes

| Scope | Capability | Self-Service on `labs.moodymusic.xyz` |
| :--- | :--- | :---: |
| `catalog:read` | Search v3, Suggestions, Trending, Track/Album details, Lyrics, Artist pages, Genres, Podcasts | Yes |
| `eq:read` | Official 10-band EQ presets & hardware device profiles | Yes |
| `eq:write` | Save, modify & activate custom user EQ curves (`OAuth`) | Yes |
| `library:read` / `library:write` | User likes, playlists, history & reviews (`OAuth`) | Yes |
| `playback:embed` | Interactive Web/Embed IFrame DSP widget (Track, Playlist & Blend) | Yes |
| `playback:stream` | Direct expiring proxy stream URL resolution (`getPlayableStream` / `openMoodyAudioStream`) | Admin-approved `LABS_PARTNER` only |
| `analytics:webhook` | Signed telemetry callbacks | Yes |
| `user-open-access-link` / `user-open-access-unlink` | Open Access identity link (`OAuth`) | Yes |
| `open-access-manage-entitlements` | Partner entitlement updates (`client_credentials` + HS256 JWS) | Yes |

## Headers, Timeouts & Rate Limits

- Send `X-Moody-Api-Key: <key>` on API-key requests.
- Send `Authorization: Bearer <token>` on user OAuth 2.1 / `client_credentials` requests.
- Pass `timeoutMs` on `new MoodyClient({ timeoutMs })` or per `client.request(path, { signal, timeoutMs })`.
- Every response exposes `X-RateLimit-Limit`, `X-RateLimit-Remaining`, `X-RateLimit-Reset`, `Retry-After`, `X-RateLimit-Daily-Limit`, and `X-RateLimit-Daily-Remaining` (captured automatically in `client.lastRateLimit`).
- Errors throw `MoodyError` with `status`, `code`, `details`, `rateLimit`, `requestId`, and `retryAfter`.
- `204 No Content` responses return `null` cleanly without JSON parsing.

## OAuth 2.1 PKCE Security

- `client.oauth.getAuthorizeUrl()` enforces **`code_challenge_method=S256` exclusively** (`plain` throws `MoodyError` with `code: 'UNSUPPORTED_PKCE_METHOD'`).

## Methods

- **`client.catalog`**: `search(q, { type, limit, durMinSec, durMaxSec, yearMin, yearMax, mood, genre, seed })`, `getSuggestions(q, opts)`, `getTrendingSearches(opts)`, `getSearchHistory(opts)`, `recordSearchHistory({ query, selectedEntity })`, `deleteSearchHistoryItem(id)`, `clearSearchHistory()`, `homeFeed(opts)`, `getAlbum(albumId, opts)`, `getTrack(id)`, `getTrackSuggestions(id)`, `getTrackStream(id)`, `getPlayableStream(id)`, `getLyrics(id)`, `getArtist(id)`, `getArtistRadio(id, opts)`, `getGenres()`, `getGenre(slug)`, `recordPlay({ trackId, playedDurationSec, eqPresetUsed })`
- **`client.podcasts`**: `getShow(showId, opts)`
- **`client.eq`**: `listPresets()`, `createPreset(payload)`, `updatePreset(id, payload)`, `deletePreset(id)`, `activatePreset(id)`, `getHardwareProfile(hardwareId)`
- **`client.history`**: `list({ cursor, limit })`, `iterate({ limit, maxPages })`
- **`client.reviews`**: `listTrackReviews(trackId, { cursor, limit })`, `submitTrackReview(trackId, payload)`, `listPlaylistReviews(playlistId, { cursor, limit })`, `submitPlaylistReview(playlistId, payload)`
- **`client.discovery`**: `nextTracks({ seed, limit, eqPresetId, exclude })`, `getDailyMixes({ refresh })`, `getCharts({ limit })`, `getOEmbed({ url, maxwidth, maxheight })`
- **`client.telemetry`**: `reportQoe(events)` (max `25` events per batch; supports `platform`, `host_name`, `app_version`, `country`, `device_class`, `network_type`, `startup_ms`, `stall_ms`, `stall_count`, `played_ms`, `bitrate_kbps`, `error_code`, `cache_status`)
- **`client.library`**: `getLikes()`, `likeTrack(id, payload)`, `unlikeTrack(id)`, `listPlaylists()`, `createPlaylist(payload)`, `getPlaylist(id)`, `addTrackToPlaylist(id, payload)`, `removeTrackFromPlaylist(id, trackId)`
- **`client.oauth`**: `createPkcePair()`, `getAuthorizeUrl(opts)`, `exchangeCode(opts)`, `clientCredentialsToken(opts)`, `userinfo()`
- **`client.openAccess`**: `signJws(payload, secret)`, `registerUser(opts)`, `unlinkUser(opts)`, `getEntitlements(opts)`, `addEntitlements(opts)`, `removeEntitlements(opts)`, `replaceEntitlements(opts)`, `upsertContentGate(opts)`, `listContentGates(opts)`, `checkAccess(opts)`
- **Top-level helpers**: `paginateCursor(fetchPage, { limit, maxPages })`, `createPkcePair()`, `signOpenAccessJws(payload, secret)`
- **`@moodymusic/sdk/player` (`MoodyPlayer`)**: Supports `trackId`, `playlistId`, `blendInviteCode`; emits `source: 'moody-embed-sdk'` commands: `play(trackId)`, `pause()`, `toggle()` (`togglePlay`), `seek(seconds)` (`positionSec`), `setVolume(volume)`, `setEqPreset(preset)` (`setPreset`), `setSpeed(playbackRate, preservesPitch)`, `loadTrack(trackId)`, `loadPlaylist(playlistId)`, `loadBlend(inviteCode)`
- **`@moodymusic/sdk/voice`**: `openMoodyAudioStream(client, trackId, { rangeStart, rangeEnd, signal })`, `buildFfmpegEqualizerArgs(eqPreset)` (honors `dsp_enabled`, `preamp_enabled`, `bass_boost_enabled`, `eq_bands_enabled`, per-band `enabled`, and conservative `aecho` for `reverb_enabled` before `-1.5dB` `alimiter`)

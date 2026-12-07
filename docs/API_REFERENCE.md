# API Reference (`@moodymusic/sdk`)

Base URL: `https://api.moodymusic.xyz/api/v1`

## Scopes

| Scope | Capability | Self-Service on `labs.moodymusic.xyz` |
| :--- | :--- | :---: |
| `catalog:read` | Search, Track details, Lyrics, Artist pages, Genres, Podcasts | Yes |
| `eq:read` | Official 10-band EQ presets & hardware device profiles | Yes |
| `eq:write` | Save & modify custom user EQ curves (`OAuth`) | Yes |
| `library:read` / `library:write` | User likes & playlists (`OAuth`) | Yes |
| `playback:embed` | Interactive Web/Embed IFrame DSP widget | Yes |
| `playback:stream` | Direct expiring proxy stream URL resolution (`getPlayableStream` / `openMoodyAudioStream`) | Admin-approved `LABS_PARTNER` only |
| `analytics:webhook` | Signed telemetry callbacks | Yes |
| `user-open-access-link` / `user-open-access-unlink` | Open Access identity link (`OAuth`) | Yes |
| `open-access-manage-entitlements` | Partner entitlement updates (`client_credentials` + HS256 JWS) | Yes |

## Headers & Rate Limits

- Send `X-Moody-Api-Key: <key>` on API-key requests.
- Send `Authorization: Bearer <token>` on user OAuth 2.0 / `client_credentials` requests.
- Every response exposes `X-RateLimit-Limit`, `X-RateLimit-Remaining`, `X-RateLimit-Daily-Limit`, and `X-RateLimit-Daily-Remaining` (captured automatically in `client.lastRateLimit`).

## Methods

- `client.catalog`: `search(q, opts)`, `homeFeed(opts)`, `getTrack(id)`, `getTrackStream(id)`, `getPlayableStream(id)`, `getLyrics(id)`, `getArtist(id)`, `getArtistRadio(id, opts)`, `getGenres()`, `getGenre(slug)`
- `client.podcasts`: `getShow(showId, opts)`
- `client.eq`: `listPresets()`, `createPreset(payload)`, `updatePreset(id, payload)`, `deletePreset(id)`, `getHardwareProfile(hardwareId)`
- `client.library`: `getLikes()`, `likeTrack(id, payload)`, `unlikeTrack(id)`, `listPlaylists()`, `createPlaylist(payload)`, `getPlaylist(id)`, `addTrackToPlaylist(id, payload)`, `removeTrackFromPlaylist(id, trackId)`
- `client.oauth`: `createPkcePair()`, `getAuthorizeUrl(opts)`, `exchangeCode(opts)`, `clientCredentialsToken(opts)`, `userinfo()`
- `client.openAccess`: `signJws(payload, secret)`, `registerUser(opts)`, `unlinkUser(opts)`, `getEntitlements(opts)`, `addEntitlements(opts)`, `removeEntitlements(opts)`, `replaceEntitlements(opts)`, `upsertContentGate(opts)`, `listContentGates(opts)`, `checkAccess(opts)`
- `@moodymusic/sdk/voice`: `openMoodyAudioStream(client, trackId, opts)`, `buildFfmpegEqualizerArgs(eqPreset)`

# `@moodymusic/sdk`

[![Release v1.0.0](https://raw.githubusercontent.com/moodymusic-labs/.github/main/profile/assets/badge-release-v1.svg)](https://github.com/moodymusic-labs/Moody-SDK/releases/tag/v1.0.0)
[![License: MIT](https://raw.githubusercontent.com/moodymusic-labs/.github/main/profile/assets/badge-license-mit.svg)](LICENSE)

Official zero-dependency ESM JavaScript SDK distribution for **MOODY MUSIC** (`MOODY_MEDIA_CORE`), covering Catalog Search, Lyrics, Artist Discovery, Hardware-Aware 10-Band DSP Equalizer Presets, OAuth 2.0 + PKCE, Bot Voice Audio Streaming (`@moodymusic/sdk/voice`), Interactive Web Embed Control (`MoodyPlayer`), and **Moody Open Access** partner entitlements.

> This repository publishes official release packages (`.tgz`) and documentation. Download versioned bundles from the [Releases](https://github.com/moodymusic-labs/Moody-SDK/releases) page.

---

## Features

- **Zero External Runtime Dependencies:** Runs on Node.js 18+ and modern browsers using native `fetch` and `crypto.subtle`.
- **Catalog & Lyrics API (`MoodyClient.catalog`):** Search songs, artists, albums, playlists, and podcasts (`catalog:read`); read synced lyrics (`moody_sync`) and artist radio queues.
- **10-Band Hardware DSP Equalizer (`MoodyClient.eq`):** List curated presets, create/update/delete user custom curves (`eq:read` / `eq:write`), and query hardware profiles by device ID.
- **Discord Bot & Server Audio Streaming (`@moodymusic/sdk/voice`):** Open authenticated, non-redirecting byte-range streams (`openMoodyAudioStream`) with 15-minute expiring `mm_s_` proxy tokens and FFmpeg 10-band EQ filter synthesis (`buildFfmpegEqualizerArgs`) for `@discordjs/voice`.
- **OAuth 2.0 + PKCE (`S256`) & `client_credentials`:** Built-in PKCE helper (`createPkcePair`) and consent URL generator.
- **Interactive IFrame DSP Player (`MoodyPlayer`):** Mount and control `https://player.moodymusic.xyz/embed/track/:id` and `/embed/playlist/:id` with live EQ switching.
- **Moody Open Access (`MoodyClient.openAccess`):** Privacy-preserving `partner_user_id` linking and HS256 JWS payload signing (`signOpenAccessJws`).

---

## Installation

```bash
npm install @moodymusic/sdk
```

Or download `moodymusic-sdk-1.0.0.tgz` from [GitHub Releases](https://github.com/moodymusic-labs/Moody-SDK/releases/tag/v1.0.0) and install locally:

```bash
npm install ./moodymusic-sdk-1.0.0.tgz
```

---

## Quick Start

### 1. Catalog Search, Track Metadata & 10-Band EQ Presets

```js
import { MoodyClient } from '@moodymusic/sdk';

const moody = new MoodyClient({
  baseUrl: 'https://api.moodymusic.xyz/api/v1',
  apiKey: process.env.MOODY_API_KEY, // mmd_test_... or mmd_live_...
});

const search = await moody.catalog.search('Lambiyaan Si Judaiyaan', { type: 'songs', limit: 10 });
const topTrack = search.songs[0];

const detail = await moody.catalog.getTrack(topTrack.id);
const lyrics = await moody.catalog.getLyrics(topTrack.id);
const presets = await moody.eq.listPresets();

console.log(detail.track.title, lyrics.has_lyrics, presets.official_presets.length);
console.log('Rate limit status:', moody.lastRateLimit);
```

### 2. Discord Bot / Server Audio Streaming (`@moodymusic/sdk/voice`)

> **Partner Requirement (`playback:stream`):** Direct audio stream access requires an Admin-approved `LABS_PARTNER` application via MOODY MUSIC Labs (`https://labs.moodymusic.xyz`). Self-service sandbox keys on `https://labs.moodymusic.xyz` include catalog metadata, synced lyrics, EQ curves, OAuth, and Web embeds.

```js
import { MoodyClient } from '@moodymusic/sdk';
import { openMoodyAudioStream, buildFfmpegEqualizerArgs } from '@moodymusic/sdk/voice';

const moody = new MoodyClient({
  baseUrl: 'https://api.moodymusic.xyz/api/v1',
  apiKey: process.env.MOODY_PARTNER_API_KEY,
});

// Opens an authenticated byte stream (rejects unexpected 3xx redirects)
const { stream, track, contentType, quality, expiresAt } = await openMoodyAudioStream(moody, 'Otl9gukS');

// Optional: Convert a MOODY 10-Band DSP preset into FFmpeg -af arguments
const eqPresets = await moody.eq.listPresets();
const ffmpegArgs = buildFfmpegEqualizerArgs(eqPresets.official_presets[0]);
console.log({ title: track.title, quality, contentType, expiresAt, ffmpegArgs });
```

### 3. OAuth 2.0 Authorization Code + PKCE (`S256`)

```js
import { MoodyClient, createPkcePair } from '@moodymusic/sdk';

const pkce = await createPkcePair();
const moody = new MoodyClient({ baseUrl: 'https://api.moodymusic.xyz/api/v1' });

const authorizeUrl = moody.oauth.getAuthorizeUrl({
  portalOrigin: 'https://player.moodymusic.xyz',
  clientId: 'mmd_cli_your_client_id',
  redirectUri: 'https://yourapp.example/callback',
  scopes: ['catalog:read', 'eq:read', 'eq:write', 'library:read'],
  state: 'csrf_random_state',
  codeChallenge: pkce.codeChallenge,
});
```

### 4. Interactive Web Embed Player (`MoodyPlayer`)

```js
import { MoodyPlayer } from '@moodymusic/sdk/player';

const player = new MoodyPlayer({
  playerOrigin: 'https://player.moodymusic.xyz',
  trackId: 'Otl9gukS',
  eqPreset: 'Deep Bass',
  height: 152,
});

player.on('ready', (info) => console.log('Embed ready:', info));
player.on('state_changed', (state) => console.log('Playing:', state.isPlaying));
player.mount('#moody-embed-slot');

player.setEqPreset('Vocal Clarity');
player.play();
```

---

## Documentation & Security Architecture

- [API Reference (`docs/API_REFERENCE.md`)](docs/API_REFERENCE.md)
- [AI Agent Integration Guide (`AGENTS.md`)](AGENTS.md)
- [Changelog (`CHANGELOG.md`)](CHANGELOG.md)
- [MOODY MUSIC Labs Developer Portal](https://labs.moodymusic.xyz)

All external API responses are branded under `MOODY_MEDIA_CORE`, signing artwork (`mm_a_*`) and expiring stream tokens (`mm_s_*`) with AES-256-GCM.

## License

[MIT](LICENSE)

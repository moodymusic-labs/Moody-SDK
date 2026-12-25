# `@moodymusic/sdk`

[![Node.js CI](https://github.com/moodymusic-labs/Moody-SDK/actions/workflows/ci.yml/badge.svg)](https://github.com/moodymusic-labs/Moody-SDK/actions/workflows/ci.yml)
[![npm version](https://img.shields.io/npm/v/@moodymusic/sdk.svg?color=06b6d4)](https://www.npmjs.com/package/@moodymusic/sdk)
[![License: MIT](https://img.shields.io/badge/License-MIT-7c3aed.svg)](LICENSE)

Official zero-dependency ESM JavaScript & TypeScript SDK for **MOODY MUSIC** (`MOODY_MEDIA_CORE`) — covering Search v3, Catalog & Lyrics, Keyset Cursor History & Reviews, Hardware-Aware 10-Band DSP Equalizer + Reverb, Discovery & QoE Telemetry, OAuth 2.1 + PKCE (`S256`), Bot Voice Audio Streaming (`@moodymusic/sdk/voice`), Interactive Web Embed Control (`MoodyPlayer`), and **Moody Open Access** partner entitlements.

---

## Features

- **Zero External Runtime Dependencies:** Runs cleanly on Node.js 18+ and modern browsers using native `fetch`, `AbortController`, and `crypto.subtle`, with full TypeScript declarations (`src/index.d.ts`).
- **Search v3, Catalog & Lyrics (`MoodyClient.catalog`):** Filter search by duration, year, mood, genre, and seed; live suggestions, trending queries, and search history CRUD; track/album details, synced lyrics, artist radio, and clean `recordPlay`.
- **Keyset Cursor Pagination (`paginateCursor`, `MoodyClient.history`, `MoodyClient.reviews`):** Walk listening history and polymorphic track/playlist reviews cleanly without `OFFSET` drift.
- **10-Band Hardware DSP Equalizer (`MoodyClient.eq`):** List, create, update, delete, and activate presets, and query hardware profiles by device ID.
- **Discovery & QoE Telemetry (`MoodyClient.discovery`, `MoodyClient.telemetry`):** Next-track radio recommendations, Daily Mixes, Charts, oEmbed metadata, and batched QoE reporting (`<= 25` events/batch).
- **Discord Bot & Server Audio Streaming (`@moodymusic/sdk/voice`):** Open authenticated, non-redirecting byte-range streams (`openMoodyAudioStream`) with 15-minute expiring `mm_s_` proxy tokens and FFmpeg filter synthesis (`buildFfmpegEqualizerArgs`) honoring modular ON/OFF toggles, reverb, and the `-1.5dB` brickwall limiter.
- **OAuth 2.1 + PKCE (`S256`-only) & `client_credentials`:** First-class PKCE helper (`createPkcePair`) rejecting insecure `plain` mode.
- **Interactive IFrame DSP Player (`MoodyPlayer`):** Controls `/embed/track/:id`, `/embed/playlist/:id`, and `/embed/blend/:inviteCode` via the `moody-embed-sdk` protocol (including `setSpeed` and `setEqPreset`).
- **Moody Open Access (`MoodyClient.openAccess`):** Privacy-preserving `partner_user_id` linking and HS256 JWS payload signing (`signOpenAccessJws`).

---

## Installation

```bash
npm install @moodymusic/sdk
```

Or install directly from [GitHub Releases](https://github.com/moodymusic-labs/Moody-SDK/releases/tag/v1.1.0):

```bash
npm install https://github.com/moodymusic-labs/Moody-SDK/releases/download/v1.1.0/moodymusic-sdk-1.1.0.tgz
```

---

## Quick Start

### 1. Search v3 Filters, Suggestions & 10-Band EQ Presets

```js
import { MoodyClient } from '@moodymusic/sdk';

const moody = new MoodyClient({
  baseUrl: 'https://api.moodymusic.xyz/api/v1',
  apiKey: process.env.MOODY_API_KEY, // mmd_test_... or mmd_live_...
  timeoutMs: 10000,
});

const search = await moody.catalog.search('Apna Bana Le', {
  type: 'songs',
  limit: 10,
  mood: 'romantic',
  yearMin: 2020,
  durMaxSec: 300,
});
const suggestions = await moody.catalog.getSuggestions('apna', { limit: 6 });
const presets = await moody.eq.listPresets();
console.log(search.songs?.[0]?.title, suggestions, presets.official_presets.length);
```

### 2. Keyset Cursor Pagination & QoE Telemetry

```js
for await (const page of moody.history.iterate({ limit: 25, maxPages: 4 })) {
  console.log(page.items.length, page.has_more);
}

await moody.telemetry.reportQoe([
  {
    platform: 'web',
    app_version: '1.1.0',
    device_class: 'desktop',
    network_type: 'wifi',
    startup_ms: 180,
    played_ms: 60000,
  },
]);
```

### 3. Discord Bot / Server Audio Streaming (`@moodymusic/sdk/voice`)

> **Partner Requirement (`playback:stream`):** Direct audio stream access requires an Admin-approved `LABS_PARTNER` application via MOODY MUSIC Labs (`https://labs.moodymusic.xyz`).

```js
import { MoodyClient } from '@moodymusic/sdk';
import { openMoodyAudioStream, buildFfmpegEqualizerArgs } from '@moodymusic/sdk/voice';

const moody = new MoodyClient({
  baseUrl: 'https://api.moodymusic.xyz/api/v1',
  apiKey: process.env.MOODY_PARTNER_API_KEY,
});

const { stream, track, contentType, quality, expiresAt } = await openMoodyAudioStream(moody, 'Otl9gukS');
const eqPresets = await moody.eq.listPresets();
const ffmpegArgs = buildFfmpegEqualizerArgs(eqPresets.official_presets[0]);
console.log({ title: track.title, quality, contentType, expiresAt, ffmpegArgs });
```

### 4. Interactive Web Embed Player (`MoodyPlayer`)

```js
import { MoodyPlayer } from '@moodymusic/sdk/player';

const player = new MoodyPlayer({
  playerOrigin: 'https://player.moodymusic.xyz',
  trackId: 'Otl9gukS', // or playlistId / blendInviteCode
  eqPreset: 'Deep Bass',
  height: 152,
});

player.on('ready', (info) => console.log('Embed ready:', info));
player.on('state_changed', (state) => console.log('Playing:', state.isPlaying));
player.mount('#moody-embed-slot');

player.setEqPreset('Vocal Clarity');
player.setSpeed(0.85, false);
player.play();
```

### 5. OAuth 2.1 Authorization Code + PKCE (`S256`-only)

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

---

## Documentation & Testing

* [API Reference (`docs/API_REFERENCE.md`)](docs/API_REFERENCE.md)
* [Changelog (`CHANGELOG.md`)](CHANGELOG.md)
* [Developer Portal](https://labs.moodymusic.xyz)

```bash
npm test
```

## License

[MIT](LICENSE)

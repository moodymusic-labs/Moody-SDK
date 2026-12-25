import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MoodyClient,
  MoodyError,
  MoodyPlayer,
  buildFfmpegEqualizerArgs,
  createPkcePair,
  openMoodyAudioStream,
  paginateCursor,
  signOpenAccessJws,
} from '../src/index.js';

test('createPkcePair returns valid S256 verifier and base64url challenge', async () => {
  const pair = await createPkcePair();
  assert.ok(pair.codeVerifier.length >= 43);
  assert.ok(pair.codeChallenge.length >= 43);
  assert.equal(pair.codeChallengeMethod, 'S256');
  assert.notEqual(pair.codeVerifier, pair.codeChallenge);
  assert.equal(/[+/=]/.test(pair.codeVerifier), false);
  assert.equal(/[+/=]/.test(pair.codeChallenge), false);
});

test('MoodyClient sends X-Moody-Api-Key, Bearer token, and captures rate-limit headers', async () => {
  const seen = [];
  const fakeFetch = async (url, init) => {
    seen.push({ url, init });
    return {
      ok: true,
      status: 200,
      headers: new Map([
        ['content-type', 'application/json'],
        ['x-ratelimit-limit', '120'],
        ['x-ratelimit-remaining', '119'],
        ['x-ratelimit-daily-limit', '1000'],
        ['x-ratelimit-daily-remaining', '999'],
      ]),
      json: async () => ({ results: { songs: [{ id: 'abc', title: 'Test Song' }] } }),
    };
  };

  const client = new MoodyClient({
    baseUrl: 'http://localhost:4000/api/v1',
    apiKey: 'mmd_test_12345',
    accessToken: 'oauth_jwt_token',
    fetch: fakeFetch,
  });

  const data = await client.catalog.search('Arijit', { type: 'songs', limit: 5 });
  assert.equal(data.results.songs[0].id, 'abc');
  assert.equal(seen[0].url, 'http://localhost:4000/api/v1/search?q=Arijit&type=songs&limit=5');
  assert.equal(seen[0].init.headers['X-Moody-Api-Key'], 'mmd_test_12345');
  assert.equal(seen[0].init.headers.Authorization, 'Bearer oauth_jwt_token');
  assert.deepEqual(client.lastRateLimit, {
    limit: 120,
    remaining: 119,
    resetAt: null,
    retryAfter: null,
    dailyLimit: 1000,
    dailyRemaining: 999,
  });
});

test('MoodyClient throws MoodyError on non-2xx responses and builds OAuth authorize URL', async () => {
  const fakeFetch = async () => ({
    ok: false,
    status: 429,
    headers: new Map([['content-type', 'application/json']]),
    json: async () => ({ error: 'RATE_LIMIT_EXCEEDED', message: 'Slow down' }),
  });

  const client = new MoodyClient({
    baseUrl: 'http://localhost:4000/api/v1',
    apiKey: 'mmd_test_12345',
    fetch: fakeFetch,
  });

  await assert.rejects(
    () => client.catalog.getGenres(),
    (err) => err instanceof MoodyError && err.status === 429 && err.code === 'RATE_LIMIT_EXCEEDED'
  );

  const authUrl = client.oauth.getAuthorizeUrl({
    portalOrigin: 'http://localhost:5173',
    clientId: 'mmd_client_demo',
    redirectUri: 'http://localhost:3000/cb',
    scopes: ['catalog:read', 'eq:write'],
    state: 'xyz',
    codeChallenge: 'chal123',
  });
  const parsed = new URL(authUrl);
  assert.equal(parsed.pathname, '/oauth/authorize');
  assert.equal(parsed.searchParams.get('client_id'), 'mmd_client_demo');
  assert.equal(parsed.searchParams.get('scope'), 'catalog:read eq:write');
  assert.equal(parsed.searchParams.get('code_challenge_method'), 'S256');
});

test('MoodyPlayer mounts iframe, forwards postMessage commands, and handles embed events', () => {
  const sentMessages = [];
  const windowListeners = new Map();
  const fakeWindow = {
    addEventListener(type, fn) {
      windowListeners.set(type, fn);
    },
    removeEventListener(type) {
      windowListeners.delete(type);
    },
  };
  const fakeIframe = {
    src: '',
    width: '',
    height: '',
    style: {},
    allow: '',
    title: '',
    parentNode: { removeChild() {} },
    contentWindow: {
      postMessage(msg, origin) {
        sentMessages.push({ msg, origin });
      },
    },
  };
  const container = { innerHTML: '', appended: null, appendChild(el) { this.appended = el; } };
  const fakeDoc = {
    createElement() {
      return fakeIframe;
    },
    querySelector() {
      return container;
    },
  };

  const player = new MoodyPlayer({
    playerOrigin: 'http://localhost:5173',
    trackId: 'trk_99',
    eqPreset: 'Deep Bass',
    windowRef: fakeWindow,
    documentRef: fakeDoc,
  });

  const readyEvents = [];
  player.on('ready', (payload) => readyEvents.push(payload));
  player.mount('#slot');

  assert.equal(
    fakeIframe.src,
    'http://localhost:5173/embed/track/trk_99?eq=Deep+Bass'
  );

  player.setEqPreset('Vocal Clarity');
  player.play();
  assert.equal(sentMessages.length, 2);
  assert.deepEqual(sentMessages[0].msg, {
    source: 'moody-embed-sdk',
    action: 'setPreset',
    presetName: 'Vocal Clarity',
    preset: 'Vocal Clarity',
    payload: { presetName: 'Vocal Clarity', preset: 'Vocal Clarity' },
  });
  assert.equal(sentMessages[1].origin, 'http://localhost:5173');

  // Simulate postMessage from iframe
  windowListeners.get('message')({
    origin: 'http://localhost:5173',
    data: { source: 'moody-embed', type: 'ready', payload: { trackId: 'trk_99' } },
  });
  assert.deepEqual(readyEvents, [{ trackId: 'trk_99' }]);

  player.destroy();
  assert.equal(windowListeners.has('message'), false);
});

test('signOpenAccessJws creates verifiable HS256 JWT and client.openAccess signs mutations', async () => {
  const secret = 'mmd_oasig_test_secret_12345';
  const signedToken = await signOpenAccessJws(
    { partner_id: 'mmd_oa_abc', partner_user_id: '0123456789abcdef0123456789abcdef', entitlements: ['oem:eq'] },
    secret
  );
  const parts = signedToken.split('.');
  assert.equal(parts.length, 3);
  const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
  assert.equal(payload.partner_id, 'mmd_oa_abc');

  const seenBodies = [];
  const client = new MoodyClient({
    baseUrl: 'http://localhost:4000/api/v1',
    accessToken: 'cc_token',
    fetch: async (_url, init) => {
      if (init.body) seenBodies.push(JSON.parse(init.body));
      return {
        ok: true,
        status: 200,
        headers: new Map([['content-type', 'application/json']]),
        json: async () => ({ entitlements: ['oem:eq'] }),
      };
    },
  });

  await client.openAccess.addEntitlements({
    partnerId: 'mmd_oa_abc',
    partnerUserId: '0123456789abcdef0123456789abcdef',
    entitlements: ['oem:eq'],
    signingSecret: secret,
  });

  assert.equal(seenBodies[0].partner_id, 'mmd_oa_abc');
  assert.equal(typeof seenBodies[0].jws, 'string');
  assert.equal(seenBodies[0].jws.split('.').length, 3);
});

test('getPlayableStream, openMoodyAudioStream, and buildFfmpegEqualizerArgs prepare bot audio streams safely', async () => {
  const eqArgs = buildFfmpegEqualizerArgs({
    preamp_db: -2,
    bass_boost_db: 5,
    limiter_enabled: true,
    bands: [
      { hz: 32, gain_db: 4, q: 1.414, type: 'lowshelf' },
      { hz: 1000, gain_db: -1.5, q: 1.414, type: 'peaking' },
    ],
  });
  assert.equal(eqArgs[0], '-af');
  assert.ok(eqArgs[1].includes('volume=-2.00dB'));
  assert.ok(eqArgs[1].includes('equalizer=f=1000:t=q:w=1.414:g=-1.50'));
  assert.ok(eqArgs[1].includes('alimiter='));

  const calls = [];
  const client = new MoodyClient({
    baseUrl: 'https://api.moodymusic.xyz/api/v1',
    apiKey: 'mmd_live_partner_bot',
    fetch: async (url, init) => {
      calls.push({ url, init });
      if (url.includes('/tracks/trk_1/play')) {
        return {
          ok: true,
          status: 200,
          headers: new Map([['content-type', 'application/json']]),
          json: async () => ({
            id: 'trk_1',
            stream_url: '/api/v1/stream/proxy?token=mm_s_demo',
            stream_expires_at: '2026-12-08T04:00:00.000Z',
            quality: '320kbps',
          }),
        };
      }
      return {
        ok: true,
        status: 206,
        headers: new Map([
          ['content-type', 'audio/mp4'],
          ['content-length', '1024'],
        ]),
        body: 'FAKE_AUDIO_STREAM',
      };
    },
  });

  const opened = await openMoodyAudioStream(client, 'trk_1', { rangeStart: 0, rangeEnd: 1023 });
  assert.equal(opened.contentType, 'audio/mp4');
  assert.equal(opened.quality, '320kbps');
  assert.equal(calls[1].url, 'https://api.moodymusic.xyz/api/v1/stream/proxy?token=mm_s_demo');
  assert.equal(calls[1].init.headers['X-Moody-Api-Key'], 'mmd_live_partner_bot');
  assert.equal(calls[1].init.headers.Range, 'bytes=0-1023');
  assert.equal(calls[1].init.redirect, 'manual');
});

test('MoodyClient v1.1.0 sends Search v3 filters, suggestions, history CRUD, album, and clean recordPlay', async () => {
  const calls = [];
  const client = new MoodyClient({
    baseUrl: 'https://api.moodymusic.xyz/api/v1',
    apiKey: 'mmd_test_v11',
    accessToken: 'jwt_user',
    fetch: async (url, init) => {
      calls.push({ url, method: init.method || 'GET', body: init.body ? JSON.parse(init.body) : null });
      return {
        ok: true,
        status: 200,
        headers: new Map([['content-type', 'application/json']]),
        json: async () => ({ ok: true }),
      };
    },
  });

  await client.catalog.search('Apna Bana Le', {
    type: 'songs',
    limit: 10,
    durMinSec: 120,
    durMaxSec: 300,
    yearMin: 2020,
    yearMax: 2026,
    mood: 'romantic',
    genre: 'bollywood',
    seed: 'trk_seed',
  });
  const sUrl = new URL(calls[0].url);
  assert.equal(sUrl.searchParams.get('dur_min_sec'), '120');
  assert.equal(sUrl.searchParams.get('dur_max_sec'), '300');
  assert.equal(sUrl.searchParams.get('year_min'), '2020');
  assert.equal(sUrl.searchParams.get('year_max'), '2026');
  assert.equal(sUrl.searchParams.get('mood'), 'romantic');
  assert.equal(sUrl.searchParams.get('genre'), 'bollywood');
  assert.equal(sUrl.searchParams.get('seed'), 'trk_seed');

  await client.catalog.getSuggestions('apna', { limit: 6 });
  assert.equal(calls[1].url, 'https://api.moodymusic.xyz/api/v1/search/suggestions?q=apna&limit=6');
  await client.catalog.getTrendingSearches({ limit: 8 });
  assert.equal(calls[2].url, 'https://api.moodymusic.xyz/api/v1/search/trending?limit=8');
  await client.catalog.getSearchHistory({ limit: 12 });
  assert.equal(calls[3].url, 'https://api.moodymusic.xyz/api/v1/search/history?limit=12');
  await client.catalog.recordSearchHistory({ query: 'Kesariya', selectedEntity: { id: 't1', type: 'song' } });
  assert.equal(calls[4].method, 'POST');
  assert.deepEqual(calls[4].body, { query: 'Kesariya', selected_entity: { id: 't1', type: 'song' } });
  await client.catalog.deleteSearchHistoryItem('42');
  assert.equal(calls[5].method, 'DELETE');
  assert.equal(calls[5].url, 'https://api.moodymusic.xyz/api/v1/search/history/42');
  await client.catalog.clearSearchHistory();
  assert.equal(calls[6].method, 'DELETE');
  assert.equal(calls[6].url, 'https://api.moodymusic.xyz/api/v1/search/history');
  await client.catalog.getAlbum('alb_1', { fallbackTitle: 'Bhediya' });
  assert.equal(calls[7].url, 'https://api.moodymusic.xyz/api/v1/albums/alb_1?fallback_title=Bhediya');
  await client.catalog.getTrackSuggestions('trk_1');
  assert.equal(calls[8].url, 'https://api.moodymusic.xyz/api/v1/songs/trk_1/suggestions');
  await client.catalog.recordPlay({ trackId: 'trk_1', playedDurationSec: 45, eqPresetUsed: null });
  assert.equal(calls[9].method, 'POST');
  assert.equal(calls[9].url, 'https://api.moodymusic.xyz/api/v1/analytics/play');
  assert.deepEqual(calls[9].body, { track_id: 'trk_1', played_duration_sec: 45, eq_preset_used: null });
  assert.equal('saavn_id' in calls[9].body, false);
});

test('paginateCursor, history, reviews, eq.activatePreset, discovery, and telemetry.reportQoe work end-to-end', async () => {
  const pages = [
    { items: [{ id: 1 }], next_cursor: 'c1', has_more: true },
    { items: [{ id: 2 }], next_cursor: 'c2', has_more: true },
    { items: [{ id: 3 }], next_cursor: 'c2', has_more: true }, // duplicate cursor must terminate
  ];
  let pageIdx = 0;
  const collected = [];
  for await (const page of paginateCursor(async () => pages[pageIdx++], { limit: 1, maxPages: 10 })) {
    collected.push(page.items[0].id);
  }
  assert.deepEqual(collected, [1, 2, 3]);

  let maxPageCount = 0;
  for await (const _p of paginateCursor(
    async () => ({ items: [{ id: 9 }], next_cursor: `cur_${Math.random()}`, has_more: true }),
    { maxPages: 2 }
  )) {
    maxPageCount += 1;
  }
  assert.equal(maxPageCount, 2);

  const calls = [];
  const client = new MoodyClient({
    baseUrl: 'https://api.moodymusic.xyz/api/v1',
    accessToken: 'jwt_user',
    fetch: async (url, init) => {
      calls.push({ url, method: init.method || 'GET', body: init.body ? JSON.parse(init.body) : null });
      return {
        ok: true,
        status: 200,
        headers: new Map([['content-type', 'application/json']]),
        json: async () => ({ items: [{ id: 1 }], next_cursor: null, has_more: false }),
      };
    },
  });

  await client.history.list({ cursor: 'abc', limit: 20 });
  assert.equal(calls[0].url, 'https://api.moodymusic.xyz/api/v1/history?cursor=abc&limit=20');
  const histPages = [];
  for await (const p of client.history.iterate({ limit: 5, maxPages: 3 })) histPages.push(p);
  assert.equal(histPages.length, 1);

  await client.reviews.listTrackReviews('trk_9', { cursor: 'r1', limit: 10 });
  assert.equal(calls[2].url, 'https://api.moodymusic.xyz/api/v1/tracks/trk_9/reviews?cursor=r1&limit=10');
  await client.reviews.submitTrackReview('trk_9', { rating: 5, headline: 'Punchy', body: 'Clean sub-bass' });
  assert.equal(calls[3].method, 'POST');
  await client.reviews.listPlaylistReviews('pl_2', { cursor: 'p1', limit: 15 });
  assert.equal(calls[4].url, 'https://api.moodymusic.xyz/api/v1/playlists/pl_2/reviews?cursor=p1&limit=15');
  await client.reviews.submitPlaylistReview('pl_2', { rating: 4, body: 'Great flow' });
  assert.equal(calls[5].method, 'POST');

  await client.eq.activatePreset('preset_uuid_1');
  assert.equal(calls[6].method, 'POST');
  assert.equal(calls[6].url, 'https://api.moodymusic.xyz/api/v1/eq/presets/preset_uuid_1/activate');

  await client.discovery.nextTracks({ seed: 'trk_1', limit: 12, exclude: ['trk_2', 'trk_3'] });
  assert.equal(
    calls[7].url,
    'https://api.moodymusic.xyz/api/v1/recommendations/next?seed=trk_1&limit=12&exclude=trk_2%2Ctrk_3'
  );
  await client.discovery.getDailyMixes();
  assert.equal(calls[8].url, 'https://api.moodymusic.xyz/api/v1/daily-mixes');
  await client.discovery.getCharts({ limit: 10 });
  assert.equal(calls[9].url, 'https://api.moodymusic.xyz/api/v1/charts?limit=10');
  await client.discovery.getOEmbed({ url: 'https://player.moodymusic.xyz/track/trk_1', maxwidth: 480 });
  assert.equal(
    calls[10].url,
    'https://api.moodymusic.xyz/api/v1/oembed?url=https%3A%2F%2Fplayer.moodymusic.xyz%2Ftrack%2Ftrk_1&maxwidth=480'
  );

  await client.telemetry.reportQoe([
    {
      platform: 'web',
      app_version: '1.1.0',
      device_class: 'desktop',
      network_type: 'wifi',
      startup_ms: 180,
      played_ms: 60000,
    },
  ]);
  assert.equal(calls[11].method, 'POST');
  assert.equal(calls[11].url, 'https://api.moodymusic.xyz/api/v1/telemetry/qoe');
  assert.equal(calls[11].body.events[0].network_type, 'wifi');

  await assert.rejects(
    () => client.telemetry.reportQoe(Array.from({ length: 26 }, () => ({ platform: 'web' }))),
    (err) => err instanceof MoodyError && err.code === 'QOE_BATCH_TOO_LARGE'
  );
});

test('MoodyClient enforces S256-only PKCE, handles 204, captures retry/request headers, and supports timeoutMs', async () => {
  const client = new MoodyClient({
    baseUrl: 'https://api.moodymusic.xyz/api/v1',
    fetch: async (_url, init) => {
      if (init.signal) {
        return new Promise((_resolve, reject) => {
          init.signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')));
        });
      }
      return { ok: true, status: 204, headers: new Map() };
    },
  });

  assert.throws(
    () =>
      client.oauth.getAuthorizeUrl({
        clientId: 'mmd_cli_1',
        redirectUri: 'https://app.example/cb',
        codeChallenge: 'challenge_value_with_at_least_32_characters',
        codeChallengeMethod: 'plain',
      }),
    (err) => err instanceof MoodyError && err.code === 'UNSUPPORTED_PKCE_METHOD'
  );

  const noContentClient = new MoodyClient({
    baseUrl: 'https://api.moodymusic.xyz/api/v1',
    fetch: async () => ({
      ok: true,
      status: 204,
      headers: new Map([
        ['x-ratelimit-limit', '60'],
        ['x-ratelimit-remaining', '58'],
        ['x-ratelimit-reset', '1798200000'],
      ]),
      json: async () => {
        throw new Error('Should not parse JSON on 204');
      },
    }),
  });
  const emptyRes = await noContentClient.request('/noop');
  assert.equal(emptyRes, null);
  assert.equal(noContentClient.lastRateLimit.resetAt, 1798200000);

  const errClient = new MoodyClient({
    baseUrl: 'https://api.moodymusic.xyz/api/v1',
    fetch: async () => ({
      ok: false,
      status: 429,
      headers: new Map([
        ['content-type', 'application/json'],
        ['retry-after', '18'],
        ['x-request-id', 'req-xyz-123'],
        ['x-ratelimit-limit', '60'],
        ['x-ratelimit-remaining', '0'],
      ]),
      json: async () => ({ error: 'LABS_RATE_LIMIT_EXCEEDED', message: 'Slow down' }),
    }),
  });
  await assert.rejects(
    () => errClient.catalog.getGenres(),
    (err) =>
      err instanceof MoodyError &&
      err.retryAfter === 18 &&
      err.requestId === 'req-xyz-123' &&
      err.rateLimit?.retryAfter === 18
  );

  await assert.rejects(
    () => client.request('/slow', { timeoutMs: 15 }),
    (err) => err?.name === 'AbortError'
  );
});

test('MoodyPlayer supports blendInviteCode, setSpeed, togglePlay, seek, loadPlaylist, and loadBlend', () => {
  const sent = [];
  const fakeWindow = { addEventListener() {}, removeEventListener() {} };
  const fakeIframe = {
    src: '',
    width: '',
    height: '',
    style: {},
    allow: '',
    title: '',
    parentNode: { removeChild() {} },
    contentWindow: {
      postMessage(msg, origin) {
        sent.push({ msg, origin });
      },
    },
  };
  const container = { innerHTML: '', appendChild() {} };
  const fakeDoc = { createElement: () => fakeIframe, querySelector: () => container };

  const player = new MoodyPlayer({
    playerOrigin: 'https://player.moodymusic.xyz',
    blendInviteCode: 'BLD-777',
    windowRef: fakeWindow,
    documentRef: fakeDoc,
  });
  player.mount('#slot');
  assert.equal(fakeIframe.src, 'https://player.moodymusic.xyz/embed/blend/BLD-777');

  player.toggle();
  player.seek(42);
  player.setSpeed(0.8, false);
  player.setVolume(1.5);
  player.loadPlaylist('pl_9');
  player.loadBlend('BLD-888');

  assert.equal(sent[0].msg.action, 'togglePlay');
  assert.equal(sent[0].msg.source, 'moody-embed-sdk');
  assert.equal(sent[1].msg.positionSec, 42);
  assert.equal(sent[2].msg.action, 'setSpeed');
  assert.equal(sent[2].msg.playbackRate, 0.8);
  assert.equal(sent[2].msg.preservesPitch, false);
  assert.equal(sent[3].msg.volume, 1);
  assert.equal(sent[4].msg.action, 'loadEntity');
  assert.equal(sent[4].msg.playlistId, 'pl_9');
  assert.equal(sent[5].msg.inviteCode, 'BLD-888');
  player.destroy();
});

test('buildFfmpegEqualizerArgs respects Migration 022 modular toggles and Migration 021 reverb', () => {
  assert.deepEqual(
    buildFfmpegEqualizerArgs({
      dsp_enabled: false,
      preamp_db: 6,
      bass_boost_db: 10,
      reverb_enabled: true,
      reverb_mix: 50,
    }),
    []
  );

  const partial = buildFfmpegEqualizerArgs({
    dsp_enabled: true,
    preamp_enabled: false,
    preamp_db: 8,
    bass_boost_enabled: false,
    bass_boost_db: 12,
    eq_bands_enabled: true,
    limiter_enabled: true,
    bands: [
      { hz: 64, gain_db: 6, q: 1.414, enabled: false },
      { hz: 2000, gain_db: 3, q: 1.414, enabled: true },
    ],
  });
  assert.equal(partial[0], '-af');
  assert.equal(partial[1].includes('volume='), false);
  assert.equal(partial[1].includes('lowshelf=f=60'), false);
  assert.equal(partial[1].includes('equalizer=f=64'), false);
  assert.ok(partial[1].includes('equalizer=f=2000:t=q:w=1.414:g=3.00'));
  assert.ok(partial[1].includes('alimiter='));

  const withReverb = buildFfmpegEqualizerArgs({
    dsp_enabled: true,
    reverb_enabled: true,
    reverb_preset: 'hall',
    reverb_mix: 60,
    reverb_decay: 4.5,
    reverb_pre_delay_ms: 25,
    limiter_enabled: true,
  });
  assert.ok(withReverb[1].includes('aecho='));
  assert.ok(withReverb[1].includes('alimiter=limit=0.841395:attack=5:release=50:level=0'));
  assert.ok(withReverb[1].indexOf('aecho=') < withReverb[1].indexOf('alimiter='));

  // Malformed/NaN/null band inputs must never emit invalid FFmpeg syntax
  const sanitized = buildFfmpegEqualizerArgs({
    preamp_db: NaN,
    bass_boost_db: Infinity,
    bands: [
      null,
      { hz: Infinity, gain_db: 5 },
      { hz: 25000, gain_db: 5 },
      { hz: 1000, gain_db: NaN, q: NaN },
      { hz: 500, gain_db: 2, q: 1.414 },
    ],
  });
  assert.equal(sanitized[1].includes('NaN'), false);
  assert.equal(sanitized[1].includes('Infinity'), false);
  assert.ok(sanitized[1].includes('equalizer=f=500:t=q:w=1.414:g=2.00'));
});

test('getPlayableStream never leaks API credentials to external stream origins', async () => {
  const client = new MoodyClient({
    baseUrl: 'https://api.moodymusic.xyz/api/v1',
    apiKey: 'mmd_live_secret',
    accessToken: 'oauth_secret',
    fetch: async () => ({
      ok: true,
      status: 200,
      headers: new Map([['content-type', 'application/json']]),
      json: async () => ({
        id: 'trk_ext',
        stream_url: 'https://cdn.example.com/audio.m4a',
      }),
    }),
  });
  const ext = await client.catalog.getPlayableStream('trk_ext');
  assert.deepEqual(ext.headers, {});
});

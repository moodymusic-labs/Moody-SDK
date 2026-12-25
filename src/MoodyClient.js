function getSubtleCrypto() {
  if (!globalThis.crypto || !globalThis.crypto.subtle) {
    throw new Error('WebCrypto API (globalThis.crypto.subtle) is required for PKCE.');
  }
  return globalThis.crypto;
}

function toBase64Url(bytes) {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  const b64 =
    typeof btoa === 'function'
      ? btoa(binary)
      : globalThis.Buffer
        ? globalThis.Buffer.from(bytes).toString('base64')
        : (() => {
            throw new Error('Base64 encoding requires btoa() or Node.js Buffer.');
          })();
  return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

export async function createPkcePair() {
  const cryptoApi = getSubtleCrypto();
  const randomBytes = new Uint8Array(32);
  cryptoApi.getRandomValues(randomBytes);
  const codeVerifier = toBase64Url(randomBytes);

  const encoder = new TextEncoder();
  const digest = await cryptoApi.subtle.digest('SHA-256', encoder.encode(codeVerifier));
  const codeChallenge = toBase64Url(new Uint8Array(digest));

  return {
    codeVerifier,
    codeChallenge,
    codeChallengeMethod: 'S256',
  };
}

export async function signOpenAccessJws(payload, signingSecret) {
  const cryptoApi = getSubtleCrypto();
  const encoder = new TextEncoder();
  const headerB64 = toBase64Url(encoder.encode(JSON.stringify({ alg: 'HS256', typ: 'JWT' })));
  const body = {
    ...payload,
    iat: Math.floor(Date.now() / 1000),
    exp: Math.floor(Date.now() / 1000) + 300,
  };
  const payloadB64 = toBase64Url(encoder.encode(JSON.stringify(body)));
  const signingInput = `${headerB64}.${payloadB64}`;

  const key = await cryptoApi.subtle.importKey(
    'raw',
    encoder.encode(String(signingSecret || '')),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sigBuffer = await cryptoApi.subtle.sign('HMAC', key, encoder.encode(signingInput));
  return `${signingInput}.${toBase64Url(new Uint8Array(sigBuffer))}`;
}

export async function* paginateCursor(fetchPage, { limit = undefined, maxPages = 100 } = {}) {
  let cursor = undefined;
  let prevCursor = null;
  let pageCount = 0;

  while (pageCount < maxPages) {
    const page = await fetchPage({ cursor, limit });
    yield page;
    pageCount += 1;

    const nextCursor = page?.next_cursor ?? null;
    if (!page?.has_more || !nextCursor || nextCursor === prevCursor) {
      break;
    }
    prevCursor = nextCursor;
    cursor = nextCursor;
  }
}

export class MoodyError extends Error {
  constructor(
    message,
    {
      status = 500,
      code = 'MOODY_API_ERROR',
      details = null,
      rateLimit = null,
      requestId = null,
      retryAfter = null,
    } = {}
  ) {
    super(message);
    this.name = 'MoodyError';
    this.status = status;
    this.code = code;
    this.details = details;
    this.rateLimit = rateLimit;
    this.requestId = requestId;
    this.retryAfter = retryAfter;
  }
}

export class MoodyClient {
  constructor({
    baseUrl = 'https://api.moodymusic.xyz/api/v1',
    apiKey = null,
    accessToken = null,
    timeoutMs = null,
    fetch: customFetch = null,
  } = {}) {
    this.baseUrl = String(baseUrl || '').replace(/\/+$/, '');
    this.apiKey = apiKey || null;
    this.accessToken = accessToken || null;
    this.timeoutMs = timeoutMs != null ? Number(timeoutMs) : null;
    this.fetchImpl = customFetch || globalThis.fetch;
    if (typeof this.fetchImpl !== 'function') {
      throw new Error('A global or custom fetch implementation is required.');
    }
    this.lastRateLimit = null;

    this.catalog = {
      search: (q, opts = {}) =>
        this.request('/search', {
          query: {
            q,
            type: opts.type,
            limit: opts.limit,
            dur_min_sec: opts.durMinSec ?? opts.dur_min_sec,
            dur_max_sec: opts.durMaxSec ?? opts.dur_max_sec,
            year_min: opts.yearMin ?? opts.year_min,
            year_max: opts.yearMax ?? opts.year_max,
            mood: opts.mood,
            genre: opts.genre,
            seed: opts.seed,
          },
        }),
      getSuggestions: (q, opts = {}) =>
        this.request('/search/suggestions', {
          query: { q, limit: opts.limit },
        }),
      getTrendingSearches: (opts = {}) =>
        this.request('/search/trending', {
          query: { limit: opts.limit },
        }),
      getSearchHistory: (opts = {}) =>
        this.request('/search/history', {
          query: { limit: opts.limit },
        }),
      recordSearchHistory: ({ query, selectedEntity = null } = {}) =>
        this.request('/search/history', {
          method: 'POST',
          body: { query, selected_entity: selectedEntity },
        }),
      deleteSearchHistoryItem: (id) =>
        this.request(`/search/history/${encodeURIComponent(id)}`, {
          method: 'DELETE',
        }),
      clearSearchHistory: () =>
        this.request('/search/history', {
          method: 'DELETE',
        }),
      homeFeed: (opts = {}) =>
        this.request('/home/feed', {
          query: { lang: opts.lang },
        }),
      getAlbum: (albumId, opts = {}) =>
        this.request(`/albums/${encodeURIComponent(albumId)}`, {
          query: { fallback_title: opts.fallbackTitle ?? opts.fallback_title },
        }),
      getTrack: (trackId) =>
        this.request(`/songs/${encodeURIComponent(trackId)}/detail`),
      getTrackSuggestions: (trackId) =>
        this.request(`/songs/${encodeURIComponent(trackId)}/suggestions`),
      recordPlay: ({ trackId, playedDurationSec, eqPresetUsed = null } = {}) =>
        this.request('/analytics/play', {
          method: 'POST',
          body: {
            track_id: trackId,
            played_duration_sec: Math.max(0, Math.round(Number(playedDurationSec || 0))),
            eq_preset_used: eqPresetUsed ?? null,
          },
        }),
      getTrackStream: (trackId) =>
        this.request(`/tracks/${encodeURIComponent(trackId)}/play`),
      getPlayableStream: async (trackId) => {
        const meta = await this.request(`/tracks/${encodeURIComponent(trackId)}/play`);
        const rawUrl = String(meta?.stream_url || '');
        if (!rawUrl) {
          throw new MoodyError('Track has no playable stream URL.', {
            status: 502,
            code: 'STREAM_UNAVAILABLE',
          });
        }
        const apiOrigin = new URL(this.baseUrl).origin;
        const streamUrl = rawUrl.startsWith('/') ? `${apiOrigin}${rawUrl}` : rawUrl;
        const parsedStream = new URL(streamUrl);
        const isLocalDev =
          parsedStream.protocol === 'http:' &&
          (parsedStream.hostname === 'localhost' || parsedStream.hostname === '127.0.0.1');
        if (parsedStream.protocol !== 'https:' && !isLocalDev) {
          throw new MoodyError('Stream URL must use HTTPS.', {
            status: 502,
            code: 'INSECURE_STREAM_URL',
          });
        }
        const headers = {};
        // Only attach credentials to the configured API origin (never leak secrets to external CDNs)
        if (parsedStream.origin === apiOrigin) {
          if (this.apiKey) headers['X-Moody-Api-Key'] = this.apiKey;
          if (this.accessToken) headers.Authorization = `Bearer ${this.accessToken}`;
        }
        return {
          track: meta,
          streamUrl: parsedStream.toString(),
          headers,
          expiresAt: meta.stream_expires_at || null,
          quality: meta.quality || '160kbps',
        };
      },
      getLyrics: (trackId) =>
        this.request(`/songs/${encodeURIComponent(trackId)}/lyrics`),
      getArtist: (artistId) =>
        this.request(`/artists/${encodeURIComponent(artistId)}`),
      getArtistRadio: (artistId, opts = {}) =>
        this.request(`/artists/${encodeURIComponent(artistId)}/radio`, {
          query: { limit: opts.limit },
        }),
      getGenres: () => this.request('/browse/genres'),
      getGenre: (slug) =>
        this.request(`/browse/genres/${encodeURIComponent(slug)}`),
    };

    this.podcasts = {
      getShow: (showId, opts = {}) =>
        this.request(`/podcasts/shows/${encodeURIComponent(showId)}`, {
          query: { sort: opts.sort, page: opts.page },
        }),
    };

    this.eq = {
      listPresets: () => this.request('/eq/presets'),
      createPreset: (payload) =>
        this.request('/eq/presets', { method: 'POST', body: payload }),
      updatePreset: (presetId, payload) =>
        this.request(`/eq/presets/${encodeURIComponent(presetId)}`, {
          method: 'PATCH',
          body: payload,
        }),
      deletePreset: (presetId) =>
        this.request(`/eq/presets/${encodeURIComponent(presetId)}`, {
          method: 'DELETE',
        }),
      activatePreset: (presetId) =>
        this.request(`/eq/presets/${encodeURIComponent(presetId)}/activate`, {
          method: 'POST',
        }),
      getHardwareProfile: (hardwareId) =>
        this.request(`/eq/hardware/${encodeURIComponent(hardwareId)}`),
    };

    this.history = {
      list: ({ cursor = undefined, limit = undefined } = {}) =>
        this.request('/history', {
          query: { cursor, limit },
        }),
      iterate: ({ limit = undefined, maxPages = 100 } = {}) =>
        paginateCursor(({ cursor, limit: lim }) => this.history.list({ cursor, limit: lim }), {
          limit,
          maxPages,
        }),
    };

    this.reviews = {
      listTrackReviews: (trackId, { cursor = undefined, limit = undefined } = {}) =>
        this.request(`/tracks/${encodeURIComponent(trackId)}/reviews`, {
          query: { cursor, limit },
        }),
      submitTrackReview: (trackId, payload) =>
        this.request(`/tracks/${encodeURIComponent(trackId)}/reviews`, {
          method: 'POST',
          body: payload,
        }),
      listPlaylistReviews: (playlistId, { cursor = undefined, limit = undefined } = {}) =>
        this.request(`/playlists/${encodeURIComponent(playlistId)}/reviews`, {
          query: { cursor, limit },
        }),
      submitPlaylistReview: (playlistId, payload) =>
        this.request(`/playlists/${encodeURIComponent(playlistId)}/reviews`, {
          method: 'POST',
          body: payload,
        }),
    };

    this.discovery = {
      nextTracks: ({ seed = undefined, limit = undefined, eqPresetId = undefined, exclude = undefined } = {}) =>
        this.request('/recommendations/next', {
          query: {
            seed,
            limit,
            eq_preset_id: eqPresetId,
            exclude: Array.isArray(exclude) ? exclude.filter(Boolean).join(',') : exclude,
          },
        }),
      getDailyMixes: (opts = {}) =>
        this.request('/daily-mixes', {
          query: { refresh: opts.refresh ? '1' : undefined },
        }),
      getCharts: (opts = {}) =>
        this.request('/charts', {
          query: { limit: opts.limit },
        }),
      getOEmbed: ({ url, maxwidth = undefined, maxheight = undefined } = {}) =>
        this.request('/oembed', {
          query: { url, maxwidth, maxheight },
        }),
    };

    this.telemetry = {
      reportQoe: async (events = []) => {
        if (!Array.isArray(events) || events.length === 0) {
          throw new MoodyError('events must be a non-empty array.', {
            status: 400,
            code: 'INVALID_QOE_BATCH',
          });
        }
        if (events.length > 25) {
          throw new MoodyError('QoE telemetry batch cannot exceed 25 events per request.', {
            status: 400,
            code: 'QOE_BATCH_TOO_LARGE',
          });
        }
        return this.request('/telemetry/qoe', {
          method: 'POST',
          body: { events },
        });
      },
    };

    this.library = {
      getLikes: () => this.request('/likes'),
      likeTrack: (trackId, payload = {}) =>
        this.request(`/likes/${encodeURIComponent(trackId)}`, {
          method: 'POST',
          body: payload,
        }),
      unlikeTrack: (trackId) =>
        this.request(`/likes/${encodeURIComponent(trackId)}`, {
          method: 'DELETE',
        }),
      listPlaylists: () => this.request('/playlists'),
      createPlaylist: (payload) =>
        this.request('/playlists', { method: 'POST', body: payload }),
      getPlaylist: (playlistId) =>
        this.request(`/playlists/${encodeURIComponent(playlistId)}`),
      addTrackToPlaylist: (playlistId, payload) =>
        this.request(`/playlists/${encodeURIComponent(playlistId)}/tracks`, {
          method: 'POST',
          body: payload,
        }),
      removeTrackFromPlaylist: (playlistId, trackId) =>
        this.request(
          `/playlists/${encodeURIComponent(playlistId)}/tracks/${encodeURIComponent(trackId)}`,
          { method: 'DELETE' }
        ),
    };

    this.oauth = {
      createPkcePair,
      getAuthorizeUrl: ({
        portalOrigin = 'https://player.moodymusic.xyz',
        clientId,
        redirectUri,
        scopes = ['catalog:read'],
        state = '',
        codeChallenge = '',
        codeChallengeMethod = 'S256',
      }) => {
        const base = String(portalOrigin || '').replace(/\/+$/, '');
        const url = new URL(`${base}/oauth/authorize`);
        url.searchParams.set('client_id', clientId);
        url.searchParams.set('redirect_uri', redirectUri);
        url.searchParams.set('response_type', 'code');
        url.searchParams.set(
          'scope',
          Array.isArray(scopes) ? scopes.join(' ') : String(scopes || 'catalog:read')
        );
        if (state) url.searchParams.set('state', state);
        if (codeChallenge) {
          const method = String(codeChallengeMethod || 'S256').toUpperCase();
          if (method !== 'S256') {
            throw new MoodyError('Only PKCE code_challenge_method=S256 is supported.', {
              status: 400,
              code: 'UNSUPPORTED_PKCE_METHOD',
            });
          }
          url.searchParams.set('code_challenge', codeChallenge);
          url.searchParams.set('code_challenge_method', 'S256');
        }
        return url.toString();
      },
      exchangeCode: async ({
        clientId,
        clientSecret = undefined,
        code,
        redirectUri,
        codeVerifier = undefined,
      }) => {
        const tokenData = await this.request('/oauth/token', {
          method: 'POST',
          body: {
            grant_type: 'authorization_code',
            client_id: clientId,
            client_secret: clientSecret,
            code,
            redirect_uri: redirectUri,
            code_verifier: codeVerifier,
          },
        });
        if (tokenData?.access_token) {
          this.setAccessToken(tokenData.access_token);
        }
        return tokenData;
      },
      clientCredentialsToken: async ({
        clientId,
        clientSecret,
        scopes = ['catalog:read'],
      }) => {
        const tokenData = await this.request('/oauth/token', {
          method: 'POST',
          body: {
            grant_type: 'client_credentials',
            client_id: clientId,
            client_secret: clientSecret,
            scope: Array.isArray(scopes) ? scopes.join(' ') : String(scopes),
          },
        });
        if (tokenData?.access_token) {
          this.setAccessToken(tokenData.access_token);
        }
        return tokenData;
      },
      userinfo: () => this.request('/oauth/userinfo'),
    };

    this.openAccess = {
      signJws: signOpenAccessJws,
      registerUser: async ({ partnerId, partnerUserId, entitlements = [], signingSecret = null }) => {
        const raw = {
          partner_id: partnerId,
          partner_user_id: partnerUserId,
          entitlements,
        };
        const body = signingSecret
          ? { partner_id: partnerId, jws: await signOpenAccessJws(raw, signingSecret) }
          : raw;
        return this.request('/open-access/register-user', { method: 'POST', body });
      },
      unlinkUser: async ({ partnerId, partnerUserId = undefined, signingSecret = null }) => {
        const raw = { partner_id: partnerId, partner_user_id: partnerUserId };
        const body = signingSecret
          ? { partner_id: partnerId, jws: await signOpenAccessJws(raw, signingSecret) }
          : raw;
        return this.request('/open-access/unlink', { method: 'POST', body });
      },
      getEntitlements: ({ partnerId, partnerUserId }) =>
        this.request('/open-access/entitlements', {
          query: { partner_id: partnerId, partner_user_id: partnerUserId },
        }),
      addEntitlements: async ({ partnerId, partnerUserId, entitlements = [], signingSecret = null }) => {
        const raw = { partner_id: partnerId, partner_user_id: partnerUserId, entitlements };
        const body = signingSecret
          ? { partner_id: partnerId, jws: await signOpenAccessJws(raw, signingSecret) }
          : raw;
        return this.request('/open-access/add-entitlements', { method: 'POST', body });
      },
      removeEntitlements: async ({ partnerId, partnerUserId, entitlements = [], signingSecret = null }) => {
        const raw = { partner_id: partnerId, partner_user_id: partnerUserId, entitlements };
        const body = signingSecret
          ? { partner_id: partnerId, jws: await signOpenAccessJws(raw, signingSecret) }
          : raw;
        return this.request('/open-access/remove-entitlements', { method: 'POST', body });
      },
      replaceEntitlements: async ({ partnerId, partnerUserId, entitlements = [], signingSecret = null }) => {
        const raw = { partner_id: partnerId, partner_user_id: partnerUserId, entitlements };
        const body = signingSecret
          ? { partner_id: partnerId, jws: await signOpenAccessJws(raw, signingSecret) }
          : raw;
        return this.request('/open-access/replace-entitlements', { method: 'POST', body });
      },
      upsertContentGate: ({ partnerId, resourceType, resourceId, title = '', requiredEntitlements }) =>
        this.request('/open-access/content-gates', {
          method: 'PUT',
          body: {
            partner_id: partnerId,
            resource_type: resourceType,
            resource_id: resourceId,
            title,
            required_entitlements: requiredEntitlements,
          },
        }),
      listContentGates: ({ partnerId } = {}) =>
        this.request('/open-access/content-gates', { query: { partner_id: partnerId } }),
      checkAccess: ({ resourceType = 'TRACK', resourceId }) =>
        this.request('/open-access/check-access', {
          query: { resource_type: resourceType, resource_id: resourceId },
        }),
    };
  }

  setApiKey(apiKey) {
    this.apiKey = apiKey || null;
    return this;
  }

  setAccessToken(token) {
    this.accessToken = token || null;
    return this;
  }

  async request(
    path,
    { method = 'GET', query = null, body = undefined, headers = {}, signal = undefined, timeoutMs = undefined } = {}
  ) {
    const cleanPath = path.startsWith('/') ? path : `/${path}`;
    const url = new URL(`${this.baseUrl}${cleanPath}`);

    if (query && typeof query === 'object') {
      for (const [k, v] of Object.entries(query)) {
        if (v !== undefined && v !== null && v !== '') {
          url.searchParams.set(k, String(v));
        }
      }
    }

    const reqHeaders = {
      Accept: 'application/json',
      ...headers,
    };

    if (this.apiKey) {
      reqHeaders['X-Moody-Api-Key'] = this.apiKey;
    }
    if (this.accessToken) {
      reqHeaders.Authorization = `Bearer ${this.accessToken}`;
    }

    let serializedBody;
    if (body !== undefined) {
      reqHeaders['Content-Type'] = 'application/json';
      serializedBody = JSON.stringify(body);
    }

    const effectiveTimeout = timeoutMs !== undefined ? timeoutMs : this.timeoutMs;
    const useTimer =
      typeof effectiveTimeout === 'number' &&
      Number.isFinite(effectiveTimeout) &&
      effectiveTimeout > 0 &&
      typeof AbortController === 'function';
    const controller = useTimer ? new AbortController() : null;
    let timer = null;
    let onCallerAbort = null;

    if (controller) {
      if (signal) {
        if (signal.aborted) {
          controller.abort(signal.reason);
        } else {
          onCallerAbort = () => controller.abort(signal.reason);
          signal.addEventListener('abort', onCallerAbort, { once: true });
        }
      }
      timer = setTimeout(() => {
        const timeoutErr =
          typeof DOMException === 'function'
            ? new DOMException(`Moody API request timed out after ${effectiveTimeout}ms`, 'AbortError')
            : Object.assign(new Error(`Moody API request timed out after ${effectiveTimeout}ms`), { name: 'AbortError' });
        controller.abort(timeoutErr);
      }, effectiveTimeout);
    }

    const fetchOptions = {
      method,
      headers: reqHeaders,
      body: serializedBody,
    };
    if (controller?.signal || signal) {
      fetchOptions.signal = controller?.signal || signal;
    }

    let response;
    try {
      response = await this.fetchImpl(url.toString(), fetchOptions);
    } finally {
      if (timer) clearTimeout(timer);
      if (signal && onCallerAbort) {
        signal.removeEventListener('abort', onCallerAbort);
      }
    }

    const getHeader = (name) => response.headers?.get?.(name) ?? null;
    const parseNumHeader = (name) => {
      const raw = getHeader(name);
      if (raw === null || raw === '') return null;
      const num = Number(raw);
      return Number.isFinite(num) ? num : null;
    };
    const requestId = getHeader('x-request-id');
    const rateSnapshot = {
      limit: parseNumHeader('x-ratelimit-limit'),
      remaining: parseNumHeader('x-ratelimit-remaining'),
      resetAt: parseNumHeader('x-ratelimit-reset'),
      retryAfter: parseNumHeader('retry-after'),
      dailyLimit: parseNumHeader('x-ratelimit-daily-limit'),
      dailyRemaining: parseNumHeader('x-ratelimit-daily-remaining'),
    };
    const hasRateLimit = Object.values(rateSnapshot).some((v) => v !== null);
    if (hasRateLimit) {
      this.lastRateLimit = rateSnapshot;
    }

    const upperMethod = String(method || 'GET').toUpperCase();
    let data = null;
    if (response.status !== 204 && response.status !== 205 && upperMethod !== 'HEAD') {
      const contentType = getHeader('content-type') || '';
      if (contentType.includes('application/json') || typeof response.json === 'function') {
        data = await response.json().catch(() => null);
      }
    }

    if (!response.ok) {
      throw new MoodyError(
        data?.message || data?.error || `Moody API request failed (${response.status})`,
        {
          status: response.status,
          code: data?.error || 'MOODY_API_ERROR',
          details: data,
          rateLimit: hasRateLimit ? rateSnapshot : null,
          requestId: data?.request_id || requestId,
          retryAfter: rateSnapshot.retryAfter,
        }
      );
    }

    return data;
  }
}

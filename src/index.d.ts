export interface PkcePair {
  codeVerifier: string;
  codeChallenge: string;
  codeChallengeMethod: 'S256';
}

export interface RateLimitInfo {
  limit: number | null;
  remaining: number | null;
  resetAt: number | null;
  retryAfter: number | null;
  dailyLimit: number | null;
  dailyRemaining: number | null;
}

export interface MoodyErrorOptions {
  status?: number;
  code?: string;
  details?: unknown;
  rateLimit?: RateLimitInfo | null;
  requestId?: string | null;
  retryAfter?: number | null;
}

export class MoodyError extends Error {
  status: number;
  code: string;
  details: unknown;
  rateLimit: RateLimitInfo | null;
  requestId: string | null;
  retryAfter: number | null;
  constructor(message: string, options?: MoodyErrorOptions);
}

export interface CursorPage<T = unknown> {
  items?: T[];
  reviews?: T[];
  next_cursor: string | null;
  has_more: boolean;
  [key: string]: unknown;
}

export interface CursorPaginationOptions {
  cursor?: string;
  limit?: number;
}

export interface IterateCursorOptions {
  limit?: number;
  maxPages?: number;
}

export function createPkcePair(): Promise<PkcePair>;

export function signOpenAccessJws(
  payload: Record<string, unknown>,
  signingSecret: string
): Promise<string>;

export function paginateCursor<TPage extends CursorPage>(
  fetchPage: (opts: CursorPaginationOptions) => Promise<TPage>,
  options?: IterateCursorOptions
): AsyncGenerator<TPage, void, unknown>;

export interface MoodyRequestOptions {
  method?: string;
  query?: Record<string, string | number | boolean | null | undefined> | null;
  body?: unknown;
  headers?: Record<string, string>;
  signal?: AbortSignal;
  timeoutMs?: number | null;
}

export interface MoodyClientOptions {
  baseUrl?: string;
  apiKey?: string | null;
  accessToken?: string | null;
  timeoutMs?: number | null;
  fetch?: typeof globalThis.fetch | null;
}

export interface SearchOptions {
  type?: 'all' | 'songs' | 'albums' | 'artists' | 'playlists' | 'podcasts';
  limit?: number;
  durMinSec?: number;
  durMaxSec?: number;
  yearMin?: number;
  yearMax?: number;
  mood?: string;
  genre?: string;
  seed?: string;
  dur_min_sec?: number;
  dur_max_sec?: number;
  year_min?: number;
  year_max?: number;
}

export interface EqBandInput {
  hz?: number;
  frequency?: number;
  gain_db?: number;
  gain?: number;
  q?: number;
  type?: 'lowshelf' | 'peaking' | 'highshelf';
  enabled?: boolean;
}

export interface EqPresetInput {
  name?: string;
  preamp_db?: number;
  bass_boost_db?: number;
  virtualizer_width?: number;
  limiter_enabled?: boolean;
  dsp_enabled?: boolean;
  preamp_enabled?: boolean;
  bass_boost_enabled?: boolean;
  eq_bands_enabled?: boolean;
  virtualizer_enabled?: boolean;
  reverb_enabled?: boolean;
  reverb_preset?: 'off' | 'room' | 'studio' | 'hall' | 'plate' | 'stadium' | 'cathedral' | 'slowed_cave';
  reverb_mix?: number;
  reverb_decay?: number;
  reverb_damping?: number;
  reverb_pre_delay_ms?: number;
  bands?: EqBandInput[];
  [key: string]: unknown;
}

export interface QoeEvent {
  track_id?: string | null;
  platform?: 'web' | 'android' | 'desktop';
  host_name?: string;
  app_version?: string;
  country?: string;
  device_class?: 'phone' | 'tablet' | 'desktop' | 'unknown';
  network_type?: 'wifi' | '5g' | '4g' | '3g' | 'ethernet' | 'unknown';
  startup_ms?: number;
  stall_ms?: number;
  stall_count?: number;
  played_ms?: number;
  bitrate_kbps?: number;
  error_code?: string | null;
  cache_status?: 'HIT' | 'DISK' | 'MISS' | 'UNKNOWN';
}

export interface PlayableStreamInfo {
  track: Record<string, unknown>;
  streamUrl: string;
  headers: Record<string, string>;
  expiresAt: string | null;
  quality: string;
}

export interface MoodyAudioStreamResult {
  stream: ReadableStream<Uint8Array> | null;
  contentType: string;
  contentLength: number | null;
  track: Record<string, unknown>;
  expiresAt: string | null;
  quality: string;
}

export interface OpenMoodyAudioStreamOptions {
  rangeStart?: number | null;
  rangeEnd?: number | null;
  signal?: AbortSignal;
}

export interface MoodyReviewPayload {
  rating: 1 | 2 | 3 | 4 | 5;
  headline?: string;
  body?: string;
  eq_preset_used_name?: string;
}

export class MoodyClient {
  baseUrl: string;
  apiKey: string | null;
  accessToken: string | null;
  timeoutMs: number | null;
  fetchImpl: typeof globalThis.fetch;
  lastRateLimit: RateLimitInfo | null;

  constructor(options?: MoodyClientOptions);

  setApiKey(apiKey: string | null): this;
  setAccessToken(token: string | null): this;
  request<T = any>(path: string, options?: MoodyRequestOptions): Promise<T>;

  catalog: {
    search<T = any>(q: string, opts?: SearchOptions): Promise<T>;
    getSuggestions<T = any>(q: string, opts?: { limit?: number }): Promise<T>;
    getTrendingSearches<T = any>(opts?: { limit?: number }): Promise<T>;
    getSearchHistory<T = any>(opts?: { limit?: number }): Promise<T>;
    recordSearchHistory<T = any>(payload: { query: string; selectedEntity?: Record<string, unknown> | null }): Promise<T>;
    deleteSearchHistoryItem<T = any>(id: string | number): Promise<T>;
    clearSearchHistory<T = any>(): Promise<T>;
    homeFeed<T = any>(opts?: { lang?: string }): Promise<T>;
    getAlbum<T = any>(albumId: string, opts?: { fallbackTitle?: string; fallback_title?: string }): Promise<T>;
    getTrack<T = any>(trackId: string): Promise<T>;
    getTrackSuggestions<T = any>(trackId: string): Promise<T>;
    getTrackStream<T = any>(trackId: string): Promise<T>;
    getPlayableStream(trackId: string): Promise<PlayableStreamInfo>;
    getLyrics<T = any>(trackId: string): Promise<T>;
    getArtist<T = any>(artistId: string): Promise<T>;
    getArtistRadio<T = any>(artistId: string, opts?: { limit?: number }): Promise<T>;
    getGenres<T = any>(): Promise<T>;
    getGenre<T = any>(slug: string): Promise<T>;
    recordPlay<T = any>(payload: { trackId: string; playedDurationSec: number; eqPresetUsed?: string | null }): Promise<T>;
  };

  podcasts: {
    getShow<T = any>(showId: string, opts?: { sort?: string; page?: number }): Promise<T>;
  };

  eq: {
    listPresets<T = any>(): Promise<T>;
    createPreset<T = any>(payload: EqPresetInput): Promise<T>;
    updatePreset<T = any>(presetId: string, payload: Partial<EqPresetInput>): Promise<T>;
    deletePreset<T = any>(presetId: string): Promise<T>;
    activatePreset<T = any>(presetId: string): Promise<T>;
    getHardwareProfile<T = any>(hardwareId: string): Promise<T>;
  };

  history: {
    list<T = any>(opts?: CursorPaginationOptions): Promise<CursorPage<T>>;
    iterate<T = any>(opts?: IterateCursorOptions): AsyncGenerator<CursorPage<T>, void, unknown>;
  };

  reviews: {
    listTrackReviews<T = any>(trackId: string, opts?: CursorPaginationOptions): Promise<CursorPage<T>>;
    submitTrackReview<T = any>(trackId: string, payload: MoodyReviewPayload): Promise<T>;
    listPlaylistReviews<T = any>(playlistId: string, opts?: CursorPaginationOptions): Promise<CursorPage<T>>;
    submitPlaylistReview<T = any>(playlistId: string, payload: MoodyReviewPayload): Promise<T>;
  };

  discovery: {
    nextTracks<T = any>(opts?: {
      seed?: string;
      limit?: number;
      eqPresetId?: string;
      exclude?: string[] | string;
    }): Promise<T>;
    getDailyMixes<T = any>(opts?: { refresh?: boolean }): Promise<T>;
    getCharts<T = any>(opts?: { limit?: number }): Promise<T>;
    getOEmbed<T = any>(opts: { url: string; maxwidth?: number; maxheight?: number }): Promise<T>;
  };

  telemetry: {
    reportQoe<T = any>(events: QoeEvent[]): Promise<T>;
  };

  library: {
    getLikes<T = any>(): Promise<T>;
    likeTrack<T = any>(trackId: string, payload?: Record<string, unknown>): Promise<T>;
    unlikeTrack<T = any>(trackId: string): Promise<T>;
    listPlaylists<T = any>(): Promise<T>;
    createPlaylist<T = any>(payload: Record<string, unknown>): Promise<T>;
    getPlaylist<T = any>(playlistId: string): Promise<T>;
    addTrackToPlaylist<T = any>(playlistId: string, payload: Record<string, unknown>): Promise<T>;
    removeTrackFromPlaylist<T = any>(playlistId: string, trackId: string): Promise<T>;
  };

  oauth: {
    createPkcePair: typeof createPkcePair;
    getAuthorizeUrl(opts: {
      portalOrigin?: string;
      clientId: string;
      redirectUri: string;
      scopes?: string[] | string;
      state?: string;
      codeChallenge?: string;
      codeChallengeMethod?: 'S256';
    }): string;
    exchangeCode<T = any>(opts: {
      clientId: string;
      clientSecret?: string;
      code: string;
      redirectUri: string;
      codeVerifier?: string;
    }): Promise<T>;
    clientCredentialsToken<T = any>(opts: {
      clientId: string;
      clientSecret: string;
      scopes?: string[] | string;
    }): Promise<T>;
    userinfo<T = any>(): Promise<T>;
  };

  openAccess: {
    signJws: typeof signOpenAccessJws;
    registerUser<T = any>(opts: {
      partnerId: string;
      partnerUserId: string;
      entitlements?: string[];
      signingSecret?: string | null;
    }): Promise<T>;
    unlinkUser<T = any>(opts: {
      partnerId: string;
      partnerUserId?: string;
      signingSecret?: string | null;
    }): Promise<T>;
    getEntitlements<T = any>(opts: { partnerId: string; partnerUserId: string }): Promise<T>;
    addEntitlements<T = any>(opts: {
      partnerId: string;
      partnerUserId: string;
      entitlements?: string[];
      signingSecret?: string | null;
    }): Promise<T>;
    removeEntitlements<T = any>(opts: {
      partnerId: string;
      partnerUserId: string;
      entitlements?: string[];
      signingSecret?: string | null;
    }): Promise<T>;
    replaceEntitlements<T = any>(opts: {
      partnerId: string;
      partnerUserId: string;
      entitlements?: string[];
      signingSecret?: string | null;
    }): Promise<T>;
    upsertContentGate<T = any>(opts: {
      partnerId: string;
      resourceType: 'SHOW' | 'EPISODE' | 'TRACK' | 'EQ_PRESET';
      resourceId: string;
      title?: string;
      requiredEntitlements: string[];
    }): Promise<T>;
    listContentGates<T = any>(opts?: { partnerId?: string }): Promise<T>;
    checkAccess<T = any>(opts: {
      resourceType?: 'SHOW' | 'EPISODE' | 'TRACK' | 'EQ_PRESET';
      resourceId: string;
    }): Promise<T>;
  };
}

export interface MoodyPlayerOptions {
  playerOrigin?: string;
  trackId?: string | null;
  playlistId?: string | null;
  blendInviteCode?: string | null;
  eqPreset?: string;
  width?: string | number;
  height?: string | number;
  windowRef?: Window | null;
  documentRef?: Document | null;
}

export class MoodyPlayer {
  playerOrigin: string;
  trackId: string | null;
  playlistId: string | null;
  blendInviteCode: string | null;
  eqPreset: string;
  width: string | number;
  height: string | number;
  iframe: HTMLIFrameElement | null;

  constructor(options?: MoodyPlayerOptions);

  buildEmbedUrl(): string;
  mount(container: string | Element): this;
  getIframe(): HTMLIFrameElement | null;
  on(eventName: string, handler: (payload: unknown) => void): () => void;
  off(eventName: string, handler: (payload: unknown) => void): void;
  play(trackId?: string): void;
  pause(): void;
  toggle(): void;
  seek(seconds: number): void;
  setVolume(volume: number): void;
  setEqPreset(preset: string): void;
  setSpeed(playbackRate: number, preservesPitch?: boolean): void;
  loadTrack(trackId: string): void;
  loadPlaylist(playlistId: string): void;
  loadBlend(inviteCode: string): void;
  destroy(): void;
}

export function buildFfmpegEqualizerArgs(eqPreset: EqPresetInput | null | undefined): string[];

export function openMoodyAudioStream(
  client: MoodyClient,
  trackId: string,
  options?: OpenMoodyAudioStreamOptions
): Promise<MoodyAudioStreamResult>;

export class MoodyPlayer {
  constructor({
    playerOrigin = 'https://player.moodymusic.xyz',
    trackId = null,
    playlistId = null,
    blendInviteCode = null,
    eqPreset = 'Flat Reference',
    width = '100%',
    height = 176,
    windowRef = typeof window !== 'undefined' ? window : null,
    documentRef = typeof document !== 'undefined' ? document : null,
  } = {}) {
    this.playerOrigin = String(playerOrigin || '').replace(/\/+$/, '');
    this._expectedOrigin = new URL(this.playerOrigin).origin;
    this.trackId = trackId;
    this.playlistId = playlistId;
    this.blendInviteCode = blendInviteCode;
    this.eqPreset = eqPreset;
    this.width = width;
    this.height = height;
    this.windowRef = windowRef;
    this.documentRef = documentRef;
    this.iframe = null;
    this.listeners = new Map();
    this._onMessage = this._handleMessage.bind(this);
  }

  buildEmbedUrl() {
    if (this.blendInviteCode && !this.trackId && !this.playlistId) {
      const url = new URL(`${this.playerOrigin}/embed/blend/${encodeURIComponent(this.blendInviteCode)}`);
      return url.toString();
    }
    if (this.playlistId && !this.trackId) {
      const url = new URL(`${this.playerOrigin}/embed/playlist/${encodeURIComponent(this.playlistId)}`);
      if (this.eqPreset) {
        url.searchParams.set('eq', this.eqPreset);
      }
      return url.toString();
    }
    const id = this.trackId || '';
    const url = new URL(`${this.playerOrigin}/embed/track/${encodeURIComponent(id)}`);
    if (this.eqPreset) {
      url.searchParams.set('eq', this.eqPreset);
    }
    return url.toString();
  }

  mount(container) {
    if (!this.documentRef || !this.windowRef) {
      throw new Error('MoodyPlayer requires a browser DOM environment.');
    }
    const targetEl =
      typeof container === 'string'
        ? this.documentRef.querySelector(container)
        : container;
    if (!targetEl) {
      throw new Error('Mount target element was not found.');
    }

    if (this.iframe) {
      this.destroy();
    }

    const iframe = this.documentRef.createElement('iframe');
    iframe.src = this.buildEmbedUrl();
    iframe.width = String(this.width);
    iframe.height = String(this.height);
    iframe.style.border = '0';
    iframe.style.borderRadius = '16px';
    iframe.allow = 'autoplay; encrypted-media';
    iframe.title = 'Moody Music Embed Player';

    targetEl.innerHTML = '';
    targetEl.appendChild(iframe);
    this.iframe = iframe;
    this.windowRef.addEventListener('message', this._onMessage);
    return this;
  }

  getIframe() {
    return this.iframe;
  }

  on(eventName, handler) {
    if (!this.listeners.has(eventName)) {
      this.listeners.set(eventName, new Set());
    }
    this.listeners.get(eventName).add(handler);
    return () => this.off(eventName, handler);
  }

  off(eventName, handler) {
    this.listeners.get(eventName)?.delete(handler);
  }

  _handleMessage(event) {
    const msg = event?.data;
    if (!msg || msg.source !== 'moody-embed') return;
    if (event?.origin !== this._expectedOrigin) return;
    if (event?.source && this.iframe?.contentWindow && event.source !== this.iframe.contentWindow) {
      return;
    }
    const handlers = this.listeners.get(msg.type);
    if (handlers) {
      for (const fn of handlers) {
        fn(msg.payload ?? msg.data);
      }
    }
  }

  _sendCommand(action, fields = {}) {
    if (!this.iframe || !this.iframe.contentWindow) {
      throw new Error('MoodyPlayer is not mounted.');
    }
    this.iframe.contentWindow.postMessage(
      { source: 'moody-embed-sdk', action, ...fields, payload: fields },
      this._expectedOrigin
    );
  }

  play(trackId) {
    if (trackId) this.trackId = trackId;
    this._sendCommand('play', trackId ? { trackId } : {});
  }

  pause() {
    this._sendCommand('pause');
  }

  toggle() {
    this._sendCommand('togglePlay');
  }

  seek(seconds) {
    const pos = Math.max(0, Number(seconds) || 0);
    this._sendCommand('seek', { positionSec: pos, seconds: pos });
  }

  setVolume(volume) {
    const clamped = Math.min(1, Math.max(0, Number(volume)));
    this._sendCommand('setVolume', { volume: Number.isFinite(clamped) ? clamped : 1 });
  }

  setEqPreset(preset) {
    this.eqPreset = preset;
    this._sendCommand('setPreset', { presetName: preset, preset });
  }

  setSpeed(playbackRate, preservesPitch = true) {
    const clamped = Math.min(3, Math.max(0.1, Number(playbackRate) || 1));
    this._sendCommand('setSpeed', {
      playbackRate: clamped,
      preservesPitch: Boolean(preservesPitch),
    });
  }

  loadTrack(trackId) {
    this.trackId = trackId;
    this.playlistId = null;
    this.blendInviteCode = null;
    this._sendCommand('loadEntity', { trackId });
  }

  loadPlaylist(playlistId) {
    this.playlistId = playlistId;
    this.trackId = null;
    this.blendInviteCode = null;
    this._sendCommand('loadEntity', { playlistId });
  }

  loadBlend(inviteCode) {
    this.blendInviteCode = inviteCode;
    this.trackId = null;
    this.playlistId = null;
    this._sendCommand('loadEntity', { inviteCode });
  }

  destroy() {
    if (this.windowRef) {
      this.windowRef.removeEventListener('message', this._onMessage);
    }
    if (this.iframe && this.iframe.parentNode) {
      this.iframe.parentNode.removeChild(this.iframe);
    }
    this.iframe = null;
    this.listeners.clear();
  }
}

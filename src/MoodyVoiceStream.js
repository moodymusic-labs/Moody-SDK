import { MoodyError } from './MoodyClient.js';

function finiteClamp(raw, min, max, fallback) {
  const num = Number(raw);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, num));
}

function buildReverbFilter(eqPreset) {
  if (eqPreset.reverb_enabled !== true || eqPreset.reverb_preset === 'off') return null;
  const mixPct = finiteClamp(eqPreset.reverb_mix ?? 0, 0, 100, 0);
  if (mixPct <= 0) return null;

  const decaySec = finiteClamp(eqPreset.reverb_decay ?? 1.8, 0.2, 12, 1.8);
  const preDelayMs = finiteClamp(eqPreset.reverb_pre_delay_ms ?? 12, 0, 100, 12);
  const wet = Math.min(0.65, (mixPct / 100) * 0.65);
  const d1 = Math.max(10, Math.round(preDelayMs + 28 + decaySec * 14));
  const d2 = Math.max(d1 + 15, Math.round(d1 + 42 + decaySec * 22));
  const dec1 = Math.min(0.55, 0.16 + decaySec * 0.045);
  const dec2 = Math.min(0.45, dec1 * 0.72);
  // Gain-compensated aecho keeps energy safe before the -1.5dB brickwall limiter
  const outGain = Math.max(0.55, Math.min(0.88, 1 - wet * 0.45));
  return `aecho=0.80:${outGain.toFixed(2)}:${d1}|${d2}:${(dec1 * (0.4 + wet)).toFixed(2)}|${(dec2 * (0.4 + wet)).toFixed(2)}`;
}

export function buildFfmpegEqualizerArgs(eqPreset) {
  if (!eqPreset || typeof eqPreset !== 'object' || eqPreset.dsp_enabled === false) return [];
  const filters = [];

  if (eqPreset.preamp_enabled !== false) {
    const preampDb = finiteClamp(eqPreset.preamp_db ?? 0, -12, 12, 0);
    if (preampDb !== 0) {
      filters.push(`volume=${preampDb.toFixed(2)}dB`);
    }
  }

  if (eqPreset.bass_boost_enabled !== false) {
    const bassDb = finiteClamp(eqPreset.bass_boost_db ?? 0, 0, 15, 0);
    if (bassDb > 0) {
      filters.push(`lowshelf=f=60:g=${bassDb.toFixed(2)}:t=q:w=0.707`);
    }
  }

  if (eqPreset.eq_bands_enabled !== false && Array.isArray(eqPreset.bands)) {
    const bands = eqPreset.bands.slice(0, 16);
    for (const band of bands) {
      if (!band || typeof band !== 'object' || band.enabled === false) continue;
      const hz = Number(band.hz ?? band.frequency);
      if (!Number.isFinite(hz) || hz <= 0 || hz >= 24000) continue;
      const gain = finiteClamp(band.gain_db ?? band.gain ?? 0, -12, 12, 0);
      if (gain === 0) continue;
      const q = finiteClamp(band.q ?? 1.414, 0.2, 8, 1.414);
      if (band.type === 'lowshelf') {
        filters.push(`lowshelf=f=${hz}:g=${gain.toFixed(2)}:t=q:w=${q.toFixed(3)}`);
      } else if (band.type === 'highshelf') {
        filters.push(`highshelf=f=${hz}:g=${gain.toFixed(2)}:t=q:w=${q.toFixed(3)}`);
      } else {
        filters.push(`equalizer=f=${hz}:t=q:w=${q.toFixed(3)}:g=${gain.toFixed(2)}`);
      }
    }
  }

  const reverbFilter = buildReverbFilter(eqPreset);
  if (reverbFilter) {
    filters.push(reverbFilter);
  }

  if (eqPreset.limiter_enabled !== false) {
    // level=0 disables automatic makeup gain so the -1.5 dB ceiling stays intact
    filters.push('alimiter=limit=0.841395:attack=5:release=50:level=0');
  }
  return filters.length > 0 ? ['-af', filters.join(',')] : [];
}

export async function openMoodyAudioStream(
  client,
  trackId,
  { rangeStart = null, rangeEnd = null, signal = undefined } = {}
) {
  const resolved = await client.catalog.getPlayableStream(trackId);
  const reqHeaders = { ...resolved.headers };
  if (rangeStart !== null) {
    const start = Math.max(0, Number(rangeStart) || 0);
    const end = rangeEnd !== null ? Math.max(start, Number(rangeEnd) || 0) : '';
    reqHeaders.Range = `bytes=${start}-${end}`;
  }
  const fetchInit = {
    method: 'GET',
    headers: reqHeaders,
    redirect: 'manual',
  };
  if (signal) fetchInit.signal = signal;

  const response = await client.fetchImpl(resolved.streamUrl, fetchInit);
  if (response.status >= 300 && response.status < 400) {
    throw new MoodyError('Unexpected redirect on Moody media stream.', {
      status: 502,
      code: 'UPSTREAM_REDIRECT_BLOCKED',
    });
  }
  if (!response.ok) {
    throw new MoodyError(`Stream fetch failed (${response.status})`, {
      status: response.status,
      code: 'STREAM_FETCH_FAILED',
    });
  }
  return {
    stream: response.body,
    contentType: response.headers?.get?.('content-type') || 'audio/mp4',
    contentLength: response.headers?.get?.('content-length')
      ? Number(response.headers.get('content-length'))
      : null,
    track: resolved.track,
    expiresAt: resolved.expiresAt,
    quality: resolved.quality,
  };
}

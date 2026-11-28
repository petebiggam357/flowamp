(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.FlowAmpFeed = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const FLOW_PUBLIC_ORIGIN = 'https://www.flowmusic.app';
  const ACCENT_PALETTE = [
    '#4285f4',
    '#a142f4',
    '#ff5e3a',
    '#00c896',
    '#ff00aa',
    '#f59e0b',
    '#38bdf8',
    '#34a853'
  ];

  function hashColor(seed) {
    const str = String(seed || 'flow');
    let h = 0;
    for (let i = 0; i < str.length; i++) {
      h = (h * 31 + str.charCodeAt(i)) >>> 0;
    }
    return ACCENT_PALETTE[h % ACCENT_PALETTE.length];
  }

  function isSafeHttpsUrl(raw) {
    if (typeof raw !== 'string' || !raw.trim()) return false;
    try {
      const u = new URL(raw.trim());
      return u.protocol === 'https:';
    } catch {
      return false;
    }
  }

  function extractNextDataFromHtml(html) {
    if (typeof html !== 'string' || !html) return null;
    const marker = '<script id="__NEXT_DATA__"';
    const startIdx = html.indexOf(marker);
    if (startIdx === -1) return null;
    const tagEnd = html.indexOf('>', startIdx);
    if (tagEnd === -1) return null;
    const closeIdx = html.indexOf('</script>', tagEnd + 1);
    if (closeIdx === -1) return null;
    const rawJson = html.slice(tagEnd + 1, closeIdx).trim();
    if (!rawJson) return null;
    try {
      return JSON.parse(rawJson);
    } catch {
      return null;
    }
  }

  function extractGenreAndBpmFromPrompt(soundPrompt) {
    const prompt = typeof soundPrompt === 'string' ? soundPrompt.replace(/\s+/g, ' ').trim() : '';
    let bpm = 110;
    const bpmMatch = prompt.match(/\b(\d{2,3})\s*bpm\b/i);
    if (bpmMatch) {
      const parsed = Number.parseInt(bpmMatch[1], 10);
      if (parsed >= 50 && parsed <= 220) bpm = parsed;
    }

    let genre = 'Flow Music';
    const tags = ['live', 'flow-music', 'public'];
    if (prompt) {
      const cleaned = prompt
        .replace(/^\[\d+:\d+[–-]\d+:\d+\]\s*/g, '')
        .replace(/^\*\s*Production:\s*/i, '');
      const segments = cleaned
        .split(/[,.;\n]+/)
        .map((s) => s.trim())
        .filter((s) => s.length >= 2 && s.length <= 28 && !/\b\d+\s*bpm\b/i.test(s));
      if (segments.length > 0) {
        genre = segments[0];
        for (const seg of segments.slice(0, 4)) {
          tags.push(seg.toLowerCase());
        }
      }
    }

    return {
      genre: genre.slice(0, 28),
      bpm,
      tags: Array.from(new Set(tags))
    };
  }

  function normalizeFlowClip(clip, usernameMap = new Map()) {
    if (!clip || typeof clip !== 'object' || !clip.id) return null;
    if (clip.privacy && clip.privacy !== 'public') return null;
    if (!isSafeHttpsUrl(clip.audio_url)) return null;

    const idStr = String(clip.id).trim();
    const title = String(clip.title || clip.operation?.title || 'Untitled Flow Track').trim() || 'Untitled Flow Track';
    const authorId = clip.author_id ? String(clip.author_id).trim() : '';
    const userInfo = authorId ? usernameMap.get(authorId) : null;
    const username = userInfo?.username || userInfo?.fallback_name || '';
    const artistName = username || (authorId ? `Flow Creator ${authorId.slice(0, 6)}` : 'Google Flow Artist');
    const artistHandle = username ? `@${username}` : authorId ? `@creator_${authorId.slice(0, 6)}` : '@flowmusic';

    const durRaw = clip.duration && typeof clip.duration === 'object' ? clip.duration.value : clip.duration;
    const parsedDur = Number.parseFloat(durRaw);
    const duration = Number.isFinite(parsedDur) && parsedDur > 0 ? Math.round(parsedDur) : 0;

    const soundPrompt = String(clip.operation?.sound_prompt || '').trim();
    const lyrics = String(clip.lyrics?.value?.text || '').trim();
    const { genre, bpm, tags } = extractGenreAndBpmFromPrompt(soundPrompt);

    const coverUrl = isSafeHttpsUrl(clip.image_url) ? clip.image_url.trim() : null;
    const flowUrl = `${FLOW_PUBLIC_ORIGIN}/song/${encodeURIComponent(idStr)}`;
    const artistFlowUrl = username
      ? `${FLOW_PUBLIC_ORIGIN}/${encodeURIComponent(username)}`
      : authorId
      ? `${FLOW_PUBLIC_ORIGIN}/profile/${encodeURIComponent(authorId)}`
      : `${FLOW_PUBLIC_ORIGIN}/explore`;

    return {
      id: `flow-live-${idStr}`,
      clipId: idStr,
      title,
      artist: artistName,
      artistId: authorId ? `flow-creator-${authorId}` : null,
      artistHandle,
      artistFlowUrl,
      album: 'Google Flow Music · Live',
      genre,
      bpm,
      bitrate: 256,
      sampleRate: 48,
      duration,
      tags,
      sourceType: 'stream',
      sourceUrl: clip.audio_url.trim(),
      coverUrl,
      flowUrl,
      lyrics,
      soundPrompt,
      playCount: Number(clip.play_count) || 0,
      favoriteCount: Number(clip.favorite_count) || 0
    };
  }

  function parseFlowMusicPageHtml(html, pageUrl = `${FLOW_PUBLIC_ORIGIN}/explore`) {
    const nextData = extractNextDataFromHtml(html);
    if (!nextData) {
      return { tracks: [], artists: [], playlists: [], sourceUrl: pageUrl };
    }

    const queries = nextData?.props?.sdc?.queryClient?.queries;
    if (!Array.isArray(queries)) {
      return { tracks: [], artists: [], playlists: [], sourceUrl: pageUrl };
    }

    const usernameMap = new Map();
    const rawClips = new Map();
    const orderedClipIds = [];
    const rawPlaylists = [];

    for (const q of queries) {
      const key = Array.isArray(q?.queryKey) ? q.queryKey : [];
      const data = q?.state?.data;
      if (!data) continue;

      if (key[0] === 'username' && data.user_id) {
        usernameMap.set(String(data.user_id), data);
      } else if (key[0] === 'clip' && data.id) {
        rawClips.set(String(data.id), data);
      } else if (key[0] === 'featuredClips' && Array.isArray(data.pages)) {
        for (const page of data.pages) {
          if (Array.isArray(page?.clipIds)) {
            for (const cid of page.clipIds) {
              orderedClipIds.push(String(cid));
            }
          }
        }
      } else if (key[0] === 'playlist' && data.id) {
        rawPlaylists.push(data);
      }
    }

    const tracks = [];
    const seenTrackIds = new Set();

    const pushClip = (clipObj) => {
      const track = normalizeFlowClip(clipObj, usernameMap);
      if (!track || seenTrackIds.has(track.id)) return;
      seenTrackIds.add(track.id);
      tracks.push(track);
    };

    for (const cid of orderedClipIds) {
      if (rawClips.has(cid)) {
        pushClip(rawClips.get(cid));
      }
    }
    for (const clipObj of rawClips.values()) {
      pushClip(clipObj);
    }

    // Build discovered artists map from tracks
    const artistMap = new Map();
    for (const t of tracks) {
      const aid = t.artistId || `flow-creator-${t.artist.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
      if (!artistMap.has(aid)) {
        artistMap.set(aid, {
          id: aid,
          name: t.artist,
          handle: t.artistHandle || `@${t.artist.toLowerCase().replace(/[^a-z0-9]+/g, '')}`,
          role: 'Google Flow Music Creator',
          genres: [t.genre],
          verified: true,
          bio: t.soundPrompt ? `Live Flow Music creator · ${t.soundPrompt.slice(0, 120)}` : 'Featured public creator on Google Flow Music.',
          flowUrl: t.artistFlowUrl || `${FLOW_PUBLIC_ORIGIN}/explore`,
          accent: hashColor(aid)
        });
      } else {
        const existing = artistMap.get(aid);
        if (t.genre && !existing.genres.includes(t.genre) && existing.genres.length < 4) {
          existing.genres.push(t.genre);
        }
      }
    }

    const playlists = [];
    for (const pl of rawPlaylists) {
      const plClipIds = Array.isArray(pl.clip_ids || pl.clipIds)
        ? (pl.clip_ids || pl.clipIds).map((cid) => `flow-live-${cid}`).filter((id) => seenTrackIds.has(id))
        : tracks.map((t) => t.id);
      playlists.push({
        id: `flow-live-pl-${pl.id}`,
        name: String(pl.title || pl.name || 'Google Flow Playlist').trim(),
        curator: 'Google Flow Music',
        description: String(pl.description || 'Public playlist imported from Google Flow Music.').trim(),
        tags: ['live', 'flow-music', 'public'],
        flowUrl: `${FLOW_PUBLIC_ORIGIN}/playlist/${encodeURIComponent(pl.id)}`,
        trackIds: plClipIds
      });
    }

    if (playlists.length === 0 && tracks.length >= 2 && /\/explore\b/i.test(String(pageUrl || ''))) {
      playlists.push({
        id: 'flow-live-featured',
        name: 'Google Flow Music — Live Featured',
        curator: 'Google Flow Music (Live)',
        description: `${tracks.length} real public tracks streamed directly from flowmusic.app/explore through FlowAmp's 10-band EQ & visualizer.`,
        tags: ['live', 'featured', 'flow-music'],
        flowUrl: `${FLOW_PUBLIC_ORIGIN}/explore`,
        trackIds: tracks.map((t) => t.id)
      });
    }

    return {
      tracks,
      artists: Array.from(artistMap.values()),
      playlists,
      sourceUrl: pageUrl
    };
  }

  return {
    FLOW_PUBLIC_ORIGIN,
    extractNextDataFromHtml,
    extractGenreAndBpmFromPrompt,
    normalizeFlowClip,
    parseFlowMusicPageHtml
  };
});

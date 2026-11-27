(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.FlowAmpM3U = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function parseM3U(content) {
    if (typeof content !== 'string') return [];
    const cleaned = content.replace(/^\uFEFF/, '');
    if (!cleaned.trim()) return [];
    const lines = cleaned.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
    const tracks = [];
    let pendingMeta = null;

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();
      if (!line) continue;

      if (line.startsWith('#EXTM3U')) {
        continue;
      }

      if (line.startsWith('#EXTINF:')) {
        const rest = line.slice('#EXTINF:'.length);
        const commaIdx = rest.indexOf(',');
        let duration = 0;
        let label = '';
        if (commaIdx !== -1) {
          const parsedDur = Number.parseFloat(rest.slice(0, commaIdx).trim());
          duration = Number.isFinite(parsedDur) && parsedDur > 0 ? Math.round(parsedDur) : 0;
          label = rest.slice(commaIdx + 1).trim();
        } else {
          label = rest.trim();
        }

        let artist = 'Unknown Artist';
        let title = label || 'Untitled Track';
        const dashIdx = label.indexOf(' - ');
        if (dashIdx > 0) {
          artist = label.slice(0, dashIdx).trim() || 'Unknown Artist';
          title = label.slice(dashIdx + 3).trim() || 'Untitled Track';
        }
        pendingMeta = { artist, title, duration };
        continue;
      }

      if (line.startsWith('#')) {
        continue;
      }

      const sourceUrl = line;
      const fallbackTitle = deriveTitleFromPath(sourceUrl);
      tracks.push({
        id: `m3u-${tracks.length + 1}-${hashString(sourceUrl)}`,
        title: pendingMeta ? pendingMeta.title : fallbackTitle,
        artist: pendingMeta ? pendingMeta.artist : 'Imported Track',
        duration: pendingMeta ? pendingMeta.duration : 0,
        genre: 'Imported',
        sourceType: isHttpUrl(sourceUrl) ? 'stream' : 'file',
        sourceUrl
      });
      pendingMeta = null;
    }

    return tracks;
  }

  function exportM3U(tracks, playlistName) {
    const list = Array.isArray(tracks) ? tracks : [];
    const header = ['#EXTM3U'];
    if (playlistName && typeof playlistName === 'string' && playlistName.trim()) {
      header.push(`#PLAYLIST:${playlistName.trim().replace(/[\r\n]+/g, ' ')}`);
    }

    for (const track of list) {
      if (!track || typeof track !== 'object') continue;
      const dur = Number.isFinite(Number(track.duration)) && Number(track.duration) > 0
        ? Math.round(Number(track.duration))
        : -1;
      const artist = sanitizeSingleLine(track.artist || 'Flow Artist');
      const title = sanitizeSingleLine(track.title || 'Untitled');
      const rawLocalPath = typeof track.localPath === 'string' ? sanitizeSingleLine(track.localPath) : '';
      const localPath = rawLocalPath.startsWith('#') ? `./${rawLocalPath}` : rawLocalPath;
      const rawSourceUrl = typeof track.sourceUrl === 'string' ? sanitizeSingleLine(track.sourceUrl) : '';
      const isInternalMediaUrl = /^flowamp-media:\/\//i.test(rawSourceUrl);
      const isEphemeralBlobUrl = /^blob:/i.test(rawSourceUrl);
      const safeSourceUrl = isInternalMediaUrl || isEphemeralBlobUrl ? '' : rawSourceUrl;
      const flowUrl = typeof track.flowUrl === 'string' ? sanitizeSingleLine(track.flowUrl) : '';
      const preferLocalPath =
        Boolean(localPath) && (track.sourceType === 'file' || !track.sourceType || isInternalMediaUrl || isEphemeralBlobUrl);

      let loc = '';
      if (preferLocalPath) {
        loc = localPath;
      } else if (safeSourceUrl) {
        loc = safeSourceUrl.startsWith('#') ? `./${safeSourceUrl}` : safeSourceUrl;
      } else if (localPath) {
        loc = localPath;
      } else if (flowUrl) {
        loc = flowUrl;
      } else if (!isInternalMediaUrl && !isEphemeralBlobUrl && track.sourceType !== 'file') {
        loc = sanitizeSingleLine(`https://flowmusic.google/track/${encodeURIComponent(track.id || 'unknown')}`);
      }

      if (!loc) continue;
      header.push(`#EXTINF:${dur},${artist} - ${title}`);
      header.push(loc);
    }

    return header.join('\n') + '\n';
  }

  function isHttpUrl(str) {
    return /^https?:\/\//i.test(str);
  }

  function deriveTitleFromPath(str) {
    const clean = str.split('?')[0].split('#')[0];
    const parts = clean.split(/[\\/]/).filter(Boolean);
    const last = parts[parts.length - 1] || 'Untitled Track';
    try {
      return decodeURIComponent(last).replace(/\.[a-z0-9]{2,5}$/i, '') || 'Untitled Track';
    } catch {
      return last.replace(/\.[a-z0-9]{2,5}$/i, '') || 'Untitled Track';
    }
  }

  function sanitizeSingleLine(str) {
    return String(str).replace(/[\r\n]+/g, ' ').trim();
  }

  function hashString(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0).toString(36);
  }

  return {
    parseM3U,
    exportM3U
  };
});

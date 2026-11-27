'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { fileURLToPath } = require('node:url');

const AUDIO_MIME_TYPES = Object.freeze({
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.flac': 'audio/flac',
  '.m4a': 'audio/mp4',
  '.mp4': 'audio/mp4',
  '.aac': 'audio/aac',
  '.opus': 'audio/opus',
  '.webm': 'audio/webm'
});

const AUDIO_EXTENSIONS = new Set(Object.keys(AUDIO_MIME_TYPES));

function isSupportedAudioFile(filePath) {
  if (typeof filePath !== 'string' || !filePath.trim()) return false;
  const ext = path.extname(filePath).toLowerCase();
  return AUDIO_EXTENSIONS.has(ext);
}

function getAudioMimeType(filePath) {
  const ext = path.extname(String(filePath || '')).toLowerCase();
  return AUDIO_MIME_TYPES[ext] || 'application/octet-stream';
}

function parseFilenameMetadata(filePath) {
  const ext = path.extname(String(filePath || '')).toLowerCase();
  const base = path.basename(String(filePath || ''), ext).trim() || 'Untitled Track';
  const parts = base.split(' - ').map((s) => s.trim()).filter(Boolean);

  let artist = 'Local Audio';
  let title = base;

  if (parts.length >= 3 && /^\d{1,3}\.?$/.test(parts[0])) {
    artist = parts[1];
    title = parts.slice(2).join(' - ');
  } else if (parts.length >= 2) {
    artist = parts[0];
    title = parts.slice(1).join(' - ');
  }

  return {
    artist: artist || 'Local Audio',
    title: title || base,
    genre: ext.replace('.', '').toUpperCase() || 'AUDIO'
  };
}

function parseByteRange(rangeHeader, totalSize) {
  if (!Number.isInteger(totalSize) || totalSize <= 0) {
    return { valid: false, status: 416 };
  }
  if (typeof rangeHeader !== 'string' || !rangeHeader.trim()) {
    return { valid: true, partial: false, start: 0, end: totalSize - 1, length: totalSize };
  }

  const match = /^bytes=(\d*)-(\d*)$/i.exec(rangeHeader.trim());
  if (!match) {
    return { valid: false, status: 416 };
  }

  const startRaw = match[1];
  const endRaw = match[2];
  let start;
  let end;

  if (startRaw === '' && endRaw === '') {
    return { valid: false, status: 416 };
  } else if (startRaw === '') {
    // Suffix byte range: bytes=-500
    const suffix = Number.parseInt(endRaw, 10);
    if (!Number.isFinite(suffix) || suffix <= 0) return { valid: false, status: 416 };
    start = Math.max(0, totalSize - suffix);
    end = totalSize - 1;
  } else {
    start = Number.parseInt(startRaw, 10);
    end = endRaw === '' ? totalSize - 1 : Number.parseInt(endRaw, 10);
    if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || start >= totalSize || end < start) {
      return { valid: false, status: 416 };
    }
    end = Math.min(end, totalSize - 1);
  }

  return {
    valid: true,
    partial: true,
    start,
    end,
    length: end - start + 1
  };
}

function fileUrlToLocalPath(rawUrl) {
  if (typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('file://')) {
    try {
      return fileURLToPath(trimmed);
    } catch {
      return null;
    }
  }
  return trimmed;
}

class LocalMediaRegistry {
  constructor() {
    this.tokenToPath = new Map();
    this.pathToToken = new Map();
  }

  registerFile(filePath) {
    const localPath = fileUrlToLocalPath(filePath);
    if (!localPath) return null;
    const resolved = path.resolve(localPath);
    if (!isSupportedAudioFile(resolved)) return null;
    try {
      const stat = fs.statSync(resolved);
      if (!stat.isFile()) return null;
    } catch {
      return null;
    }

    let token = this.pathToToken.get(resolved);
    if (!token) {
      token = crypto.createHash('sha256').update(resolved).digest('hex').slice(0, 24);
      this.pathToToken.set(resolved, token);
      this.tokenToPath.set(token, resolved);
    }

    return {
      token,
      localPath: resolved,
      mediaUrl: `flowamp-media://local/${token}`
    };
  }

  resolveToken(token) {
    if (typeof token !== 'string' || !/^[a-f0-9]{16,64}$/.test(token)) return null;
    const filePath = this.tokenToPath.get(token);
    if (!filePath) return null;
    try {
      const stat = fs.statSync(filePath);
      if (!stat.isFile()) return null;
      return { filePath, size: stat.size, mimeType: getAudioMimeType(filePath) };
    } catch {
      return null;
    }
  }
}

module.exports = {
  AUDIO_MIME_TYPES,
  AUDIO_EXTENSIONS,
  isSupportedAudioFile,
  getAudioMimeType,
  parseFilenameMetadata,
  parseByteRange,
  fileUrlToLocalPath,
  LocalMediaRegistry
};

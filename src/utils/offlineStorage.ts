import { Track } from '../domain/musicLogic';
import { getOrCreateTrackWavUrl } from './audioEngine';

const DB_NAME = 'vybe_offline_audio_v1';
const DB_VERSION = 1;
const STORE_NAME = 'offline_tracks';
const MANIFEST_STORAGE_KEY = 'vybe.offlineManifest.v1';

export interface OfflineTrackRecord {
  id: string;
  track: Track;
  savedAt: string;
  sizeBytes: number;
}

interface StoredIdbRecord extends OfflineTrackRecord {
  blob: Blob;
}

// Fast synchronous lookup of active `blob:` object URLs for offline tracks
const offlineBlobUrls = new Map<string, string>();

function openOfflineDb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const request = window.indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export function loadOfflineManifestSync(): OfflineTrackRecord[] {
  if (typeof window === 'undefined' || !window.localStorage) return [];
  try {
    const raw = window.localStorage.getItem(MANIFEST_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveOfflineManifestSync(records: OfflineTrackRecord[]): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(MANIFEST_STORAGE_KEY, JSON.stringify(records));
  } catch {
    // Ignore storage quota errors
  }
}

export function getCachedOfflineBlobUrlSync(trackId: string): string | null {
  return offlineBlobUrls.get(trackId) || null;
}

/**
 * Hydrates all saved offline audio Blobs from IndexedDB into memory object URLs
 * on application startup so offline-saved tracks play immediately without network requests.
 */
export async function hydrateOfflineAudioStore(): Promise<OfflineTrackRecord[]> {
  const manifest = loadOfflineManifestSync();
  const db = await openOfflineDb();
  if (!db) return manifest;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => {
        const rows = (req.result || []) as StoredIdbRecord[];
        const hydratedRecords: OfflineTrackRecord[] = [];
        for (const row of rows) {
          if (row && row.id && row.track && row.blob instanceof Blob) {
            if (!offlineBlobUrls.has(row.id)) {
              offlineBlobUrls.set(row.id, URL.createObjectURL(row.blob));
            }
            hydratedRecords.push({
              id: row.id,
              track: row.track,
              savedAt: row.savedAt,
              sizeBytes: row.sizeBytes || row.blob.size,
            });
          }
        }
        if (hydratedRecords.length > 0) {
          saveOfflineManifestSync(hydratedRecords);
          resolve(hydratedRecords);
        } else {
          resolve(manifest);
        }
      };
      req.onerror = () => resolve(manifest);
    } catch {
      resolve(manifest);
    }
  });
}

async function fetchTrackAudioBlob(track: Track): Promise<Blob> {
  const streamUrl = track.streamUrl || '';

  // 1. If already a blob or data URI, fetch directly
  if (streamUrl.startsWith('blob:') || streamUrl.startsWith('data:')) {
    const res = await fetch(streamUrl);
    if (res.ok) return await res.blob();
  }

  // 2. Fetch via our server-side CORS-free audio proxy for 320kbps AAC streams
  if (streamUrl.startsWith('http://') || streamUrl.startsWith('https://')) {
    try {
      const proxyRes = await fetch(
        `/api/audio/proxy?url=${encodeURIComponent(streamUrl)}`
      );
      if (proxyRes.ok) {
        const blob = await proxyRes.blob();
        if (blob.size > 1024) {
          return blob;
        }
      }
    } catch {
      // Fall through to direct fetch or synthesized WAV
    }

    try {
      const directRes = await fetch(streamUrl);
      if (directRes.ok) {
        const blob = await directRes.blob();
        if (blob.size > 1024) {
          return blob;
        }
      }
    } catch {
      // Fall through to internal stereo WAV synthesis
    }
  }

  // 3. Fallback: generate high-resolution stereo WAV Blob so offline playback is always guaranteed
  const wavUrl = getOrCreateTrackWavUrl(track);
  const wavRes = await fetch(wavUrl);
  return await wavRes.blob();
}

/**
 * Downloads and caches a track's audio stream into IndexedDB for offline streaming.
 */
export async function downloadTrackForOffline(
  track: Track
): Promise<OfflineTrackRecord> {
  const blob = await fetchTrackAudioBlob(track);
  const existingBlobUrl = offlineBlobUrls.get(track.id);
  if (existingBlobUrl) {
    URL.revokeObjectURL(existingBlobUrl);
  }
  const blobUrl = URL.createObjectURL(blob);
  offlineBlobUrls.set(track.id, blobUrl);

  const offlineTrack: Track = {
    ...track,
    permissions: {
      ...track.permissions,
      allowOfflineCache: true,
    },
  };

  const record: OfflineTrackRecord = {
    id: track.id,
    track: offlineTrack,
    savedAt: new Date().toISOString(),
    sizeBytes: blob.size,
  };

  // Update synchronous manifest
  const currentManifest = loadOfflineManifestSync().filter((r) => r.id !== track.id);
  const nextManifest = [record, ...currentManifest];
  saveOfflineManifestSync(nextManifest);

  // Persist binary Blob into IndexedDB
  const db = await openOfflineDb();
  if (db) {
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        const idbRecord: StoredIdbRecord = {
          ...record,
          blob,
        };
        store.put(idbRecord);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }

  return record;
}

/**
 * Removes a track from offline IndexedDB storage and revokes its cached object URL.
 */
export async function removeTrackFromOffline(trackId: string): Promise<void> {
  const existingUrl = offlineBlobUrls.get(trackId);
  if (existingUrl) {
    URL.revokeObjectURL(existingUrl);
    offlineBlobUrls.delete(trackId);
  }

  const nextManifest = loadOfflineManifestSync().filter((r) => r.id !== trackId);
  saveOfflineManifestSync(nextManifest);

  const db = await openOfflineDb();
  if (db) {
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        store.delete(trackId);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }
}

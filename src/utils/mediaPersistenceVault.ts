import { VideoImportTopology } from '../types/studio';

export interface PersistedVideoMetaRecord {
  clipId: string;
  projectId: string;
  fileName: string;
  mimeType: string;
  naturalDurationSec: number;
  width: number;
  height: number;
  assignedTargetId: string;
  orderIndex: number;
  topology: VideoImportTopology;
  autoSpeedAlign: boolean;
  savedAtMs: number;
  blob?: Blob;
}

export interface PersistedAudioMetaRecord {
  slotKey: string; // `${projectId}::narration_full` | `${projectId}::bgm_motif_${motifId}`
  projectId: string;
  role: 'narration_full' | 'bgm_motif';
  motifId?: string;
  fileName: string;
  mimeType: string;
  savedAtMs: number;
  blob: Blob;
}

const DB_NAME = 'flow_studio_media_vault_v71';
const DB_VERSION = 1;
const STORE_VIDEOS = 'project_videos';
const STORE_AUDIOS = 'project_audios';

function isIndexedDbAvailable(): boolean {
  return typeof window !== 'undefined' && typeof window.indexedDB !== 'undefined';
}

function openMediaVaultDb(): Promise<IDBDatabase | null> {
  if (!isIndexedDbAvailable()) return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_VIDEOS)) {
          const vs = db.createObjectStore(STORE_VIDEOS, { keyPath: 'vaultKey' });
          vs.createIndex('by_project', 'projectId', { unique: false });
        }
        if (!db.objectStoreNames.contains(STORE_AUDIOS)) {
          const as = db.createObjectStore(STORE_AUDIOS, { keyPath: 'slotKey' });
          as.createIndex('by_project', 'projectId', { unique: false });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function saveVideoBlobToIdbVault(record: PersistedVideoMetaRecord): Promise<boolean> {
  const db = await openMediaVaultDb();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_VIDEOS, 'readwrite');
      const store = tx.objectStore(STORE_VIDEOS);
      store.put({
        ...record,
        vaultKey: `${record.projectId}::${record.clipId}`,
      });
      tx.oncomplete = () => {
        db.close();
        resolve(true);
      };
      tx.onerror = () => {
        db.close();
        resolve(false);
      };
    } catch {
      db.close();
      resolve(false);
    }
  });
}

export async function loadProjectVideosFromIdbVault(
  projectId: string
): Promise<PersistedVideoMetaRecord[]> {
  if (!projectId) return [];
  const db = await openMediaVaultDb();
  if (!db) return [];
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_VIDEOS, 'readonly');
      const store = tx.objectStore(STORE_VIDEOS);
      const idx = store.index('by_project');
      const req = idx.getAll(IDBKeyRange.only(projectId));
      req.onsuccess = () => {
        const rows = (req.result || []) as PersistedVideoMetaRecord[];
        rows.sort((a, b) => (a.orderIndex ?? 0) - (b.orderIndex ?? 0));
        db.close();
        resolve(rows);
      };
      req.onerror = () => {
        db.close();
        resolve([]);
      };
    } catch {
      db.close();
      resolve([]);
    }
  });
}

export async function syncProjectVideoMetaInIdbVault(
  projectId: string,
  topology: VideoImportTopology,
  autoSpeedAlign: boolean,
  activeItems: Array<{ clipId: string; assignedTargetId: string; fileName: string }>
): Promise<void> {
  if (!projectId) return;
  const db = await openMediaVaultDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_VIDEOS, 'readwrite');
      const store = tx.objectStore(STORE_VIDEOS);
      const idx = store.index('by_project');
      const req = idx.getAll(IDBKeyRange.only(projectId));
      req.onsuccess = () => {
        const existing = (req.result || []) as Array<PersistedVideoMetaRecord & { vaultKey: string }>;
        const keepMap = new Map(activeItems.map((it, orderIndex) => [it.clipId, { ...it, orderIndex }]));
        for (const row of existing) {
          const matched = keepMap.get(row.clipId);
          if (!matched) {
            store.delete(row.vaultKey);
          } else {
            store.put({
              ...row,
              assignedTargetId: matched.assignedTargetId,
              fileName: matched.fileName || row.fileName,
              orderIndex: matched.orderIndex,
              topology,
              autoSpeedAlign,
            });
          }
        }
      };
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}

export async function clearProjectVideosFromIdbVault(projectId: string): Promise<void> {
  if (!projectId) return;
  const db = await openMediaVaultDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_VIDEOS, 'readwrite');
      const store = tx.objectStore(STORE_VIDEOS);
      const idx = store.index('by_project');
      const req = idx.getAllKeys(IDBKeyRange.only(projectId));
      req.onsuccess = () => {
        for (const key of req.result || []) {
          store.delete(key);
        }
      };
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}

export async function saveAudioBlobToIdbVault(params: {
  projectId: string;
  role: 'narration_full' | 'bgm_motif';
  motifId?: string;
  fileName: string;
  mimeType: string;
  blob: Blob;
}): Promise<boolean> {
  if (!params.projectId) return false;
  const db = await openMediaVaultDb();
  if (!db) return false;
  const slotKey =
    params.role === 'narration_full'
      ? `${params.projectId}::narration_full`
      : `${params.projectId}::bgm_motif_${params.motifId || 'M1'}`;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_AUDIOS, 'readwrite');
      const store = tx.objectStore(STORE_AUDIOS);
      const rec: PersistedAudioMetaRecord = {
        slotKey,
        projectId: params.projectId,
        role: params.role,
        motifId: params.motifId,
        fileName: params.fileName,
        mimeType: params.mimeType || 'audio/wav',
        savedAtMs: Date.now(),
        blob: params.blob,
      };
      store.put(rec);
      tx.oncomplete = () => {
        db.close();
        resolve(true);
      };
      tx.onerror = () => {
        db.close();
        resolve(false);
      };
    } catch {
      db.close();
      resolve(false);
    }
  });
}

export async function removeAudioSlotFromIdbVault(
  projectId: string,
  role: 'narration_full' | 'bgm_motif',
  motifId?: string
): Promise<void> {
  if (!projectId) return;
  const db = await openMediaVaultDb();
  if (!db) return;
  const slotKey =
    role === 'narration_full'
      ? `${projectId}::narration_full`
      : `${projectId}::bgm_motif_${motifId || 'M1'}`;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_AUDIOS, 'readwrite');
      tx.objectStore(STORE_AUDIOS).delete(slotKey);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}

export async function loadProjectAudiosFromIdbVault(
  projectId: string
): Promise<PersistedAudioMetaRecord[]> {
  if (!projectId) return [];
  const db = await openMediaVaultDb();
  if (!db) return [];
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_AUDIOS, 'readonly');
      const idx = tx.objectStore(STORE_AUDIOS).index('by_project');
      const req = idx.getAll(IDBKeyRange.only(projectId));
      req.onsuccess = () => {
        const rows = (req.result || []) as PersistedAudioMetaRecord[];
        db.close();
        resolve(rows);
      };
      req.onerror = () => {
        db.close();
        resolve([]);
      };
    } catch {
      db.close();
      resolve([]);
    }
  });
}

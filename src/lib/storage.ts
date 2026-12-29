import { createDefaultProfile, DEFAULT_PROTOCOL } from '../data/defaultProtocol';
import type {
  DailyLog,
  MilestoneState,
  PatientProfile,
  RehabBackupPayload,
  RehabProtocol,
} from '../types/rehab';

const DB_NAME = 'acl-rehab-ios-db';
const DB_VERSION = 1;
const META_STORE = 'meta';
const LOG_STORE = 'logs';
const FALLBACK_KEY = 'acl-rehab-ios-fallback-v1';

export interface PersistedState {
  profile: PatientProfile;
  protocol: RehabProtocol;
  logs: DailyLog[];
  milestones: MilestoneState;
}

export interface StorageHealth {
  engine: 'indexeddb' | 'localstorage-fallback' | 'memory';
  persisted: boolean | null;
  quotaBytes: number | null;
  usageBytes: number | null;
}

export interface RuntimeEnv {
  isIOS: boolean;
  isWeChat: boolean;
  isStandalonePWA: boolean;
  isOnline: boolean;
}

export function detectRuntimeEnvironment(): RuntimeEnv {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return { isIOS: false, isWeChat: false, isStandalonePWA: false, isOnline: true };
  }
  const ua = navigator.userAgent || '';
  const isIOS =
    /iPad|iPhone|iPod/.test(ua) ||
    (navigator.platform === 'MacIntel' && typeof navigator.maxTouchPoints === 'number' && navigator.maxTouchPoints > 1);
  const isWeChat = /MicroMessenger/i.test(ua);
  const navWithStandalone = navigator as Navigator & { standalone?: boolean };
  const isStandalonePWA =
    Boolean(navWithStandalone.standalone) ||
    (typeof window.matchMedia === 'function' && window.matchMedia('(display-mode: standalone)').matches);
  return {
    isIOS,
    isWeChat,
    isStandalonePWA,
    isOnline: navigator.onLine !== false,
  };
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(META_STORE)) {
        db.createObjectStore(META_STORE, { keyPath: 'key' });
      }
      if (!db.objectStoreNames.contains(LOG_STORE)) {
        db.createObjectStore(LOG_STORE, { keyPath: 'date' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Failed to open IndexedDB'));
  });
}

function readAllFromStore<T>(db: IDBDatabase, storeName: string): Promise<T[]> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const req = tx.objectStore(storeName).getAll();
    req.onsuccess = () => resolve((req.result ?? []) as T[]);
    req.onerror = () => reject(req.error ?? new Error(`Failed reading ${storeName}`));
  });
}

function writeMetaRecord(db: IDBDatabase, key: string, value: unknown): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(META_STORE, 'readwrite');
    tx.objectStore(META_STORE).put({ key, value });
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error(`Failed writing meta ${key}`));
  });
}

function writeLogRecord(db: IDBDatabase, log: DailyLog): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(LOG_STORE, 'readwrite');
    tx.objectStore(LOG_STORE).put(log);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error(`Failed writing log ${log.date}`));
  });
}

function deleteLogRecord(db: IDBDatabase, date: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(LOG_STORE, 'readwrite');
    tx.objectStore(LOG_STORE).delete(date);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error(`Failed deleting log ${date}`));
  });
}

function saveFallback(state: PersistedState): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(FALLBACK_KEY, JSON.stringify(state));
    }
  } catch {
    // 存储配额受限时忽略降级副本写入错误
  }
}

function loadFallback(): PersistedState | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(FALLBACK_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PersistedState>;
    if (!parsed.profile || !parsed.protocol || !Array.isArray(parsed.logs)) return null;
    return {
      profile: parsed.profile,
      protocol: parsed.protocol,
      logs: parsed.logs,
      milestones: parsed.milestones ?? { completedIds: {} },
    };
  } catch {
    return null;
  }
}

export function createInitialState(): PersistedState {
  return {
    profile: createDefaultProfile(),
    protocol: DEFAULT_PROTOCOL,
    logs: [],
    milestones: { completedIds: {} },
  };
}

export async function loadPersistedState(): Promise<{ state: PersistedState; engine: StorageHealth['engine'] }> {
  try {
    const db = await openDatabase();
    try {
      const metaRows = await readAllFromStore<{ key: string; value: unknown }>(db, META_STORE);
      const logs = await readAllFromStore<DailyLog>(db, LOG_STORE);
      const metaMap = new Map(metaRows.map((row) => [row.key, row.value]));

      const profile = (metaMap.get('profile') as PatientProfile | undefined) ?? createDefaultProfile();
      const protocol = (metaMap.get('protocol') as RehabProtocol | undefined) ?? DEFAULT_PROTOCOL;
      const milestones = (metaMap.get('milestones') as MilestoneState | undefined) ?? { completedIds: {} };

      const sortedLogs = [...logs].sort((a, b) => a.date.localeCompare(b.date));
      return {
        state: { profile, protocol, logs: sortedLogs, milestones },
        engine: 'indexeddb',
      };
    } finally {
      db.close();
    }
  } catch {
    const fallback = loadFallback();
    if (fallback) {
      return { state: fallback, engine: 'localstorage-fallback' };
    }
    return { state: createInitialState(), engine: typeof localStorage !== 'undefined' ? 'localstorage-fallback' : 'memory' };
  }
}

export async function saveProfile(profile: PatientProfile, fullStateForFallback?: PersistedState): Promise<void> {
  if (fullStateForFallback) saveFallback(fullStateForFallback);
  try {
    const db = await openDatabase();
    try {
      await writeMetaRecord(db, 'profile', profile);
    } finally {
      db.close();
    }
  } catch {
    // IndexedDB 不可用时已通过 fallback 留存
  }
}

export async function saveProtocol(protocol: RehabProtocol, fullStateForFallback?: PersistedState): Promise<void> {
  if (fullStateForFallback) saveFallback(fullStateForFallback);
  try {
    const db = await openDatabase();
    try {
      await writeMetaRecord(db, 'protocol', protocol);
    } finally {
      db.close();
    }
  } catch {
    // fallback handled above
  }
}

export async function saveMilestones(milestones: MilestoneState, fullStateForFallback?: PersistedState): Promise<void> {
  if (fullStateForFallback) saveFallback(fullStateForFallback);
  try {
    const db = await openDatabase();
    try {
      await writeMetaRecord(db, 'milestones', milestones);
    } finally {
      db.close();
    }
  } catch {
    // fallback handled above
  }
}

export async function saveDailyLog(log: DailyLog, fullStateForFallback?: PersistedState): Promise<void> {
  if (fullStateForFallback) saveFallback(fullStateForFallback);
  try {
    const db = await openDatabase();
    try {
      await writeLogRecord(db, log);
    } finally {
      db.close();
    }
  } catch {
    // fallback handled above
  }
}

export async function deleteDailyLog(date: string, fullStateForFallback?: PersistedState): Promise<void> {
  if (fullStateForFallback) saveFallback(fullStateForFallback);
  try {
    const db = await openDatabase();
    try {
      await deleteLogRecord(db, date);
    } finally {
      db.close();
    }
  } catch {
    // fallback handled above
  }
}

export async function replaceAllState(state: PersistedState): Promise<void> {
  saveFallback(state);
  try {
    const db = await openDatabase();
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction([META_STORE, LOG_STORE], 'readwrite');
        const meta = tx.objectStore(META_STORE);
        const logStore = tx.objectStore(LOG_STORE);
        meta.clear();
        logStore.clear();
        meta.put({ key: 'profile', value: state.profile });
        meta.put({ key: 'protocol', value: state.protocol });
        meta.put({ key: 'milestones', value: state.milestones });
        for (const log of state.logs) {
          logStore.put(log);
        }
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error ?? new Error('Failed replacing IndexedDB state'));
      });
    } finally {
      db.close();
    }
  } catch {
    // fallback handled above
  }
}

export async function requestPersistentStorage(engine: StorageHealth['engine']): Promise<StorageHealth> {
  let persisted: boolean | null = null;
  let quotaBytes: number | null = null;
  let usageBytes: number | null = null;

  if (typeof navigator !== 'undefined' && navigator.storage) {
    try {
      if (typeof navigator.storage.persisted === 'function') {
        persisted = await navigator.storage.persisted();
      }
      if (!persisted && typeof navigator.storage.persist === 'function') {
        persisted = await navigator.storage.persist();
      }
      if (typeof navigator.storage.estimate === 'function') {
        const est = await navigator.storage.estimate();
        quotaBytes = est.quota ?? null;
        usageBytes = est.usage ?? null;
      }
    } catch {
      // Safari 部分环境不支持 storage.estimate，保持 null 不中断业务
    }
  }

  return { engine, persisted, quotaBytes, usageBytes };
}

export function buildBackupPayload(state: PersistedState): RehabBackupPayload {
  return {
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    app: 'acl-rehab-ios',
    profile: state.profile,
    protocol: state.protocol,
    logs: state.logs,
    milestones: state.milestones,
  };
}

export function validateAndParseBackup(rawJson: string): PersistedState {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    throw new Error('备份内容不是合法的 JSON 格式，请检查是否完整复制。');
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('备份结构无效。');
  }

  const candidate = parsed as Partial<RehabBackupPayload>;
  if (candidate.app !== 'acl-rehab-ios' || candidate.schemaVersion !== 1) {
    throw new Error('不是本应用生成的有效备份文件（版本号或标识不匹配）。');
  }
  if (!candidate.profile || typeof candidate.profile !== 'object') {
    throw new Error('备份中缺少患者手术档案（profile）。');
  }
  if (!candidate.protocol || !Array.isArray(candidate.protocol.phases) || candidate.protocol.phases.length === 0) {
    throw new Error('备份中缺少有效的康复协议（protocol）。');
  }
  if (!Array.isArray(candidate.logs)) {
    throw new Error('备份中的打卡记录（logs）格式异常。');
  }

  return {
    profile: { ...createDefaultProfile(), ...candidate.profile },
    protocol: candidate.protocol,
    logs: candidate.logs.filter((item): item is DailyLog => Boolean(item && typeof item.date === 'string')),
    milestones:
      candidate.milestones && typeof candidate.milestones.completedIds === 'object'
        ? candidate.milestones
        : { completedIds: {} },
  };
}

export function validateProtocolJson(rawJson: string): RehabProtocol {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    throw new Error('康复协议 JSON 语法无效，请检查格式。');
  }
  const candidate = parsed as Partial<RehabProtocol>;
  if (!candidate || typeof candidate !== 'object' || !Array.isArray(candidate.phases) || candidate.phases.length === 0) {
    throw new Error('协议必须包含至少一个康复阶段（phases）。');
  }
  for (const phase of candidate.phases) {
    if (!phase.id || !phase.title || !Array.isArray(phase.exercises)) {
      throw new Error('协议中存在缺少 id、title 或 exercises 的阶段条目。');
    }
  }
  return {
    protocolVersion: candidate.protocolVersion || 'custom-1.0',
    sourceName: candidate.sourceName || '自定义主刀医嘱协议',
    updatedAt: candidate.updatedAt || new Date().toISOString().slice(0, 10),
    disclaimer: candidate.disclaimer || DEFAULT_PROTOCOL.disclaimer,
    redFlags: Array.isArray(candidate.redFlags) && candidate.redFlags.length > 0 ? candidate.redFlags : DEFAULT_PROTOCOL.redFlags,
    phases: candidate.phases,
  };
}

export function encodeRecoveryCode(state: PersistedState): string {
  const json = JSON.stringify(buildBackupPayload(state));
  const bytes = new TextEncoder().encode(json);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return `ACL1:${btoa(binary)}`;
}

export function decodeRecoveryCode(code: string): PersistedState {
  const trimmed = code.trim();
  if (!trimmed.startsWith('ACL1:')) {
    throw new Error('恢复码格式不正确（应以 ACL1: 开头）。');
  }
  try {
    const binary = atob(trimmed.slice(5));
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    const json = new TextDecoder().decode(bytes);
    return validateAndParseBackup(json);
  } catch (err) {
    if (err instanceof Error && err.message.includes('备份')) {
      throw err;
    }
    throw new Error('恢复码解析失败，可能已被截断或包含多余字符。');
  }
}

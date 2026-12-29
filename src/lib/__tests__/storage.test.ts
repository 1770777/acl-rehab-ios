import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { createEmptyDailyLog } from '../rehabEngine';
import {
  buildBackupPayload,
  createInitialState,
  decodeRecoveryCode,
  deleteDailyLog,
  encodeRecoveryCode,
  loadPersistedState,
  replaceAllState,
  saveDailyLog,
  validateAndParseBackup,
  validateProtocolJson,
} from '../storage';

describe('storage & backup resilience', () => {
  it('persists and reloads state cleanly through IndexedDB', async () => {
    const initial = createInitialState();
    initial.profile.hasMeniscusRepair = true;
    initial.profile.doctorNotes = '术后 4 周内屈膝不超过 90°';

    await replaceAllState(initial);

    const log = {
      ...createEmptyDailyLog('2026-12-29', 'prehab'),
      extensionDeficitDeg: 0,
      flexionDeg: 118,
      painVas: 2,
    };
    await saveDailyLog(log);

    const loaded = await loadPersistedState();
    expect(loaded.engine).toBe('indexeddb');
    expect(loaded.state.profile.hasMeniscusRepair).toBe(true);
    expect(loaded.state.profile.doctorNotes).toBe('术后 4 周内屈膝不超过 90°');
    expect(loaded.state.logs).toHaveLength(1);
    expect(loaded.state.logs[0].flexionDeg).toBe(118);

    // 删除指定日期记录时仅清空当天，保留其他历史日期与档案
    const yesterday = {
      ...createEmptyDailyLog('2026-12-28', 'prehab'),
      flexionDeg: 112,
    };
    await saveDailyLog(yesterday);
    await deleteDailyLog('2026-12-29');
    const afterDeleteToday = await loadPersistedState();
    expect(afterDeleteToday.state.logs).toHaveLength(1);
    expect(afterDeleteToday.state.logs[0].date).toBe('2026-12-28');
    expect(afterDeleteToday.state.profile.hasMeniscusRepair).toBe(true);
  });

  it('round-trips JSON backup and recovery code and rejects corrupted input', () => {
    const state = createInitialState();
    state.logs.push({
      ...createEmptyDailyLog('2026-12-29', 'prehab'),
      flexionDeg: 122,
      note: '测试中文备注',
    });

    const json = JSON.stringify(buildBackupPayload(state));
    const parsedJson = validateAndParseBackup(json);
    expect(parsedJson.logs[0].note).toBe('测试中文备注');

    const code = encodeRecoveryCode(state);
    expect(code.startsWith('ACL1:')).toBe(true);
    const decoded = decodeRecoveryCode(code);
    expect(decoded.logs[0].flexionDeg).toBe(122);
    expect(decoded.logs[0].note).toBe('测试中文备注');

    expect(() => validateAndParseBackup('{invalid')).toThrow();
    expect(() => validateAndParseBackup(JSON.stringify({ app: 'other', schemaVersion: 1 }))).toThrow();
    expect(() => decodeRecoveryCode('WRONG:123')).toThrow();
    expect(() => validateProtocolJson(JSON.stringify({ phases: [] }))).toThrow();
  });
});

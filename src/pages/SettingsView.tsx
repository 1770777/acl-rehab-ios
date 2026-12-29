import { useRef, useState } from 'react';
import { DEFAULT_PROTOCOL } from '../data/defaultProtocol';
import { GRAFT_LABELS } from '../lib/rehabEngine';
import {
  buildBackupPayload,
  decodeRecoveryCode,
  encodeRecoveryCode,
  type PersistedState,
  type RuntimeEnv,
  type StorageHealth,
  validateAndParseBackup,
  validateProtocolJson,
} from '../lib/storage';
import type { GraftType, PatientProfile, RehabProtocol } from '../types/rehab';
import { IconAlert, IconChevron, IconCopy, IconDownload } from '../components/Icons';

interface SettingsViewProps {
  today: string;
  hasTodayData: boolean;
  state: PersistedState;
  storageHealth: StorageHealth;
  runtimeEnv: RuntimeEnv;
  onUpdateProfile: (patch: Partial<PatientProfile>) => void;
  onReplaceProtocol: (protocol: RehabProtocol) => void;
  onRestoreBackup: (nextState: PersistedState) => void;
  onClearTodayData: () => void;
  onResetAllData: () => void;
  onNotify: (msg: string) => void;
}

const GRAFT_TYPES: GraftType[] = ['unknown', 'hamstring', 'patellar', 'quadriceps', 'allograft'];

export function SettingsView({
  today,
  hasTodayData,
  state,
  storageHealth,
  runtimeEnv,
  onUpdateProfile,
  onReplaceProtocol,
  onRestoreBackup,
  onClearTodayData,
  onResetAllData,
  onNotify,
}: SettingsViewProps) {
  const { profile, protocol, logs } = state;
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [recoveryInput, setRecoveryInput] = useState('');
  const [protocolEditorOpen, setProtocolEditorOpen] = useState(false);
  const [protocolDraft, setProtocolDraft] = useState('');
  const [confirmClearToday, setConfirmClearToday] = useState(false);
  const [confirmClearAll, setConfirmClearAll] = useState(false);

  const backupFileInputRef = useRef<HTMLInputElement | null>(null);

  const handleModeChange = (mode: 'prehab' | 'postop') => {
    if (mode === 'prehab') {
      onUpdateProfile({ mode: 'prehab', activePhaseId: 'prehab' });
      onNotify('已切回术前准备期');
    } else {
      onUpdateProfile({
        mode: 'postop',
        activePhaseId: profile.activePhaseId === 'prehab' ? 'phase-1' : profile.activePhaseId,
      });
      onNotify('已切换到术后康复，记得填一下手术日期');
    }
  };

  const handleExportJsonFile = () => {
    const payload = buildBackupPayload(state);
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `acl-rehab-backup-${today}.json`;
    a.click();
    URL.revokeObjectURL(url);
    onNotify('已导出备份文件');
  };

  const handleCopyRecoveryCode = async () => {
    const code = encodeRecoveryCode(state);
    try {
      await navigator.clipboard.writeText(code);
      onNotify('备份码已复制，发到微信“文件传输助手”保存即可');
    } catch {
      setAdvancedOpen(true);
      setRecoveryInput(code);
      onNotify('请长按下方输入框手动复制备份码');
    }
  };

  const handleImportRecoveryText = () => {
    const raw = recoveryInput.trim();
    if (!raw) {
      onNotify('请先粘贴备份码或备份内容');
      return;
    }
    try {
      const next = raw.startsWith('ACL1:') ? decodeRecoveryCode(raw) : validateAndParseBackup(raw);
      onRestoreBackup(next);
      setRecoveryInput('');
      onNotify(`已恢复 ${next.logs.length} 天记录`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : '恢复失败，请检查内容是否完整');
    }
  };

  const handleImportJsonFile = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const next = validateAndParseBackup(String(reader.result ?? ''));
        onRestoreBackup(next);
        onNotify(`已恢复 ${next.logs.length} 天记录`);
      } catch (err) {
        onNotify(err instanceof Error ? err.message : '备份文件格式不对');
      }
    };
    reader.readAsText(file, 'utf-8');
  };

  const handleOpenProtocolEditor = () => {
    setProtocolDraft(JSON.stringify(protocol, null, 2));
    setProtocolEditorOpen((v) => !v);
  };

  const handleApplyProtocolJson = () => {
    try {
      const validated = validateProtocolJson(protocolDraft);
      onReplaceProtocol(validated);
      setProtocolEditorOpen(false);
      onNotify('已换上自定义医院康复方案');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : '方案格式有误');
    }
  };

  return (
    <>
      {/* 1. 核心手术情况 */}
      <section className="panel" aria-label="手术情况">
        <div className="section-head">
          <h2 className="section-title">手术情况</h2>
          <span className="section-meta">随时可改</span>
        </div>

        <div className="field">
          <span className="field-label">现在做完手术了吗？</span>
          <div className="segmented" role="group" aria-label="手术状态">
            <button
              type="button"
              className={`segmented-item ${profile.mode === 'prehab' ? 'segmented-item--active' : ''}`}
              onClick={() => handleModeChange('prehab')}
            >
              还没做手术
            </button>
            <button
              type="button"
              className={`segmented-item ${profile.mode === 'postop' ? 'segmented-item--active' : ''}`}
              onClick={() => handleModeChange('postop')}
            >
              已经做完手术
            </button>
          </div>
        </div>

        <div className="field">
          <label htmlFor="surgery-date" className="field-label">
            {profile.mode === 'prehab' ? '预计手术日期（可空着）' : '手术日期'}
          </label>
          <input
            id="surgery-date"
            type="date"
            className="input tabular"
            value={profile.surgeryDate ?? ''}
            onChange={(e) => onUpdateProfile({ surgeryDate: e.target.value || null })}
          />
        </div>

        <div className="field">
          <span className="field-label">哪条腿</span>
          <div className="segmented" role="group" aria-label="患侧选择">
            <button
              type="button"
              className={`segmented-item ${profile.affectedSide === 'left' ? 'segmented-item--active' : ''}`}
              onClick={() => onUpdateProfile({ affectedSide: 'left' })}
            >
              左腿
            </button>
            <button
              type="button"
              className={`segmented-item ${profile.affectedSide === 'right' ? 'segmented-item--active' : ''}`}
              onClick={() => onUpdateProfile({ affectedSide: 'right' })}
            >
              右腿
            </button>
          </div>
        </div>

        <div className="switch-row" style={{ marginTop: 14 }}>
          <div style={{ flex: 1 }}>
            <div className="field-label">有没有缝半月板？</div>
            <div className="field-hint">开启后早期弯腿锁在 90° 内，并暂停微蹲。</div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={profile.hasMeniscusRepair}
            className={`switch-track ${profile.hasMeniscusRepair ? 'switch-track--on' : ''}`}
            onClick={() => {
              const next = !profile.hasMeniscusRepair;
              onUpdateProfile({ hasMeniscusRepair: next });
              onNotify(next ? '已打开半月板保护（早期弯腿限 90°）' : '已关闭半月板保护');
            }}
          >
            <span className="switch-thumb" />
          </button>
        </div>
      </section>

      {/* 2. 数据备份与清空（直达清空今日 / 清空全部） */}
      <section className="panel" aria-label="备份与清空数据">
        <div className="section-head">
          <h3 className="section-title">本机数据管理</h3>
          <span className="section-meta tabular">已存 {logs.length} 天</span>
        </div>
        <p className="muted small" style={{ margin: '0 0 12px' }}>
          记录只存在你手机本地，建议每周点一次备份发给自己微信留底。
        </p>

        <div className="row">
          <button type="button" className="btn btn--primary btn--full" onClick={handleCopyRecoveryCode}>
            <IconCopy size={16} />
            复制备份码
          </button>
          <button type="button" className="btn btn--secondary btn--full" onClick={handleExportJsonFile}>
            <IconDownload size={16} />
            存成文件
          </button>
        </div>

        <div className="divider" />

        {/* 清空今天数据 */}
        <div className="row-between" style={{ padding: '4px 0' }}>
          <div>
            <div className="field-label">清空今天数据</div>
            <div className="field-hint">只删今日（{today}）打卡和角度，保留历史</div>
          </div>
          {!confirmClearToday ? (
            <button
              type="button"
              className="btn btn--secondary btn--sm"
              disabled={!hasTodayData}
              onClick={() => {
                setConfirmClearToday(true);
                setConfirmClearAll(false);
              }}
            >
              清空今天
            </button>
          ) : (
            <div className="row" style={{ gap: 6 }}>
              <button
                type="button"
                className="btn btn--danger btn--sm"
                onClick={() => {
                  onClearTodayData();
                  setConfirmClearToday(false);
                }}
              >
                确认清空
              </button>
              <button type="button" className="btn btn--ghost btn--sm" onClick={() => setConfirmClearToday(false)}>
                取消
              </button>
            </div>
          )}
        </div>

        <div className="divider" />

        {/* 清空全部数据 */}
        <div className="row-between" style={{ padding: '4px 0' }}>
          <div>
            <div className="field-label" style={{ color: 'var(--danger-text)' }}>
              清空全部数据
            </div>
            <div className="field-hint">删除全部历史打卡与手术设置</div>
          </div>
          {!confirmClearAll ? (
            <button
              type="button"
              className="btn btn--danger btn--sm"
              onClick={() => {
                setConfirmClearAll(true);
                setConfirmClearToday(false);
              }}
            >
              清空全部
            </button>
          ) : (
            <div className="row" style={{ gap: 6 }}>
              <button
                type="button"
                className="btn btn--danger btn--sm"
                onClick={() => {
                  onResetAllData();
                  setConfirmClearAll(false);
                }}
              >
                确认清空
              </button>
              <button type="button" className="btn btn--ghost btn--sm" onClick={() => setConfirmClearAll(false)}>
                取消
              </button>
            </div>
          )}
        </div>

        {confirmClearAll && (
          <div className="banner banner--danger" style={{ marginTop: 10, padding: '8px 10px' }}>
            <IconAlert size={16} className="banner-icon" />
            <div className="banner-body small">清空全部数据后无法找回，建议先点上方“复制备份码”。</div>
          </div>
        )}
      </section>

      {/* 3. iPhone 添加到桌面 */}
      <section className="panel" aria-label="添加到桌面指南">
        <h3 className="section-title" style={{ marginBottom: 6 }}>
          放到 iPhone 桌面像 App 一样用
        </h3>
        <ol className="exercise-cue-list" style={{ marginTop: 0, paddingLeft: 18 }}>
          <li>微信里点右上角“···” → 选<strong>在默认浏览器（Safari）打开</strong>。</li>
          <li>点 Safari 底部<strong>分享按钮</strong> → 选<strong>添加到主屏幕</strong>。</li>
        </ol>
      </section>

      {/* 4. 折叠的高级工具 */}
      <section className="panel panel--flush" aria-label="更多设置与医嘱导入">
        <button
          type="button"
          className="row-between"
          style={{ width: '100%', padding: '14px 16px' }}
          onClick={() => setAdvancedOpen((v) => !v)}
        >
          <span style={{ fontWeight: 600, fontSize: 14, color: 'var(--ink-secondary)' }}>
            更多设置（恢复备份 / 医院医嘱备注与导入）
          </span>
          <IconChevron
            size={18}
            style={{
              color: 'var(--ink-muted)',
              transform: advancedOpen ? 'rotate(180deg)' : 'rotate(0deg)',
              transition: 'transform 160ms ease',
            }}
          />
        </button>

        {advancedOpen && (
          <div className="stack-md" style={{ padding: '12px 16px 16px', borderTop: '1px solid var(--border-hairline)' }}>
            <div className="field">
              <label htmlFor="graft-type" className="field-label">
                移植物类型（出院小结查看）
              </label>
              <select
                id="graft-type"
                className="select"
                value={profile.graftType}
                onChange={(e) => onUpdateProfile({ graftType: e.target.value as GraftType })}
              >
                {GRAFT_TYPES.map((g) => (
                  <option key={g} value={g}>
                    {GRAFT_LABELS[g]}
                  </option>
                ))}
              </select>
            </div>

            <div className="field" style={{ marginTop: 0 }}>
              <label htmlFor="brace-limit" className="field-label">
                支具角度与医生叮嘱
              </label>
              <input
                id="brace-limit"
                type="text"
                className="input"
                placeholder="例如：术后 2 周内支具锁 0°"
                value={profile.braceRangeLimit}
                onChange={(e) => onUpdateProfile({ braceRangeLimit: e.target.value })}
              />
            </div>

            <div className="field" style={{ marginTop: 0 }}>
              <label htmlFor="doctor-notes" className="field-label">
                其他医嘱备注（会带进复诊摘要）
              </label>
              <textarea
                id="doctor-notes"
                className="textarea"
                placeholder="术后可以把复诊日期或特殊禁忌写在这里..."
                value={profile.doctorNotes}
                onChange={(e) => onUpdateProfile({ doctorNotes: e.target.value })}
              />
            </div>

            <div className="divider" style={{ margin: '4px 0' }} />

            <div className="field" style={{ marginTop: 0 }}>
              <label htmlFor="restore-input" className="field-label">
                恢复之前的备份
              </label>
              <textarea
                id="restore-input"
                className="textarea mono"
                style={{ fontSize: 12 }}
                placeholder="粘贴之前复制的备份码（ACL1:...）"
                value={recoveryInput}
                onChange={(e) => setRecoveryInput(e.target.value)}
              />
              <div className="row">
                <button type="button" className="btn btn--secondary btn--full" onClick={handleImportRecoveryText}>
                  从粘贴内容恢复
                </button>
                <button type="button" className="btn btn--ghost" onClick={() => backupFileInputRef.current?.click()}>
                  选文件
                </button>
                <input
                  ref={backupFileInputRef}
                  type="file"
                  accept="application/json,.json"
                  style={{ display: 'none' }}
                  onChange={(e) => {
                    handleImportJsonFile(e.target.files?.[0]);
                    e.target.value = '';
                  }}
                />
              </div>
            </div>

            <div className="divider" style={{ margin: '4px 0' }} />

            <div className="stack-sm">
              <div className="field-label">按医院纸质单定制方案</div>
              <div className="row">
                <button type="button" className="btn btn--secondary btn--sm" onClick={handleOpenProtocolEditor}>
                  {protocolEditorOpen ? '收起方案代码' : '导入/编辑方案'}
                </button>
                <button
                  type="button"
                  className="btn btn--ghost btn--sm"
                  onClick={() => {
                    onReplaceProtocol(DEFAULT_PROTOCOL);
                    setProtocolDraft(JSON.stringify(DEFAULT_PROTOCOL, null, 2));
                    onNotify('已恢复默认康复方案');
                  }}
                >
                  恢复默认方案
                </button>
              </div>
              {protocolEditorOpen && (
                <div className="stack-sm">
                  <textarea
                    className="textarea mono"
                    style={{ minHeight: 160, fontSize: 11.5 }}
                    value={protocolDraft}
                    onChange={(e) => setProtocolDraft(e.target.value)}
                    aria-label="自定义康复方案"
                  />
                  <button type="button" className="btn btn--primary btn--sm" onClick={handleApplyProtocolJson}>
                    校验并应用
                  </button>
                </div>
              )}
            </div>

            <div className="small muted">
              本机存储：{storageHealth.engine} ·{' '}
              {runtimeEnv.isStandalonePWA ? '主屏幕独立模式' : runtimeEnv.isWeChat ? '微信内置浏览器' : '浏览器模式'}
            </div>
          </div>
        )}
      </section>
    </>
  );
}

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
import { IconAlert, IconCopy, IconDownload, IconShield } from '../components/Icons';

interface SettingsViewProps {
  state: PersistedState;
  storageHealth: StorageHealth;
  runtimeEnv: RuntimeEnv;
  onUpdateProfile: (patch: Partial<PatientProfile>) => void;
  onReplaceProtocol: (protocol: RehabProtocol) => void;
  onRestoreBackup: (nextState: PersistedState) => void;
  onResetAllData: () => void;
  onNotify: (msg: string) => void;
}

const GRAFT_TYPES: GraftType[] = ['unknown', 'hamstring', 'patellar', 'quadriceps', 'allograft'];

export function SettingsView({
  state,
  storageHealth,
  runtimeEnv,
  onUpdateProfile,
  onReplaceProtocol,
  onRestoreBackup,
  onResetAllData,
  onNotify,
}: SettingsViewProps) {
  const { profile, protocol, logs } = state;
  const [recoveryInput, setRecoveryInput] = useState('');
  const [protocolEditorOpen, setProtocolEditorOpen] = useState(false);
  const [protocolDraft, setProtocolDraft] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);

  const backupFileInputRef = useRef<HTMLInputElement | null>(null);

  const handleModeChange = (mode: 'prehab' | 'postop') => {
    if (mode === 'prehab') {
      onUpdateProfile({ mode: 'prehab', activePhaseId: 'prehab' });
      onNotify('已切换为术前准备期（Pre-hab）');
    } else {
      onUpdateProfile({
        mode: 'postop',
        activePhaseId: profile.activePhaseId === 'prehab' ? 'phase-1' : profile.activePhaseId,
      });
      onNotify('已切换为术后康复模式，请填写手术日期与半月板情况');
    }
  };

  const handleExportJsonFile = () => {
    const payload = buildBackupPayload(state);
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `acl-rehab-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    onNotify('已导出完整 JSON 备份文件');
  };

  const handleCopyRecoveryCode = async () => {
    const code = encodeRecoveryCode(state);
    try {
      await navigator.clipboard.writeText(code);
      onNotify('已复制恢复码，建议发到微信“文件传输助手”留底');
    } catch {
      setRecoveryInput(code);
      onNotify('剪贴板受限，已将恢复码填入下方输入框供手动复制');
    }
  };

  const handleImportRecoveryText = () => {
    const raw = recoveryInput.trim();
    if (!raw) {
      onNotify('请先粘贴恢复码或 JSON 备份内容');
      return;
    }
    try {
      const next = raw.startsWith('ACL1:') ? decodeRecoveryCode(raw) : validateAndParseBackup(raw);
      onRestoreBackup(next);
      setRecoveryInput('');
      onNotify(`备份恢复成功，共恢复 ${next.logs.length} 天记录`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : '恢复失败，备份内容格式有误');
    }
  };

  const handleImportJsonFile = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const text = String(reader.result ?? '');
        const next = validateAndParseBackup(text);
        onRestoreBackup(next);
        onNotify(`备份文件导入成功，共恢复 ${next.logs.length} 天记录`);
      } catch (err) {
        onNotify(err instanceof Error ? err.message : '备份文件校验失败');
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
      onNotify(`已载入医嘱协议：${validated.sourceName}`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : '协议 JSON 校验失败');
    }
  };

  const handleResetDefaultProtocol = () => {
    onReplaceProtocol(DEFAULT_PROTOCOL);
    setProtocolDraft(JSON.stringify(DEFAULT_PROTOCOL, null, 2));
    onNotify('已恢复默认循证 ACL 康复协议');
  };

  return (
    <>
      {/* 手术与医嘱档案 */}
      <section className="panel" aria-label="手术与医嘱档案">
        <div className="section-head">
          <h2 className="section-title">手术与医嘱档案</h2>
          <span className="section-meta">术后随时更新</span>
        </div>

        <div className="field">
          <span className="field-label">当前所处时期</span>
          <div className="segmented" role="group" aria-label="术前或术后模式">
            <button
              type="button"
              className={`segmented-item ${profile.mode === 'prehab' ? 'segmented-item--active' : ''}`}
              onClick={() => handleModeChange('prehab')}
            >
              术前准备期（未手术）
            </button>
            <button
              type="button"
              className={`segmented-item ${profile.mode === 'postop' ? 'segmented-item--active' : ''}`}
              onClick={() => handleModeChange('postop')}
            >
              术后康复期
            </button>
          </div>
        </div>

        <div className="field">
          <div className="field-label-row">
            <label htmlFor="surgery-date" className="field-label">
              {profile.mode === 'prehab' ? '预计手术日期（选填）' : '实际手术日期'}
            </label>
            <span className="field-hint">用于计算术前倒计时 / 术后天数</span>
          </div>
          <input
            id="surgery-date"
            type="date"
            className="input tabular"
            value={profile.surgeryDate ?? ''}
            onChange={(e) => onUpdateProfile({ surgeryDate: e.target.value || null })}
          />
        </div>

        <div className="field">
          <span className="field-label">患侧膝关节</span>
          <div className="segmented" role="group" aria-label="患侧选择">
            <button
              type="button"
              className={`segmented-item ${profile.affectedSide === 'left' ? 'segmented-item--active' : ''}`}
              onClick={() => onUpdateProfile({ affectedSide: 'left' })}
            >
              左膝
            </button>
            <button
              type="button"
              className={`segmented-item ${profile.affectedSide === 'right' ? 'segmented-item--active' : ''}`}
              onClick={() => onUpdateProfile({ affectedSide: 'right' })}
            >
              右膝
            </button>
          </div>
        </div>

        <div className="switch-row" style={{ marginTop: 14 }}>
          <div style={{ flex: 1 }}>
            <div className="field-label">合并半月板缝合保护</div>
            <div className="field-hint">
              开启后：自动启用早期 90° 屈膝上限提醒，暂停阶段二负重微蹲与单腿站立，严格遵循保护边界。
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={profile.hasMeniscusRepair}
            className={`switch-track ${profile.hasMeniscusRepair ? 'switch-track--on' : ''}`}
            onClick={() => {
              const next = !profile.hasMeniscusRepair;
              onUpdateProfile({ hasMeniscusRepair: next });
              onNotify(next ? '已开启半月板缝合保护规则' : '已关闭半月板缝合保护规则');
            }}
          >
            <span className="switch-thumb" />
          </button>
        </div>

        <div className="field" style={{ marginTop: 10 }}>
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

        <div className="field">
          <label htmlFor="brace-limit" className="field-label">
            支具角度与负重医嘱摘要
          </label>
          <input
            id="brace-limit"
            type="text"
            className="input"
            placeholder="例如：术后 0–2 周支具锁定 0°，仅双拐点地"
            value={profile.braceRangeLimit}
            onChange={(e) => onUpdateProfile({ braceRangeLimit: e.target.value })}
          />
        </div>

        <div className="field">
          <label htmlFor="doctor-notes" className="field-label">
            主刀医生 / 康复师补充医嘱
          </label>
          <textarea
            id="doctor-notes"
            className="textarea"
            placeholder="术后拿到医院纸质康复单后，可把关键复诊日期、特殊禁忌记在这里，复诊摘要会自动带上。"
            value={profile.doctorNotes}
            onChange={(e) => onUpdateProfile({ doctorNotes: e.target.value })}
          />
        </div>
      </section>

      {/* 本机数据安全与防丢失中心 */}
      <section className="panel" aria-label="本机数据留存与备份">
        <div className="section-head">
          <h3 className="section-title">本机数据留存与防丢失</h3>
          <span className="badge badge--ok">纯本机存储</span>
        </div>

        <div className="banner banner--info" style={{ marginBottom: 12 }}>
          <IconShield size={18} className="banner-icon" />
          <div className="banner-body small">
            <div>
              存储引擎：<strong className="mono">{storageHealth.engine}</strong> · 已存打卡：
              <strong className="tabular">{logs.length} 天</strong>
            </div>
            <div>
              持久化保护：
              <strong>
                {storageHealth.persisted === true
                  ? '已获系统持久化授权'
                  : storageHealth.persisted === false
                    ? '未授权（建议添加到 iPhone 主屏幕防清理）'
                    : '浏览器默认托管（建议定期导出备份）'}
              </strong>
            </div>
            <div>
              运行容器：
              <strong>
                {runtimeEnv.isWeChat
                  ? '微信内置浏览器（高丢数风险，请切至 Safari）'
                  : runtimeEnv.isStandalonePWA
                    ? '主屏幕独立模式（最稳定）'
                    : '普通浏览器标签页'}
              </strong>
            </div>
          </div>
        </div>

        <div className="stack-sm">
          <div className="row">
            <button type="button" className="btn btn--primary btn--full" onClick={handleCopyRecoveryCode}>
              <IconCopy size={16} />
              复制备份恢复码
            </button>
            <button type="button" className="btn btn--secondary btn--full" onClick={handleExportJsonFile}>
              <IconDownload size={16} />
              导出 JSON 文件
            </button>
          </div>
          <p className="muted small" style={{ margin: 0 }}>
            建议每周点击一次“复制备份恢复码”并发送到微信“文件传输助手”，即使换手机或清空浏览器缓存也能 10 秒完整恢复。
          </p>

          <div className="divider" />

          <div className="field">
            <label htmlFor="restore-input" className="field-label">
              从恢复码或备份文件恢复
            </label>
            <textarea
              id="restore-input"
              className="textarea mono"
              style={{ fontSize: 12 }}
              placeholder="在此粘贴 ACL1:... 恢复码，或 JSON 备份文本"
              value={recoveryInput}
              onChange={(e) => setRecoveryInput(e.target.value)}
            />
            <div className="row">
              <button type="button" className="btn btn--secondary btn--full" onClick={handleImportRecoveryText}>
                校验并恢复粘贴内容
              </button>
              <button
                type="button"
                className="btn btn--ghost"
                onClick={() => backupFileInputRef.current?.click()}
              >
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
        </div>
      </section>

      {/* 医院医嘱 JSON 协议覆盖 */}
      <section className="panel" aria-label="自定义医院康复协议">
        <div className="section-head">
          <h3 className="section-title">主刀医嘱协议配置（JSON）</h3>
          <span className="section-meta">{protocol.protocolVersion}</span>
        </div>
        <p className="muted small" style={{ margin: '0 0 10px' }}>
          当前使用：{protocol.sourceName}。术后拿到主刀医院纸质康复单后，可直接在此导入定制 JSON 协议覆盖默认动作库，无需改代码。
        </p>
        <div className="row">
          <button type="button" className="btn btn--secondary btn--sm" onClick={handleOpenProtocolEditor}>
            {protocolEditorOpen ? '收起协议编辑器' : '查看 / 覆盖协议 JSON'}
          </button>
          <button type="button" className="btn btn--ghost btn--sm" onClick={handleResetDefaultProtocol}>
            恢复默认循证模板
          </button>
        </div>

        {protocolEditorOpen && (
          <div className="stack-sm" style={{ marginTop: 12 }}>
            <textarea
              className="textarea mono"
              style={{ minHeight: 200, fontSize: 11.5 }}
              value={protocolDraft}
              onChange={(e) => setProtocolDraft(e.target.value)}
              aria-label="康复协议 JSON 内容"
            />
            <button type="button" className="btn btn--primary btn--sm" onClick={handleApplyProtocolJson}>
              校验并应用此协议
            </button>
          </div>
        )}
      </section>

      {/* iOS 添加到主屏幕指引 */}
      <section className="panel" aria-label="iPhone 添加到主屏幕步骤">
        <h3 className="section-title" style={{ marginBottom: 8 }}>
          iPhone 稳定使用指南（防丢数据）
        </h3>
        <ol className="exercise-cue-list" style={{ marginTop: 0, paddingLeft: 18 }}>
          <li>若是从微信收到本链接，先点右上角“···”选择<strong>在默认浏览器（Safari）中打开</strong>。</li>
          <li>在 Safari 底部工具栏点击中间的<strong>分享图标（方框带向上箭头）</strong>。</li>
          <li>向下滑动选择<strong>添加到主屏幕</strong>，以后直接像 App 一样从桌面图标点开，支持离线且数据更持久。</li>
        </ol>
      </section>

      {/* 危险操作区 */}
      <section className="panel" aria-label="重置本地数据">
        <div className="row-between">
          <div>
            <div className="field-label" style={{ color: 'var(--danger-text)' }}>
              清空本机全部记录
            </div>
            <div className="field-hint">不可撤销，操作前请先复制恢复码。</div>
          </div>
          {!confirmClear ? (
            <button type="button" className="btn btn--danger btn--sm" onClick={() => setConfirmClear(true)}>
              清空数据
            </button>
          ) : (
            <div className="row" style={{ gap: 6 }}>
              <button
                type="button"
                className="btn btn--danger btn--sm"
                onClick={() => {
                  onResetAllData();
                  setConfirmClear(false);
                }}
              >
                确认清空
              </button>
              <button type="button" className="btn btn--ghost btn--sm" onClick={() => setConfirmClear(false)}>
                取消
              </button>
            </div>
          )}
        </div>
        {confirmClear && (
          <div className="banner banner--danger" style={{ marginTop: 10, padding: '8px 10px' }}>
            <IconAlert size={16} className="banner-icon" />
            <div className="banner-body small">将清除全部打卡、角度曲线、里程碑与档案并恢复初始状态。</div>
          </div>
        )}
      </section>
    </>
  );
}

import { useState } from 'react';
import {
  buildClinicSummaryText,
  createEmptyDailyLog,
  getEffectiveFlexionTarget,
  getPhaseById,
  SWELLING_LABELS,
} from '../lib/rehabEngine';
import { renderClinicSummaryPng } from '../lib/reportCard';
import type {
  DailyLog,
  PatientProfile,
  RehabProtocol,
  SorenessEvaluation,
  SwellingLevel,
} from '../types/rehab';
import { GoniometerModal, type GoniometerMode } from '../components/GoniometerModal';
import { TrendChart } from '../components/TrendChart';
import { IconAlert, IconChevron, IconCopy, IconDownload } from '../components/Icons';

interface LogViewProps {
  today: string;
  profile: PatientProfile;
  protocol: RehabProtocol;
  logs: DailyLog[];
  soreness: SorenessEvaluation;
  onUpdateLog: (date: string, updater: (prevLog: DailyLog) => DailyLog) => void;
  onNotify: (msg: string) => void;
}

const SWELLING_OPTIONS: SwellingLevel[] = ['none', 'mild', 'moderate', 'severe'];

export function LogView({ today, profile, protocol, logs, soreness, onUpdateLog, onNotify }: LogViewProps) {
  const [selectedDate, setSelectedDate] = useState(today);
  const [summaryPngUrl, setSummaryPngUrl] = useState<string | null>(null);
  const [gonioMode, setGonioMode] = useState<GoniometerMode | null>(null);
  const [moreOpen, setMoreOpen] = useState(false);

  const activePhase = getPhaseById(protocol, profile.activePhaseId);
  const flexionGoal = getEffectiveFlexionTarget(activePhase, profile);

  const existing = logs.find((l) => l.date === selectedDate);
  const currentLog = existing ?? createEmptyDailyLog(selectedDate, profile.activePhaseId);

  const patchLog = (patch: Partial<DailyLog>) => {
    onUpdateLog(selectedDate, (prev) => ({
      ...prev,
      ...patch,
      phaseId: prev.phaseId || profile.activePhaseId,
    }));
  };

  const adjustExtension = (delta: number) => {
    onUpdateLog(selectedDate, (prev) => {
      const base = prev.extensionDeficitDeg ?? 0;
      return { ...prev, extensionDeficitDeg: Math.max(-10, Math.min(45, base + delta)) };
    });
  };

  const adjustFlexion = (delta: number) => {
    onUpdateLog(selectedDate, (prev) => {
      const base = prev.flexionDeg ?? 90;
      return { ...prev, flexionDeg: Math.max(0, Math.min(150, base + delta)) };
    });
  };

  const handleCopySummary = async () => {
    const text = buildClinicSummaryText(profile, protocol, logs, today);
    try {
      await navigator.clipboard.writeText(text);
      onNotify('复诊文字已复制，可直接发给医生');
    } catch {
      onNotify('剪贴板受限，请直接用“生成复诊长图”');
    }
  };

  const handleGeneratePng = () => {
    try {
      const url = renderClinicSummaryPng(profile, protocol, logs, today);
      setSummaryPngUrl(url);
      onNotify('复诊图已生成，长按图片可存进相册');
    } catch {
      onNotify('当前浏览器不支持生图，请点“复制文字”');
    }
  };

  const flexionExceedsMeniscusCap =
    flexionGoal.isCappedByMeniscus &&
    currentLog.flexionDeg !== null &&
    currentLog.flexionDeg > flexionGoal.targetDeg;

  const vasClass = (v: number, active: boolean) => {
    if (!active) return 'vas-cell tabular';
    if (v >= 6) return 'vas-cell tabular vas-cell--danger';
    if (v >= 4) return 'vas-cell tabular vas-cell--caution';
    return 'vas-cell tabular vas-cell--ok';
  };

  return (
    <>
      {soreness.level !== 'ok' && (
        <div className={`banner ${soreness.level === 'stop' ? 'banner--danger' : 'banner--caution'}`}>
          <IconAlert size={18} className="banner-icon" />
          <div className="banner-body">
            <div className="banner-title">{soreness.title}</div>
            <div>{soreness.reasons[0] ?? soreness.summary}</div>
          </div>
        </div>
      )}

      {/* 每日记录（极简大白话） */}
      <section className="panel" aria-label="记录角度与身体反应">
        <div className="section-head">
          <h2 className="section-title">记一下今天的情况</h2>
          <span className="section-meta">改完自动保存</span>
        </div>

        <div className="field">
          <div className="field-label-row">
            <label htmlFor="log-date" className="field-label">
              日期
            </label>
            {selectedDate !== today && (
              <button
                type="button"
                className="small"
                style={{ color: 'var(--brand-primary)', fontWeight: 600 }}
                onClick={() => setSelectedDate(today)}
              >
                回到今天
              </button>
            )}
          </div>
          <input
            id="log-date"
            type="date"
            className="input tabular"
            value={selectedDate}
            max={today}
            onChange={(e) => e.target.value && setSelectedDate(e.target.value)}
          />
        </div>

        {/* 弯腿角度 */}
        <div className="field">
          <div className="field-label-row">
            <span className="field-label">弯腿角度</span>
            <button
              type="button"
              className="badge badge--brand"
              onClick={() => setGonioMode('flexion')}
            >
              用手机量角
            </button>
          </div>
          <div className="stepper-row">
            <button type="button" className="stepper-btn" onClick={() => adjustFlexion(-5)} aria-label="减少弯腿角度">
              -5
            </button>
            <div className="stepper-value tabular">
              {currentLog.flexionDeg !== null ? `${currentLog.flexionDeg}°` : '未记录'}
            </div>
            <button type="button" className="stepper-btn" onClick={() => adjustFlexion(5)} aria-label="增加弯腿角度">
              +5
            </button>
          </div>
          {flexionExceedsMeniscusCap && (
            <div className="banner banner--caution" style={{ padding: '8px 10px' }}>
              <div className="banner-body small">
                已开半月板保护（上限 {flexionGoal.targetDeg}°），若医生尚未放行请勿继续硬掰。
              </div>
            </div>
          )}
        </div>

        {/* 伸直情况 */}
        <div className="field">
          <div className="field-label-row">
            <span className="field-label">伸直情况（0° 为完全伸直）</span>
            <button
              type="button"
              className="badge badge--brand"
              onClick={() => setGonioMode('extension')}
            >
              用手机量角
            </button>
          </div>
          <div className="stepper-row">
            <button type="button" className="stepper-btn" onClick={() => adjustExtension(-1)} aria-label="减少伸直差值">
              -
            </button>
            <div className="stepper-value tabular">
              {currentLog.extensionDeficitDeg !== null
                ? currentLog.extensionDeficitDeg === 0
                  ? '0° 完全伸直'
                  : `${currentLog.extensionDeficitDeg}°`
                : '未记录'}
            </div>
            <button type="button" className="stepper-btn" onClick={() => adjustExtension(1)} aria-label="增加伸直差值">
              +
            </button>
          </div>
          <div className="chip-row">
            {[
              { label: '0° 完全伸直', val: 0 },
              { label: '5° 差一点', val: 5 },
              { label: '10° 伸不直', val: 10 },
            ].map((preset) => (
              <button
                key={preset.val}
                type="button"
                className={`chip tabular ${currentLog.extensionDeficitDeg === preset.val ? 'chip--active' : ''}`}
                onClick={() => patchLog({ extensionDeficitDeg: preset.val })}
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>

        {/* 疼痛 */}
        <div className="field">
          <div className="field-label-row">
            <span className="field-label">今天疼不疼（0–10）</span>
            <span className="field-hint">0 不疼 · 3 以内安全 · ≥6 先停练</span>
          </div>
          <div className="vas-grid" role="group" aria-label="今日疼痛评分">
            {Array.from({ length: 11 }, (_, v) => (
              <button
                key={v}
                type="button"
                className={vasClass(v, currentLog.painVas === v)}
                onClick={() => patchLog({ painVas: v })}
              >
                {v}
              </button>
            ))}
          </div>
        </div>

        {/* 肿胀 */}
        <div className="field">
          <span className="field-label">今天肿不肿</span>
          <div className="segmented" role="group" aria-label="肿胀程度">
            {SWELLING_OPTIONS.map((lvl) => (
              <button
                key={lvl}
                type="button"
                className={`segmented-item ${currentLog.swelling === lvl ? 'segmented-item--active' : ''}`}
                onClick={() => patchLog({ swelling: lvl })}
              >
                {SWELLING_LABELS[lvl]}
              </button>
            ))}
          </div>
        </div>

        {/* 次日晨起痛与备注折叠 */}
        <div style={{ marginTop: 14, borderTop: '1px solid var(--border-hairline)', paddingTop: 10 }}>
          <button
            type="button"
            className="row-between"
            style={{ width: '100%' }}
            onClick={() => setMoreOpen((v) => !v)}
          >
            <span className="small" style={{ color: 'var(--ink-secondary)', fontWeight: 600 }}>
              补充记录（次日早起静息痛 / 文字备注）
            </span>
            <IconChevron
              size={16}
              style={{
                color: 'var(--ink-muted)',
                transform: moreOpen ? 'rotate(180deg)' : 'rotate(0deg)',
                transition: 'transform 150ms ease',
              }}
            />
          </button>

          {moreOpen && (
            <div style={{ marginTop: 12 }}>
              <div className="field">
                <div className="field-label-row">
                  <span className="field-label">早起没动时疼不疼（0–10）</span>
                  <span className="field-hint">≥4 分说明昨天练重了</span>
                </div>
                <div className="vas-grid" role="group" aria-label="早起静息痛评分">
                  {Array.from({ length: 11 }, (_, v) => (
                    <button
                      key={v}
                      type="button"
                      className={vasClass(v, currentLog.morningStiffnessPain === v)}
                      onClick={() => patchLog({ morningStiffnessPain: v })}
                    >
                      {v}
                    </button>
                  ))}
                </div>
              </div>

              <div className="field">
                <label htmlFor="log-note" className="field-label">
                  备注（选填）
                </label>
                <textarea
                  id="log-note"
                  className="textarea"
                  placeholder="例如：今天冰敷了 2 次，伤口不红不肿..."
                  value={currentLog.note}
                  onChange={(e) => patchLog({ note: e.target.value })}
                />
              </div>
            </div>
          )}
        </div>
      </section>

      {/* 趋势曲线 */}
      <section className="panel" aria-label="恢复趋势曲线">
        <div className="section-head">
          <h3 className="section-title">恢复趋势</h3>
          <span className="section-meta tabular">已记 {logs.length} 天</span>
        </div>
        <TrendChart logs={logs} flexionTargetDeg={flexionGoal.targetDeg} />
      </section>

      {/* 复诊摘要 */}
      <section className="panel" aria-label="给医生看的复诊摘要">
        <div className="section-head">
          <h3 className="section-title">给医生看的复诊摘要</h3>
          <span className="section-meta">复诊直接出示</span>
        </div>
        <div className="row">
          <button type="button" className="btn btn--primary btn--full" onClick={handleGeneratePng}>
            <IconDownload size={17} />
            生成复诊长图
          </button>
          <button type="button" className="btn btn--secondary btn--full" onClick={handleCopySummary}>
            <IconCopy size={17} />
            复制文字
          </button>
        </div>

        {summaryPngUrl && (
          <div className="stack-sm" style={{ marginTop: 12 }}>
            <div className="small" style={{ color: 'var(--brand-primary)', fontWeight: 600 }}>
              长按图片可以直接存到 iPhone 相册：
            </div>
            <img src={summaryPngUrl} alt="ACL 康复复诊摘要图" className="summary-img" />
            <a
              href={summaryPngUrl}
              download={`acl-rehab-summary-${today}.png`}
              className="btn btn--secondary btn--sm btn--full"
              style={{ textDecoration: 'none' }}
            >
              下载长图
            </a>
          </div>
        )}
      </section>

      {gonioMode && (
        <GoniometerModal
          mode={gonioMode}
          initialValue={gonioMode === 'flexion' ? currentLog.flexionDeg : currentLog.extensionDeficitDeg}
          meniscusCapDeg={flexionGoal.isCappedByMeniscus ? flexionGoal.targetDeg : null}
          onSave={(deg) => {
            if (gonioMode === 'flexion') {
              patchLog({ flexionDeg: deg });
              onNotify(`已保存弯腿角度 ${deg}°`);
            } else {
              patchLog({ extensionDeficitDeg: deg });
              onNotify(`已保存伸直角度 ${deg}°`);
            }
          }}
          onClose={() => setGonioMode(null)}
        />
      )}
    </>
  );
}

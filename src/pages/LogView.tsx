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
import { TrendChart } from '../components/TrendChart';
import { IconAlert, IconCopy, IconDownload, IconShield } from '../components/Icons';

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
      const next = Math.max(-10, Math.min(45, base + delta));
      return { ...prev, extensionDeficitDeg: next };
    });
  };

  const adjustFlexion = (delta: number) => {
    onUpdateLog(selectedDate, (prev) => {
      const base = prev.flexionDeg ?? 90;
      const next = Math.max(0, Math.min(150, base + delta));
      return { ...prev, flexionDeg: next };
    });
  };

  const handleCopySummary = async () => {
    const text = buildClinicSummaryText(profile, protocol, logs, today);
    try {
      await navigator.clipboard.writeText(text);
      onNotify('复诊摘要文本已复制，可直接粘贴发给医生');
    } catch {
      onNotify('复制受限，请使用下方长图导出或手动复制');
    }
  };

  const handleGeneratePng = () => {
    try {
      const url = renderClinicSummaryPng(profile, protocol, logs, today);
      setSummaryPngUrl(url);
      onNotify('复诊摘要长图已生成，iPhone 可长按图片保存相册');
    } catch {
      onNotify('当前浏览器环境不支持长图生成，请使用复制文本');
    }
  };

  const flexionExceedsMeniscusCap =
    flexionGoal.isCappedByMeniscus &&
    currentLog.flexionDeg !== null &&
    currentLog.flexionDeg > flexionGoal.targetDeg;

  const sorenessClass =
    soreness.level === 'stop'
      ? 'banner--danger'
      : soreness.level === 'caution'
        ? 'banner--caution'
        : 'banner--ok';

  const vasClass = (v: number, active: boolean) => {
    if (!active) return 'vas-cell tabular';
    if (v >= 6) return 'vas-cell tabular vas-cell--danger';
    if (v >= 4) return 'vas-cell tabular vas-cell--caution';
    return 'vas-cell tabular vas-cell--ok';
  };

  return (
    <>
      <div className={`banner ${sorenessClass}`}>
        {soreness.level === 'ok' ? (
          <IconShield size={18} className="banner-icon" />
        ) : (
          <IconAlert size={18} className="banner-icon" />
        )}
        <div className="banner-body">
          <div className="banner-title">{soreness.title}</div>
          <div>{soreness.summary}</div>
        </div>
      </div>

      {/* 每日临床指标快速录入 */}
      <section className="panel" aria-label="每日临床指标记录">
        <div className="section-head">
          <h2 className="section-title">临床指标快速记录</h2>
          <span className="section-meta">自动实时保存</span>
        </div>

        <div className="field">
          <div className="field-label-row">
            <label htmlFor="log-date" className="field-label">
              记录日期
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

        {/* 伸直差值 */}
        <div className="field">
          <div className="field-label-row">
            <span className="field-label">伸直差值（Extension）</span>
            <span className="field-hint">0° = 完全伸直（优先级最高）</span>
          </div>
          <div className="stepper-row">
            <button type="button" className="stepper-btn" onClick={() => adjustExtension(-1)} aria-label="减少伸直角度">
              -
            </button>
            <div className="stepper-value tabular">
              {currentLog.extensionDeficitDeg !== null ? `${currentLog.extensionDeficitDeg}°` : '未记录'}
            </div>
            <button type="button" className="stepper-btn" onClick={() => adjustExtension(1)} aria-label="增加伸直角度">
              +
            </button>
          </div>
          <div className="chip-row">
            {[
              { label: '0° 完全伸直', val: 0 },
              { label: '5° 略差', val: 5 },
              { label: '10° 受限', val: 10 },
              { label: '-2° 轻过伸', val: -2 },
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

        {/* 最大屈膝角度 */}
        <div className="field">
          <div className="field-label-row">
            <span className="field-label">最大屈膝角度（Flexion）</span>
            <span className="field-hint tabular">
              当前阶段{flexionGoal.isCappedByMeniscus ? '上限' : '参考'} {flexionGoal.targetDeg}°
            </span>
          </div>
          <div className="stepper-row">
            <button type="button" className="stepper-btn" onClick={() => adjustFlexion(-5)} aria-label="减少屈膝角度">
              -5
            </button>
            <div className="stepper-value tabular">
              {currentLog.flexionDeg !== null ? `${currentLog.flexionDeg}°` : '未记录'}
            </div>
            <button type="button" className="stepper-btn" onClick={() => adjustFlexion(5)} aria-label="增加屈膝角度">
              +5
            </button>
          </div>
          <input
            type="range"
            className="range-input"
            min={0}
            max={145}
            step={5}
            value={currentLog.flexionDeg ?? 90}
            onChange={(e) => patchLog({ flexionDeg: Number(e.target.value) })}
            aria-label="屈膝角度滑动条"
          />
          {flexionExceedsMeniscusCap && (
            <div className="banner banner--caution" style={{ padding: '8px 10px' }}>
              <div className="banner-body small">
                当前已开启半月板缝合保护，记录角度高于 {flexionGoal.targetDeg}° 上限，请确认是否已获主刀医生放行。
              </div>
            </div>
          )}
        </div>

        {/* 疼痛 VAS 0-10 */}
        <div className="field">
          <div className="field-label-row">
            <span className="field-label">当前疼痛（VAS 0–10）</span>
            <span className="field-hint">0 无痛 · 3 以内安全 · ≥6 停练</span>
          </div>
          <div className="vas-grid" role="group" aria-label="当前疼痛评分">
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

        {/* 晨起静息痛 */}
        <div className="field">
          <div className="field-label-row">
            <span className="field-label">晨起静息痛（0–10）</span>
            <span className="field-hint">≥4 分提示前日负荷偏大</span>
          </div>
          <div className="vas-grid" role="group" aria-label="晨起静息痛评分">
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

        {/* 肿胀程度 */}
        <div className="field">
          <span className="field-label">关节肿胀程度</span>
          <div className="segmented" role="group" aria-label="关节肿胀分级">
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

        {/* 备注 */}
        <div className="field">
          <label htmlFor="log-note" className="field-label">
            当日备注（选填）
          </label>
          <textarea
            id="log-note"
            className="textarea"
            placeholder="例如：冰敷 2 次、屈膝 85° 时髌骨外侧微紧、拆线后切口干燥..."
            value={currentLog.note}
            onChange={(e) => patchLog({ note: e.target.value })}
          />
        </div>
      </section>

      {/* 趋势曲线 */}
      <section className="panel" aria-label="恢复趋势曲线">
        <div className="section-head">
          <h3 className="section-title">近 14 次恢复曲线</h3>
          <span className="section-meta tabular">共 {logs.length} 天记录</span>
        </div>
        <TrendChart logs={logs} flexionTargetDeg={flexionGoal.targetDeg} />
      </section>

      {/* 复诊 3 分钟摘要导出 */}
      <section className="panel" aria-label="复诊摘要导出">
        <div className="section-head">
          <h3 className="section-title">复诊 3 分钟摘要</h3>
          <span className="section-meta">方便复诊给医生快速审阅</span>
        </div>
        <p className="muted" style={{ margin: '0 0 12px' }}>
          汇总近期伸直/屈曲角度、疼痛曲线、半月板保护状态与打卡明细，支持复制文字或生成高清长图存相册。
        </p>
        <div className="row">
          <button type="button" className="btn btn--primary btn--full" onClick={handleGeneratePng}>
            <IconDownload size={17} />
            生成复诊长图
          </button>
          <button type="button" className="btn btn--secondary btn--full" onClick={handleCopySummary}>
            <IconCopy size={17} />
            复制文字摘要
          </button>
        </div>

        {summaryPngUrl && (
          <div className="stack-sm" style={{ marginTop: 14 }}>
            <div className="small" style={{ color: 'var(--brand-primary)', fontWeight: 600 }}>
              长按下方图片可直接“存储到照片”，或点击下方下载按钮：
            </div>
            <img src={summaryPngUrl} alt="ACL 康复复诊摘要图" className="summary-img" />
            <a
              href={summaryPngUrl}
              download={`acl-rehab-summary-${today}.png`}
              className="btn btn--secondary btn--sm btn--full"
              style={{ textDecoration: 'none' }}
            >
              下载 PNG 摘要图
            </a>
          </div>
        )}
      </section>
    </>
  );
}

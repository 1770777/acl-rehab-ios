import { useState } from 'react';
import {
  getEffectiveFlexionTarget,
  getExerciseDoneCount,
  getPhaseById,
  getPhaseMilestoneProgress,
  getSuggestedPhaseByTime,
  resolvePhaseExercises,
  type ResolvedExercise,
} from '../lib/rehabEngine';
import type {
  DailyLog,
  MilestoneState,
  PatientProfile,
  RehabProtocol,
  SorenessEvaluation,
} from '../types/rehab';
import { ExerciseDiagram } from '../components/ExerciseDiagram';
import { ExerciseTimerModal } from '../components/ExerciseTimerModal';
import { GoniometerModal, type GoniometerMode } from '../components/GoniometerModal';
import { IconAlert, IconCheck, IconShield } from '../components/Icons';

interface TodayViewProps {
  today: string;
  profile: PatientProfile;
  protocol: RehabProtocol;
  todayLog: DailyLog;
  milestones: MilestoneState;
  soreness: SorenessEvaluation;
  onSetExerciseCount: (exerciseId: string, nextCount: number, targetTotal: number) => void;
  onSaveAngle: (mode: GoniometerMode, angleDeg: number) => void;
  onToggleRedFlag: (redFlagId: string) => void;
  onNavigate: (tab: 'today' | 'log' | 'plan' | 'settings') => void;
}

const SHORT_PHASE_NAME: Record<string, string> = {
  prehab: '术前准备期',
  'phase-1': '保护消肿期 · 术后 0–2 周',
  'phase-2': '恢复弯腿期 · 术后 2–6 周',
  'phase-3': '强化肌力期 · 术后 6–16 周',
  'phase-4': '重返运动期 · 术后 4 个月+',
};

export function TodayView({
  today,
  profile,
  protocol,
  todayLog,
  milestones,
  soreness,
  onSetExerciseCount,
  onSaveAngle,
  onToggleRedFlag,
  onNavigate,
}: TodayViewProps) {
  const [redFlagsOpen, setRedFlagsOpen] = useState(todayLog.redFlagsChecked.length > 0);
  const [activeTimerItem, setActiveTimerItem] = useState<ResolvedExercise | null>(null);
  const [gonioMode, setGonioMode] = useState<GoniometerMode | null>(null);

  const activePhase = getPhaseById(protocol, profile.activePhaseId);
  const suggestedPhaseId = getSuggestedPhaseByTime(profile, protocol, today);
  const milestoneStats = getPhaseMilestoneProgress(activePhase, milestones);
  const flexionGoal = getEffectiveFlexionTarget(activePhase, profile);
  const exercises = resolvePhaseExercises(activePhase, profile);

  const available = exercises.filter((e) => !e.disabledByMeniscus);
  const totalTargetAll = available.reduce((sum, item) => sum + item.targetTotalCount, 0);
  const totalDoneAll = available.reduce((sum, item) => {
    const done = getExerciseDoneCount(todayLog.exercises[item.exercise.id], item);
    return sum + Math.min(done, item.targetTotalCount);
  }, 0);
  const todayPercent = totalTargetAll > 0 ? Math.round((totalDoneAll / totalTargetAll) * 100) : 0;

  const shouldSuggestReview =
    profile.mode === 'postop' &&
    suggestedPhaseId !== activePhase.id &&
    protocol.phases.findIndex((p) => p.id === suggestedPhaseId) >
      protocol.phases.findIndex((p) => p.id === activePhase.id);

  const ringRadius = 31;
  const ringCirc = 2 * Math.PI * ringRadius;
  const ringOffset = ringCirc * (1 - todayPercent / 100);

  return (
    <>
      {/* 1. 顶部一眼看懂的核心进度卡 */}
      <section className="hero-card" aria-label="今日康复进度">
        <div style={{ minWidth: 0 }}>
          <div className="hero-kicker">{SHORT_PHASE_NAME[activePhase.id] ?? activePhase.title}</div>
          <div className="hero-goal tabular">
            {flexionGoal.isCappedByMeniscus
              ? `弯腿限 ≤ ${flexionGoal.targetDeg}°`
              : `目标弯腿 ${flexionGoal.targetDeg}°`}
          </div>
          <div className="hero-sub">
            先保证完全伸直 {activePhase.romTarget.extensionTargetDeg}°
            {profile.hasMeniscusRepair ? ' · 半月板保护中' : ''}
          </div>
        </div>

        <div className="hero-ring" aria-label={`今日已完成 ${todayPercent}%`}>
          <svg width="76" height="76" viewBox="0 0 76 76" style={{ transform: 'rotate(-90deg)' }}>
            <circle cx="38" cy="38" r={ringRadius} fill="none" stroke="rgba(255,255,255,0.22)" strokeWidth="6" />
            <circle
              cx="38"
              cy="38"
              r={ringRadius}
              fill="none"
              stroke="#FFFFFF"
              strokeWidth="6"
              strokeLinecap="round"
              strokeDasharray={ringCirc}
              strokeDashoffset={ringOffset}
              style={{ transition: 'stroke-dashoffset 220ms ease' }}
            />
          </svg>
          <div className="hero-ring-label">
            <span className="hero-ring-pct tabular">{todayPercent}%</span>
            <span className="hero-ring-sub">今日完成</span>
          </div>
        </div>
      </section>

      {/* 仅当真正有疼痛/肿胀异常或阶段该核对时才展示提醒，平时保持首屏干净 */}
      {soreness.level !== 'ok' && (
        <div className={`banner ${soreness.level === 'stop' ? 'banner--danger' : 'banner--caution'}`}>
          <IconAlert size={18} className="banner-icon" />
          <div className="banner-body">
            <div className="banner-title">{soreness.title}</div>
            <div>{soreness.reasons[0] ?? soreness.summary}</div>
          </div>
        </div>
      )}

      {shouldSuggestReview && (
        <div className="banner banner--info">
          <IconShield size={18} className="banner-icon" />
          <div className="banner-body">
            <div className="banner-title">时间已到下一阶段，先核对达标项</div>
            <div className="small">
              本阶段核心达标 {milestoneStats.criticalCompleted}/{milestoneStats.criticalTotal} 项，满足后再切换更稳妥。
            </div>
            <div style={{ marginTop: 6 }}>
              <button type="button" className="btn btn--secondary btn--sm" onClick={() => onNavigate('plan')}>
                去计划页核对
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 2. 膝盖角度（点一下直接打开手机传感器量角器） */}
      <section className="panel" aria-label="膝盖角度测量">
        <div className="section-head" style={{ marginBottom: 4 }}>
          <h2 className="section-title">膝盖角度</h2>
          <span className="section-meta">点一下用手机量角</span>
        </div>

        <button type="button" className="rom-row" onClick={() => setGonioMode('flexion')}>
          <div>
            <div className="small muted">弯腿角度（目标 {flexionGoal.isCappedByMeniscus ? `≤${flexionGoal.targetDeg}°` : `${flexionGoal.targetDeg}°`}）</div>
            <div className={`rom-val tabular ${todayLog.flexionDeg === null ? 'rom-val--empty' : ''}`}>
              {todayLog.flexionDeg !== null ? `${todayLog.flexionDeg}°` : '点这里量一次弯腿'}
            </div>
          </div>
          <span className="badge badge--brand">去量角</span>
        </button>

        <button type="button" className="rom-row" onClick={() => setGonioMode('extension')}>
          <div>
            <div className="small muted">伸直情况（越接近 0° 越好）</div>
            <div className={`rom-val tabular ${todayLog.extensionDeficitDeg === null ? 'rom-val--empty' : ''}`}>
              {todayLog.extensionDeficitDeg !== null
                ? todayLog.extensionDeficitDeg === 0
                  ? '0° 完全伸直'
                  : `差 ${todayLog.extensionDeficitDeg}°`
                : '点这里量一次伸直'}
            </div>
          </div>
          <span className="badge badge--brand">去量角</span>
        </button>
      </section>

      {/* 3. 今日训练列表：点卡片直接看动态示范并跟练 */}
      <section>
        <div className="section-head">
          <div>
            <h2 className="section-title">今日训练</h2>
            <span className="section-meta">点动作直接看骨科动态示范并跟练</span>
          </div>
          <button
            type="button"
            className={`badge ${todayLog.redFlagsChecked.length > 0 ? 'badge--danger' : 'badge--neutral'}`}
            style={{ padding: '4px 9px' }}
            onClick={() => setRedFlagsOpen((v) => !v)}
          >
            {todayLog.redFlagsChecked.length > 0
              ? `已勾 ${todayLog.redFlagsChecked.length} 项不适`
              : '不适自查'}
          </button>
        </div>

        {redFlagsOpen && (
          <div className="panel" style={{ marginBottom: 10 }}>
            <div className="small" style={{ fontWeight: 600, color: 'var(--danger-text)', marginBottom: 4 }}>
              出现下面任何一种情况，今天先停练并联系医生：
            </div>
            {protocol.redFlags.map((rf) => {
              const checked = todayLog.redFlagsChecked.includes(rf.id);
              return (
                <button
                  key={rf.id}
                  type="button"
                  className="check-item"
                  onClick={() => onToggleRedFlag(rf.id)}
                >
                  <span className={`check-box ${checked ? 'check-box--danger' : ''}`}>
                    {checked && <IconCheck size={14} />}
                  </span>
                  <span style={{ flex: 1 }}>
                    <span style={{ display: 'block', fontWeight: 600, fontSize: 13.5 }}>{rf.title}</span>
                    <span style={{ display: 'block', fontSize: 12, color: 'var(--ink-secondary)', marginTop: 2 }}>
                      {rf.action}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        )}

        <div className="stack-sm">
          {exercises.map((item) => {
            const { exercise, disabledByMeniscus, targetTotalCount } = item;
            const doneCount = getExerciseDoneCount(todayLog.exercises[exercise.id], item);
            const isDone = !disabledByMeniscus && doneCount >= targetTotalCount;
            const pct = Math.min(100, Math.round((doneCount / Math.max(1, targetTotalCount)) * 100));

            const shortSpec =
              exercise.timerMode === 'duration'
                ? `每次 ${Math.round(exercise.holdSeconds / 60)} 分钟 · 今日 ${targetTotalCount} 次`
                : `每次保持 ${exercise.holdSeconds} 秒 · 今日目标 ${targetTotalCount} 次`;

            return (
              <button
                key={exercise.id}
                type="button"
                disabled={disabledByMeniscus}
                className={`ex-card ${disabledByMeniscus ? 'ex-card--disabled' : ''}`}
                onClick={() => !disabledByMeniscus && setActiveTimerItem(item)}
              >
                <ExerciseDiagram
                  exerciseId={exercise.id}
                  hasMeniscusRepair={profile.hasMeniscusRepair}
                  variant="thumbnail"
                />

                <div className="ex-card-body">
                  <div className="row-between">
                    <h3 className="ex-card-title">{exercise.name}</h3>
                    {disabledByMeniscus ? (
                      <span className="badge badge--caution">半月板暂停</span>
                    ) : isDone ? (
                      <span className="badge badge--ok">已完成</span>
                    ) : null}
                  </div>
                  <div className="ex-card-desc">
                    {disabledByMeniscus ? '半月板缝合保护期暂不做，待复诊放行' : shortSpec}
                  </div>
                  {!disabledByMeniscus && (
                    <div className="ex-card-foot">
                      <div className="progress-track">
                        <div
                          className={`progress-fill ${isDone ? 'progress-fill--done' : ''}`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <span className="small tabular" style={{ color: 'var(--ink-secondary)', fontWeight: 600 }}>
                        {doneCount}/{targetTotalCount} 次
                      </span>
                    </div>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      <p className="muted small" style={{ margin: '4px 0 0', textAlign: 'center' }}>
        辅助居家练习与记录，具体进度一律以主刀医生医嘱为准。
      </p>

      {activeTimerItem && (
        <ExerciseTimerModal
          item={activeTimerItem}
          hasMeniscusRepair={profile.hasMeniscusRepair}
          completedCount={getExerciseDoneCount(todayLog.exercises[activeTimerItem.exercise.id], activeTimerItem)}
          onChangeCount={(nextCount) =>
            onSetExerciseCount(activeTimerItem.exercise.id, nextCount, activeTimerItem.targetTotalCount)
          }
          onClose={() => setActiveTimerItem(null)}
        />
      )}

      {gonioMode && (
        <GoniometerModal
          mode={gonioMode}
          initialValue={gonioMode === 'flexion' ? todayLog.flexionDeg : todayLog.extensionDeficitDeg}
          meniscusCapDeg={flexionGoal.isCappedByMeniscus ? flexionGoal.targetDeg : null}
          onSave={(deg) => onSaveAngle(gonioMode, deg)}
          onClose={() => setGonioMode(null)}
        />
      )}
    </>
  );
}

import { useState } from 'react';
import {
  getEffectiveFlexionTarget,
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
import { ExerciseTimerModal } from '../components/ExerciseTimerModal';
import { IconAlert, IconCheck, IconChevron, IconShield, IconTimer } from '../components/Icons';

interface TodayViewProps {
  today: string;
  profile: PatientProfile;
  protocol: RehabProtocol;
  todayLog: DailyLog;
  milestones: MilestoneState;
  soreness: SorenessEvaluation;
  onIncrementExerciseSet: (exerciseId: string, targetSets: number) => void;
  onToggleRedFlag: (redFlagId: string) => void;
  onNavigate: (tab: 'today' | 'log' | 'plan' | 'settings') => void;
}

const CATEGORY_LABEL: Record<string, string> = {
  mobility: '活动度',
  activation: '肌群唤醒',
  strength: '肌力控制',
  balance: '平衡本体',
  recovery: '消肿循环',
};

export function TodayView({
  today,
  profile,
  protocol,
  todayLog,
  milestones,
  soreness,
  onIncrementExerciseSet,
  onToggleRedFlag,
  onNavigate,
}: TodayViewProps) {
  const [redFlagsOpen, setRedFlagsOpen] = useState(todayLog.redFlagsChecked.length > 0);
  const [activeTimerItem, setActiveTimerItem] = useState<ResolvedExercise | null>(null);

  const activePhase = getPhaseById(protocol, profile.activePhaseId);
  const suggestedPhaseId = getSuggestedPhaseByTime(profile, protocol, today);
  const milestoneStats = getPhaseMilestoneProgress(activePhase, milestones);
  const flexionGoal = getEffectiveFlexionTarget(activePhase, profile);
  const exercises = resolvePhaseExercises(activePhase, profile);

  const availableExercises = exercises.filter((e) => !e.disabledByMeniscus);
  const completedCount = availableExercises.filter((item) => {
    const rec = todayLog.exercises[item.exercise.id];
    return rec && rec.completedSets >= item.effectiveSets;
  }).length;

  const shouldSuggestReview =
    profile.mode === 'postop' &&
    suggestedPhaseId !== activePhase.id &&
    protocol.phases.findIndex((p) => p.id === suggestedPhaseId) >
      protocol.phases.findIndex((p) => p.id === activePhase.id);

  const sorenessBannerClass =
    soreness.level === 'stop'
      ? 'banner--danger'
      : soreness.level === 'caution'
        ? 'banner--caution'
        : 'banner--ok';

  return (
    <>
      {/* 阶段与今日概览 */}
      <section className="panel" aria-label="今日康复概览">
        <div className="row-between" style={{ alignItems: 'flex-start' }}>
          <div>
            <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
              <span className="badge badge--brand mono">{activePhase.code}</span>
              <span className="small" style={{ color: 'var(--ink-muted)' }}>
                {activePhase.windowLabel}
              </span>
            </div>
            <h2 style={{ margin: '6px 0 4px', fontSize: 17, fontWeight: 600 }}>{activePhase.title}</h2>
            <p className="muted" style={{ margin: 0 }}>
              {activePhase.clinicalFocus}
            </p>
          </div>
        </div>

        <div className="metrics-grid">
          <div className="metric-cell">
            <div className="metric-label">今日训练</div>
            <div className="metric-value tabular">
              {completedCount}/{availableExercises.length}
            </div>
            <div className="metric-sub">已达标项目</div>
          </div>
          <div className="metric-cell">
            <div className="metric-label">伸直目标</div>
            <div className="metric-value tabular">{activePhase.romTarget.extensionTargetDeg}°</div>
            <div className="metric-sub">
              今日 {todayLog.extensionDeficitDeg !== null ? `${todayLog.extensionDeficitDeg}°` : '未记'}
            </div>
          </div>
          <div className="metric-cell">
            <div className="metric-label">{flexionGoal.isCappedByMeniscus ? '屈膝上限' : '屈膝目标'}</div>
            <div className="metric-value tabular">
              {flexionGoal.isCappedByMeniscus ? `≤${flexionGoal.targetDeg}°` : `${flexionGoal.targetDeg}°`}
            </div>
            <div className="metric-sub">
              今日 {todayLog.flexionDeg !== null ? `${todayLog.flexionDeg}°` : '未记'}
            </div>
          </div>
        </div>
      </section>

      {/* 达标制阶段核对提醒（不按天数强行跳转） */}
      {shouldSuggestReview && (
        <div className="banner banner--info">
          <IconShield size={18} className="banner-icon" />
          <div className="banner-body">
            <div className="banner-title">已进入下一阶段参考周期，请先核对达标标准</div>
            <div>
              当前阶段核心门槛已完成 {milestoneStats.criticalCompleted}/{milestoneStats.criticalTotal} 项。按循证原则，满足伸直与无痛标准后再手动切换阶段更安全。
            </div>
            <div style={{ marginTop: 8 }}>
              <button type="button" className="btn btn--secondary btn--sm" onClick={() => onNavigate('plan')}>
                前往核对达标清单
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 24 小时负荷反应摘要 */}
      <div className={`banner ${sorenessBannerClass}`}>
        {soreness.level === 'ok' ? (
          <IconShield size={18} className="banner-icon" />
        ) : (
          <IconAlert size={18} className="banner-icon" />
        )}
        <div className="banner-body">
          <div className="banner-title">{soreness.title}</div>
          <div>{soreness.summary}</div>
          {soreness.reasons.length > 0 && (
            <ul style={{ margin: '6px 0 0', paddingLeft: 16 }}>
              {soreness.reasons.map((r, i) => (
                <li key={i}>{r}</li>
              ))}
            </ul>
          )}
          <div style={{ marginTop: 8 }}>
            <button type="button" className="btn btn--secondary btn--sm" onClick={() => onNavigate('log')}>
              记录今日角度与疼痛（15 秒）
            </button>
          </div>
        </div>
      </div>

      {/* 红旗症状速检（折叠抽屉） */}
      <section className="panel panel--flush" aria-label="安全红旗症状自查">
        <button
          type="button"
          onClick={() => setRedFlagsOpen((v) => !v)}
          style={{
            width: '100%',
            padding: '13px 16px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
            background: todayLog.redFlagsChecked.length > 0 ? 'var(--danger-bg)' : 'var(--bg-surface)',
          }}
        >
          <div className="row" style={{ gap: 8 }}>
            <IconAlert
              size={18}
              style={{ color: todayLog.redFlagsChecked.length > 0 ? 'var(--danger-text)' : 'var(--caution-text)' }}
            />
            <span style={{ fontWeight: 600, fontSize: 14 }}>
              训练前红旗安全自检
              {todayLog.redFlagsChecked.length > 0 ? `（已勾选 ${todayLog.redFlagsChecked.length} 项）` : ''}
            </span>
          </div>
          <IconChevron
            size={18}
            style={{
              color: 'var(--ink-muted)',
              transform: redFlagsOpen ? 'rotate(180deg)' : 'rotate(0deg)',
              transition: 'transform 160ms ease',
            }}
          />
        </button>

        {redFlagsOpen && (
          <div style={{ padding: '0 16px 14px', borderTop: '1px solid var(--border-hairline)' }}>
            <p className="muted small" style={{ margin: '10px 0 6px' }}>
              如出现以下任意一项，请勾选并暂停当日训练，及时联系主刀医生：
            </p>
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
                    <span style={{ display: 'block', fontWeight: 600, fontSize: 13.5, color: 'var(--ink-primary)' }}>
                      {rf.title}
                    </span>
                    <span style={{ display: 'block', fontSize: 12, color: 'var(--ink-secondary)', marginTop: 2 }}>
                      {rf.action}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* 今日训练处方清单 */}
      <section>
        <div className="section-head">
          <h3 className="section-title">今日训练处方</h3>
          <span className="section-meta">{today}</span>
        </div>

        <div className="panel panel--flush">
          {exercises.map((item) => {
            const { exercise, disabledByMeniscus, meniscusWarning, effectiveSets, effectiveReps } = item;
            const record = todayLog.exercises[exercise.id];
            const doneSets = record?.completedSets ?? 0;
            const isDone = !disabledByMeniscus && doneSets >= effectiveSets;

            const specText =
              exercise.timerMode === 'duration'
                ? `${effectiveSets} 组 × 每次 ${Math.round(exercise.holdSeconds / 60)} 分钟 · ${exercise.frequency}`
                : `${effectiveSets} 组 × ${effectiveReps} 次 · 保持 ${exercise.holdSeconds} 秒 / 休 ${exercise.restSeconds} 秒 · ${exercise.frequency}`;

            return (
              <article
                key={exercise.id}
                className={`exercise-row ${disabledByMeniscus ? 'exercise-row--disabled' : ''}`}
              >
                <div className="exercise-top">
                  <div style={{ minWidth: 0 }}>
                    <div className="row" style={{ gap: 6, flexWrap: 'wrap', marginBottom: 4 }}>
                      <span className="badge badge--neutral">{CATEGORY_LABEL[exercise.category] ?? '训练'}</span>
                      {disabledByMeniscus ? (
                        <span className="badge badge--caution">半月板保护暂停</span>
                      ) : isDone ? (
                        <span className="badge badge--ok">今日已完成</span>
                      ) : (
                        <span className="badge badge--brand tabular">
                          进度 {doneSets}/{effectiveSets} 组
                        </span>
                      )}
                    </div>
                    <h4 className="exercise-name">{exercise.name}</h4>
                    <div className="exercise-spec tabular">{specText}</div>
                  </div>
                </div>

                <p className="exercise-summary">{exercise.summary}</p>

                {meniscusWarning && (
                  <div className="banner banner--caution" style={{ marginTop: 10, padding: '8px 10px' }}>
                    <div className="banner-body small">{meniscusWarning}</div>
                  </div>
                )}

                {!disabledByMeniscus && (
                  <div className="exercise-actions">
                    <button
                      type="button"
                      className="btn btn--primary"
                      onClick={() => setActiveTimerItem(item)}
                    >
                      <IconTimer size={17} />
                      节拍计时
                    </button>
                    <button
                      type="button"
                      className="btn btn--secondary"
                      onClick={() => onIncrementExerciseSet(exercise.id, effectiveSets)}
                    >
                      <IconCheck size={16} />
                      {isDone ? '多记 1 组' : '记完 1 组'}
                    </button>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      </section>

      <p className="muted small" style={{ margin: '2px 0 0', lineHeight: 1.6 }}>
        {protocol.disclaimer}
      </p>

      {activeTimerItem && (
        <ExerciseTimerModal
          item={activeTimerItem}
          completedSets={todayLog.exercises[activeTimerItem.exercise.id]?.completedSets ?? 0}
          onRecordSet={() =>
            onIncrementExerciseSet(activeTimerItem.exercise.id, activeTimerItem.effectiveSets)
          }
          onClose={() => setActiveTimerItem(null)}
        />
      )}
    </>
  );
}

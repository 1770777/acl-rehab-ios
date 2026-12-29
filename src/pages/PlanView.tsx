import { useState } from 'react';
import { getEffectiveFlexionTarget, getPhaseMilestoneProgress } from '../lib/rehabEngine';
import type { MilestoneState, PatientProfile, PhaseId, RehabProtocol } from '../types/rehab';
import { IconAlert, IconCheck, IconChevron } from '../components/Icons';

interface PlanViewProps {
  profile: PatientProfile;
  protocol: RehabProtocol;
  milestones: MilestoneState;
  onToggleMilestone: (milestoneId: string) => void;
  onSelectActivePhase: (phaseId: PhaseId) => void;
}

const PHASE_TAB_LABELS: Record<PhaseId, string> = {
  prehab: '术前',
  'phase-1': '0-2周',
  'phase-2': '2-6周',
  'phase-3': '6-16周',
  'phase-4': '4月+',
};

const ICE_SHORT_GUIDE: Record<PhaseId, string> = {
  prehab: '练后如有酸胀冰敷 15 分钟',
  'phase-1': '每次练后抬腿冰敷 15–20 分钟',
  'phase-2': '每次弯腿后冰敷 15–20 分钟',
  'phase-3': '加量训练后按需冰敷 15 分钟',
  'phase-4': '慢跑/力量后按需冰敷',
};

export function PlanView({
  profile,
  protocol,
  milestones,
  onToggleMilestone,
  onSelectActivePhase,
}: PlanViewProps) {
  const [viewingPhaseId, setViewingPhaseId] = useState<PhaseId>(profile.activePhaseId);
  const [confirmEarlyAdvance, setConfirmEarlyAdvance] = useState(false);
  const [redFlagsOpen, setRedFlagsOpen] = useState(false);

  const selectedPhase = protocol.phases.find((p) => p.id === viewingPhaseId) ?? protocol.phases[0];
  const currentPhaseIndex = protocol.phases.findIndex((p) => p.id === profile.activePhaseId);
  const viewingPhaseIndex = protocol.phases.findIndex((p) => p.id === selectedPhase.id);

  const currentPhaseObj = protocol.phases[Math.max(0, currentPhaseIndex)];
  const currentMilestoneStats = getPhaseMilestoneProgress(currentPhaseObj, milestones);
  const viewingMilestoneStats = getPhaseMilestoneProgress(selectedPhase, milestones);
  const flexionGoal = getEffectiveFlexionTarget(selectedPhase, profile);

  const isCurrentActive = selectedPhase.id === profile.activePhaseId;
  const isAdvancingAhead = viewingPhaseIndex > currentPhaseIndex && !currentMilestoneStats.readyToAdvance;

  const handleSetPhase = () => {
    if (isAdvancingAhead && !confirmEarlyAdvance) {
      setConfirmEarlyAdvance(true);
      return;
    }
    setConfirmEarlyAdvance(false);
    onSelectActivePhase(selectedPhase.id);
  };

  return (
    <>
      <section className="panel" aria-label="康复阶段计划">
        <div className="section-head">
          <h2 className="section-title">分阶段康复计划</h2>
          <span className="section-meta">以达标为准，别盲目赶天数</span>
        </div>

        <div className="segmented" role="tablist" aria-label="阶段切换">
          {protocol.phases.map((p) => {
            const active = p.id === selectedPhase.id;
            return (
              <button
                key={p.id}
                type="button"
                role="tab"
                aria-selected={active}
                className={`segmented-item ${active ? 'segmented-item--active' : ''}`}
                onClick={() => {
                  setViewingPhaseId(p.id);
                  setConfirmEarlyAdvance(false);
                }}
              >
                {PHASE_TAB_LABELS[p.id] ?? p.code}
              </button>
            );
          })}
        </div>

        <div style={{ marginTop: 14 }}>
          <div className="row" style={{ gap: 6, flexWrap: 'wrap', marginBottom: 6 }}>
            {isCurrentActive && <span className="badge badge--ok">当前执行中</span>}
            {profile.hasMeniscusRepair && <span className="badge badge--caution">半月板保护已开</span>}
          </div>
          <h3 style={{ margin: '0 0 4px', fontSize: 17, fontWeight: 600 }}>{selectedPhase.title}</h3>
          <p className="muted" style={{ margin: 0 }}>
            {selectedPhase.clinicalFocus}
          </p>
        </div>

        {/* 一眼看懂三格摘要：弯腿目标 / 冰敷 / 拐杖支具 */}
        <div className="plan-tri-grid">
          <div className="plan-tri-cell">
            <div className="plan-tri-label">弯腿与伸直</div>
            <div className="plan-tri-text tabular">
              伸直 {selectedPhase.romTarget.extensionTargetDeg}° · 弯腿
              {flexionGoal.isCappedByMeniscus ? ` ≤${flexionGoal.targetDeg}°` : ` ${flexionGoal.targetDeg}°`}
            </div>
          </div>
          <div className="plan-tri-cell">
            <div className="plan-tri-label">冰敷消肿</div>
            <div className="plan-tri-text">{ICE_SHORT_GUIDE[selectedPhase.id] ?? '练后冰敷 15 分钟'}</div>
          </div>
          <div className="plan-tri-cell">
            <div className="plan-tri-label">负重与支具</div>
            <div className="plan-tri-text">
              {profile.hasMeniscusRepair ? '遵医嘱限负重与支具角度' : '按无痛原则循序过渡'}
            </div>
          </div>
        </div>

        <p className="small muted" style={{ margin: '10px 0 0' }}>
          详细负重说明：
          {profile.hasMeniscusRepair
            ? selectedPhase.weightBearing.withMeniscusRepair
            : selectedPhase.weightBearing.standard}
        </p>

        {!isCurrentActive && (
          <div className="stack-sm" style={{ marginTop: 14 }}>
            {confirmEarlyAdvance && (
              <div className="banner banner--caution">
                <IconAlert size={18} className="banner-icon" />
                <div className="banner-body small">
                  上一个阶段还有核心达标项没勾完。如果主刀医生已经同意进入本阶段，再点一次确认切换。
                </div>
              </div>
            )}
            <button
              type="button"
              className={`btn ${confirmEarlyAdvance ? 'btn--dark' : 'btn--primary'} btn--full`}
              onClick={handleSetPhase}
            >
              {confirmEarlyAdvance ? '确认切换到这个阶段' : '设为我现在正在练的阶段'}
            </button>
          </div>
        )}
      </section>

      {/* 进阶达标清单 */}
      <section className="panel" aria-label="阶段达标清单">
        <div className="section-head">
          <h3 className="section-title">这一阶段做到这些再进阶</h3>
          <span className="section-meta tabular">
            已完成 {viewingMilestoneStats.completed}/{viewingMilestoneStats.total}
          </span>
        </div>

        {selectedPhase.milestones.map((m) => {
          const checked = Boolean(milestones.completedIds[m.id]);
          return (
            <button key={m.id} type="button" className="check-item" onClick={() => onToggleMilestone(m.id)}>
              <span className={`check-box ${checked ? 'check-box--checked' : ''}`}>
                {checked && <IconCheck size={14} />}
              </span>
              <span style={{ flex: 1 }}>
                <span className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
                  <span style={{ fontWeight: 600, fontSize: 14 }}>{m.title}</span>
                  {m.critical && <span className="badge badge--caution">必达</span>}
                </span>
                <span style={{ display: 'block', fontSize: 12.5, color: 'var(--ink-secondary)', marginTop: 2 }}>
                  {m.detail}
                </span>
              </span>
            </button>
          );
        })}
      </section>

      {/* 关键注意事项 */}
      <section className="panel" aria-label="注意事项">
        <h3 className="section-title" style={{ marginBottom: 6 }}>
          这个阶段最要注意的事
        </h3>
        <ul className="exercise-cue-list" style={{ marginTop: 0 }}>
          {selectedPhase.precautions.map((p, idx) => (
            <li key={idx}>{p}</li>
          ))}
          {profile.hasMeniscusRepair &&
            selectedPhase.meniscusPrecautions.map((mp, idx) => (
              <li key={`m-${idx}`} style={{ color: 'var(--caution-text)', fontWeight: 500 }}>
                {mp}
              </li>
            ))}
        </ul>
      </section>

      {/* 折叠的红旗就医指征 */}
      <section className="panel panel--flush">
        <button
          type="button"
          className="row-between"
          style={{ width: '100%', padding: '13px 16px' }}
          onClick={() => setRedFlagsOpen((v) => !v)}
        >
          <span style={{ fontWeight: 600, fontSize: 14, color: 'var(--danger-text)' }}>
            哪些异常需要马上停练看医生
          </span>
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
          <div className="stack-sm" style={{ padding: '0 16px 14px', borderTop: '1px solid var(--border-hairline)', paddingTop: 12 }}>
            {protocol.redFlags.map((rf) => (
              <div
                key={rf.id}
                style={{
                  padding: '10px 12px',
                  borderRadius: 'var(--radius-sm)',
                  border: '1px solid var(--danger-border)',
                  background: 'var(--danger-bg)',
                }}
              >
                <div style={{ fontWeight: 600, fontSize: 13.5, color: 'var(--danger-text)' }}>{rf.title}</div>
                <div className="small" style={{ color: '#7f1d1d', marginTop: 3 }}>
                  {rf.action}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </>
  );
}

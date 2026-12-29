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
  prehab: '酸胀时冰敷 15 分钟',
  'phase-1': '练后冰敷 15–20 分钟',
  'phase-2': '弯腿后冰敷 15 分钟',
  'phase-3': '加量后按需冰敷',
  'phase-4': '运动后按需冰敷',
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
  const [expandedDetailId, setExpandedDetailId] = useState<string | null>(null);
  const [notesOpen, setNotesOpen] = useState(false);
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
      {/* 1. 阶段切换 + 三格速览（零重复长句） */}
      <section className="panel" aria-label="分阶段康复计划">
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
                  setExpandedDetailId(null);
                }}
              >
                {PHASE_TAB_LABELS[p.id] ?? p.code}
              </button>
            );
          })}
        </div>

        <div style={{ marginTop: 14 }}>
          <div className="row" style={{ gap: 6, flexWrap: 'wrap', marginBottom: 4 }}>
            <h2 style={{ margin: 0, fontSize: 17, fontWeight: 600 }}>{selectedPhase.title}</h2>
            {isCurrentActive && <span className="badge badge--ok">当前阶段</span>}
            {profile.hasMeniscusRepair && <span className="badge badge--caution">半月板保护</span>}
          </div>
          <p className="muted small" style={{ margin: 0 }}>
            {selectedPhase.clinicalFocus}
          </p>
        </div>

        <div className="plan-tri-grid">
          <div className="plan-tri-cell">
            <div className="plan-tri-label">伸直与弯腿</div>
            <div className="plan-tri-text tabular">
              伸直 {selectedPhase.romTarget.extensionTargetDeg}° · 弯腿
              {flexionGoal.isCappedByMeniscus ? ` ≤${flexionGoal.targetDeg}°` : ` ${flexionGoal.targetDeg}°`}
            </div>
          </div>
          <div className="plan-tri-cell">
            <div className="plan-tri-label">冰敷消肿</div>
            <div className="plan-tri-text">{ICE_SHORT_GUIDE[selectedPhase.id]}</div>
          </div>
          <div className="plan-tri-cell">
            <div className="plan-tri-label">负重与支具</div>
            <div className="plan-tri-text">
              {profile.hasMeniscusRepair
                ? selectedPhase.weightBearing.withMeniscusRepair
                : selectedPhase.weightBearing.standard}
            </div>
          </div>
        </div>

        {!isCurrentActive && (
          <div className="stack-sm" style={{ marginTop: 14 }}>
            {confirmEarlyAdvance && (
              <div className="banner banner--caution" style={{ padding: '9px 12px' }}>
                <IconAlert size={16} className="banner-icon" />
                <div className="banner-body small">
                  上一阶段还有必达项未勾完。如医生已同意进阶，请再点一次确认。
                </div>
              </div>
            )}
            <button
              type="button"
              className={`btn ${confirmEarlyAdvance ? 'btn--dark' : 'btn--primary'} btn--full`}
              onClick={handleSetPhase}
            >
              {confirmEarlyAdvance ? '确认切换到这个阶段' : '设为当前执行阶段'}
            </button>
          </div>
        )}
      </section>

      {/* 2. 极简达标清单（默认单行，点说明才展开 1 句解释） */}
      <section className="panel" aria-label="阶段达标清单">
        <div className="section-head" style={{ marginBottom: 4 }}>
          <h3 className="section-title">达标后再进阶</h3>
          <span className="section-meta tabular">
            {viewingMilestoneStats.completed}/{viewingMilestoneStats.total}
          </span>
        </div>

        {selectedPhase.milestones.map((m) => {
          const checked = Boolean(milestones.completedIds[m.id]);
          const isOpen = expandedDetailId === m.id;
          return (
            <div key={m.id} className="milestone-row">
              <div className="row-between" style={{ alignItems: 'center' }}>
                <button
                  type="button"
                  className="milestone-main"
                  onClick={() => onToggleMilestone(m.id)}
                >
                  <span className={`check-box ${checked ? 'check-box--checked' : ''}`}>
                    {checked && <IconCheck size={14} />}
                  </span>
                  <span className="milestone-title">{m.title}</span>
                  {m.critical && <span className="badge badge--caution">必达</span>}
                </button>
                <button
                  type="button"
                  className="milestone-why-btn"
                  onClick={() => setExpandedDetailId(isOpen ? null : m.id)}
                  aria-label="查看说明"
                >
                  {isOpen ? '收起' : '说明'}
                </button>
              </div>
              {isOpen && <div className="milestone-detail">{m.detail}</div>}
            </div>
          );
        })}
      </section>

      {/* 3. 注意事项与红旗就医（默认收起，保持页面轻盈） */}
      <section className="panel panel--flush">
        <button
          type="button"
          className="row-between"
          style={{ width: '100%', padding: '13px 16px' }}
          onClick={() => setNotesOpen((v) => !v)}
        >
          <span style={{ fontWeight: 600, fontSize: 14 }}>本阶段避坑要点</span>
          <IconChevron
            size={18}
            style={{
              color: 'var(--ink-muted)',
              transform: notesOpen ? 'rotate(180deg)' : 'rotate(0deg)',
              transition: 'transform 160ms ease',
            }}
          />
        </button>
        {notesOpen && (
          <div style={{ padding: '4px 16px 14px', borderTop: '1px solid var(--border-hairline)' }}>
            <ul className="exercise-cue-list" style={{ marginTop: 8 }}>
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
          </div>
        )}
      </section>

      <section className="panel panel--flush">
        <button
          type="button"
          className="row-between"
          style={{ width: '100%', padding: '13px 16px' }}
          onClick={() => setRedFlagsOpen((v) => !v)}
        >
          <span style={{ fontWeight: 600, fontSize: 14, color: 'var(--danger-text)' }}>
            哪些情况需马上停练看医生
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
          <div className="stack-sm" style={{ padding: '12px 16px 14px', borderTop: '1px solid var(--border-hairline)' }}>
            {protocol.redFlags.map((rf) => (
              <div
                key={rf.id}
                style={{
                  padding: '9px 11px',
                  borderRadius: 'var(--radius-sm)',
                  border: '1px solid var(--danger-border)',
                  background: 'var(--danger-bg)',
                }}
              >
                <div style={{ fontWeight: 600, fontSize: 13.5, color: 'var(--danger-text)' }}>{rf.title}</div>
                <div className="small" style={{ color: '#7f1d1d', marginTop: 2 }}>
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

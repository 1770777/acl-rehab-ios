import { useState } from 'react';
import {
  getEffectiveFlexionTarget,
  getPhaseMilestoneProgress,
} from '../lib/rehabEngine';
import type { MilestoneState, PatientProfile, PhaseId, RehabProtocol } from '../types/rehab';
import { IconAlert, IconCheck } from '../components/Icons';

interface PlanViewProps {
  profile: PatientProfile;
  protocol: RehabProtocol;
  milestones: MilestoneState;
  onToggleMilestone: (milestoneId: string) => void;
  onSelectActivePhase: (phaseId: PhaseId) => void;
}

export function PlanView({
  profile,
  protocol,
  milestones,
  onToggleMilestone,
  onSelectActivePhase,
}: PlanViewProps) {
  const [viewingPhaseId, setViewingPhaseId] = useState<PhaseId>(profile.activePhaseId);
  const [confirmEarlyAdvance, setConfirmEarlyAdvance] = useState(false);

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
      {/* 阶段选择器 */}
      <section className="panel" aria-label="康复阶段切换">
        <div className="section-head">
          <h2 className="section-title">达标制康复路径</h2>
          <span className="section-meta">{protocol.protocolVersion}</span>
        </div>

        <div className="segmented" role="tablist" aria-label="康复阶段列表">
          {protocol.phases.map((p) => {
            const active = p.id === selectedPhase.id;
            const isExec = p.id === profile.activePhaseId;
            return (
              <button
                key={p.id}
                type="button"
                role="tab"
                aria-selected={active}
                className={`segmented-item mono ${active ? 'segmented-item--active' : ''}`}
                onClick={() => {
                  setViewingPhaseId(p.id);
                  setConfirmEarlyAdvance(false);
                }}
              >
                {p.code}
                {isExec ? '·' : ''}
              </button>
            );
          })}
        </div>

        <div style={{ marginTop: 14 }}>
          <div className="row" style={{ gap: 6, flexWrap: 'wrap', marginBottom: 6 }}>
            <span className="badge badge--brand">{selectedPhase.windowLabel}</span>
            {isCurrentActive && <span className="badge badge--ok">当前执行中</span>}
            {profile.hasMeniscusRepair && <span className="badge badge--caution">半月板保护生效</span>}
          </div>
          <h3 style={{ margin: '0 0 6px', fontSize: 17, fontWeight: 600 }}>{selectedPhase.title}</h3>
          <p className="muted" style={{ margin: 0 }}>
            {selectedPhase.clinicalFocus}
          </p>
        </div>

        <div className="metrics-grid">
          <div className="metric-cell">
            <div className="metric-label">伸直标准</div>
            <div className="metric-value tabular">{selectedPhase.romTarget.extensionTargetDeg}°</div>
            <div className="metric-sub">完全压直</div>
          </div>
          <div className="metric-cell">
            <div className="metric-label">{flexionGoal.isCappedByMeniscus ? '屈膝保护上限' : '屈膝目标'}</div>
            <div className="metric-value tabular">
              {flexionGoal.isCappedByMeniscus ? `≤${flexionGoal.targetDeg}°` : `${flexionGoal.targetDeg}°`}
            </div>
            <div className="metric-sub">{flexionGoal.isCappedByMeniscus ? '半月板限位' : '循序推进'}</div>
          </div>
          <div className="metric-cell">
            <div className="metric-label">达标进度</div>
            <div className="metric-value tabular">
              {viewingMilestoneStats.completed}/{viewingMilestoneStats.total}
            </div>
            <div className="metric-sub">
              核心 {viewingMilestoneStats.criticalCompleted}/{viewingMilestoneStats.criticalTotal}
            </div>
          </div>
        </div>

        {!isCurrentActive && (
          <div className="stack-sm" style={{ marginTop: 14 }}>
            {confirmEarlyAdvance && (
              <div className="banner banner--caution">
                <IconAlert size={18} className="banner-icon" />
                <div className="banner-body">
                  <div className="banner-title">当前阶段核心门槛尚未全部达标</div>
                  <div>
                    「{currentPhaseObj.title}」还有未勾选的核心达标项。若已获主刀医生或康复师许可，请再次点击下方按钮确认切换。
                  </div>
                </div>
              </div>
            )}
            <button
              type="button"
              className={`btn ${confirmEarlyAdvance ? 'btn--dark' : 'btn--primary'} btn--full`}
              onClick={handleSetPhase}
            >
              {confirmEarlyAdvance ? `确认切换为「${selectedPhase.code}」执行阶段` : `设为当前执行阶段（${selectedPhase.code}）`}
            </button>
          </div>
        )}
      </section>

      {/* 负重与注意事项 */}
      <section className="panel" aria-label="负重与禁忌注意事项">
        <h3 className="section-title" style={{ marginBottom: 8 }}>
          负重原则与保护边界
        </h3>
        <div
          style={{
            padding: '10px 12px',
            borderRadius: 'var(--radius-sm)',
            background: profile.hasMeniscusRepair ? 'var(--caution-bg)' : 'var(--bg-subtle)',
            border: `1px solid ${profile.hasMeniscusRepair ? 'var(--caution-border)' : 'var(--border-hairline)'}`,
            fontSize: 13.5,
            color: profile.hasMeniscusRepair ? 'var(--caution-text)' : 'var(--ink-primary)',
          }}
        >
          <strong>负重说明：</strong>
          {profile.hasMeniscusRepair
            ? selectedPhase.weightBearing.withMeniscusRepair
            : selectedPhase.weightBearing.standard}
        </div>

        <ul className="exercise-cue-list" style={{ marginTop: 12 }}>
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

      {/* 达标制进阶清单 */}
      <section className="panel" aria-label="阶段达标进阶清单">
        <div className="section-head">
          <h3 className="section-title">本阶段达标进阶清单</h3>
          <span className="section-meta tabular">
            {viewingMilestoneStats.completed}/{viewingMilestoneStats.total}
          </span>
        </div>
        <p className="muted small" style={{ margin: '0 0 6px' }}>
          临床康复遵循“达标制”而非“日历制”：完成标有“核心门槛”的项目后再进入下一阶段更稳妥。
        </p>

        {selectedPhase.milestones.map((m) => {
          const checked = Boolean(milestones.completedIds[m.id]);
          return (
            <button key={m.id} type="button" className="check-item" onClick={() => onToggleMilestone(m.id)}>
              <span className={`check-box ${checked ? 'check-box--checked' : ''}`}>
                {checked && <IconCheck size={14} />}
              </span>
              <span style={{ flex: 1 }}>
                <span className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
                  <span style={{ fontWeight: 600, fontSize: 14, color: 'var(--ink-primary)' }}>{m.title}</span>
                  {m.critical && <span className="badge badge--caution">核心门槛</span>}
                </span>
                <span style={{ display: 'block', fontSize: 12.5, color: 'var(--ink-secondary)', marginTop: 3 }}>
                  {m.detail}
                </span>
              </span>
            </button>
          );
        })}
      </section>

      {/* 红旗就医指征 */}
      <section className="panel" aria-label="红旗症状与就医指征">
        <div className="section-head">
          <h3 className="section-title">红旗症状（立即停练并就医）</h3>
        </div>
        <div className="stack-sm">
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
                {rf.detail}
              </div>
              <div className="small" style={{ color: '#7f1d1d', marginTop: 4, fontWeight: 600 }}>
                处置建议：{rf.action}
              </div>
            </div>
          ))}
        </div>
        <div className="divider" />
        <p className="muted small" style={{ margin: 0 }}>
          协议来源：{protocol.sourceName}。{protocol.disclaimer}
        </p>
      </section>
    </>
  );
}

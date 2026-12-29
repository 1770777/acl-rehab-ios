import { useEffect, useRef, useState } from 'react';
import { acquireWakeLock, playCue, releaseWakeLock, unlockAudio } from '../lib/audioTimer';
import { getExerciseKinematicSpec } from '../lib/exerciseKinematics';
import type { ResolvedExercise } from '../lib/rehabEngine';
import { ExerciseDiagram, type DiagramPhase } from './ExerciseDiagram';
import { IconChevron, IconClose, IconVolumeOff, IconVolumeOn } from './Icons';

interface ExerciseTimerModalProps {
  item: ResolvedExercise;
  hasMeniscusRepair: boolean;
  completedCount: number;
  onChangeCount: (nextCount: number) => void;
  onClose: () => void;
}

type StepPhase = 'ready' | 'hold' | 'rest' | 'done';

export function ExerciseTimerModal({
  item,
  hasMeniscusRepair,
  completedCount,
  onChangeCount,
  onClose,
}: ExerciseTimerModalProps) {
  const { exercise, targetTotalCount, meniscusWarning } = item;
  const spec = getExerciseKinematicSpec(exercise.id, hasMeniscusRepair);
  const holdDur = Math.max(1, exercise.holdSeconds);
  const restDur = Math.max(0, exercise.restSeconds);

  const [count, setCount] = useState(completedCount);
  const [phase, setPhase] = useState<StepPhase>('ready');
  const [remainingSec, setRemainingSec] = useState(holdDur);
  const [phaseProgress, setPhaseProgress] = useState(0);
  const [running, setRunning] = useState(false);
  const [muted, setMuted] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [showTips, setShowTips] = useState(false);

  const endAtRef = useRef<number>(0);
  const stepDurMsRef = useRef<number>(holdDur * 1000);
  const lastWholeSecRef = useRef<number>(holdDur);
  const countRef = useRef<number>(completedCount);
  const sessionStartRef = useRef<number | null>(null);

  countRef.current = count;

  useEffect(() => {
    return () => {
      void releaseWakeLock();
    };
  }, []);

  const commitCount = (next: number) => {
    const safe = Math.max(0, next);
    setCount(safe);
    countRef.current = safe;
    onChangeCount(safe);
  };

  useEffect(() => {
    if (!running || (phase !== 'hold' && phase !== 'rest')) return;

    const timerId = window.setInterval(() => {
      const now = Date.now();
      if (sessionStartRef.current !== null) {
        setElapsedSec(Math.floor((now - sessionStartRef.current) / 1000));
      }

      const msLeft = endAtRef.current - now;
      const totalMs = Math.max(100, stepDurMsRef.current);
      const progress = Math.max(0, Math.min(1, 1 - msLeft / totalMs));
      setPhaseProgress(progress);

      const secLeft = Math.max(0, Math.ceil(msLeft / 1000));
      if (secLeft !== lastWholeSecRef.current) {
        lastWholeSecRef.current = secLeft;
        setRemainingSec(secLeft);
        if (secLeft > 0 && secLeft <= 3 && totalMs >= 4000) {
          playCue('tick', muted);
        }
      }

      if (msLeft <= 0) {
        if (phase === 'hold') {
          const nextCount = countRef.current + 1;
          commitCount(nextCount);

          if (nextCount >= targetTotalCount) {
            setRunning(false);
            setPhase('done');
            setRemainingSec(0);
            setPhaseProgress(1);
            playCue('complete', muted);
            void releaseWakeLock();
          } else if (restDur > 0) {
            setPhase('rest');
            setRemainingSec(restDur);
            setPhaseProgress(0);
            stepDurMsRef.current = restDur * 1000;
            lastWholeSecRef.current = restDur;
            endAtRef.current = Date.now() + restDur * 1000;
            playCue('rest', muted);
          } else {
            setRemainingSec(holdDur);
            setPhaseProgress(0);
            stepDurMsRef.current = holdDur * 1000;
            lastWholeSecRef.current = holdDur;
            endAtRef.current = Date.now() + holdDur * 1000;
            playCue('hold', muted);
          }
        } else if (phase === 'rest') {
          setPhase('hold');
          setRemainingSec(holdDur);
          setPhaseProgress(0);
          stepDurMsRef.current = holdDur * 1000;
          lastWholeSecRef.current = holdDur;
          endAtRef.current = Date.now() + holdDur * 1000;
          playCue('hold', muted);
        }
      }
    }, 80);

    return () => window.clearInterval(timerId);
  }, [running, phase, holdDur, restDur, muted, targetTotalCount]);

  const handleToggleRun = async () => {
    if (!running) {
      await unlockAudio();
      await acquireWakeLock();
      if (sessionStartRef.current === null) {
        sessionStartRef.current = Date.now();
      }
      if (phase === 'ready' || phase === 'done') {
        setPhase('hold');
        setRemainingSec(holdDur);
        setPhaseProgress(0);
        stepDurMsRef.current = holdDur * 1000;
        lastWholeSecRef.current = holdDur;
        endAtRef.current = Date.now() + holdDur * 1000;
        playCue('start', muted);
      } else {
        endAtRef.current = Date.now() + remainingSec * 1000;
      }
      setRunning(true);
    } else {
      setRunning(false);
      void releaseWakeLock();
    }
  };

  const formatSec = (sec: number) => {
    if (sec >= 60) {
      const m = Math.floor(sec / 60);
      const s = sec % 60;
      return `${m}:${String(s).padStart(2, '0')}`;
    }
    return `${sec}`;
  };

  const formatElapsed = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const diagramPhase: DiagramPhase =
    phase === 'ready' ? 'preview' : phase === 'hold' ? 'hold' : phase === 'rest' ? 'rest' : 'done';

  const cueText =
    phase === 'ready'
      ? `点下方“开始”，跟着动画节奏练习`
      : phase === 'hold'
        ? spec.activeCue
        : phase === 'rest'
          ? spec.restCue
          : '今日目标已完成，可继续加练或保存退出';

  const progressPct = Math.min(100, Math.round((count / Math.max(1, targetTotalCount)) * 100));

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label={exercise.name}>
      <div className="timer-sheet">
        {/* 顶栏 */}
        <div className="row-between">
          <div style={{ minWidth: 0 }}>
            <h2 style={{ margin: 0, fontSize: 17, fontWeight: 600 }}>{exercise.name}</h2>
            <div className="small muted tabular">用时 {formatElapsed(elapsedSec)}</div>
          </div>
          <div className="row" style={{ gap: 6 }}>
            <button
              type="button"
              className="btn btn--ghost btn--sm"
              onClick={() => setMuted((m) => !m)}
              aria-label={muted ? '开启声音' : '静音'}
            >
              {muted ? <IconVolumeOff size={17} /> : <IconVolumeOn size={17} />}
              <span>{muted ? '静音' : '有声'}</span>
            </button>
            <button type="button" className="btn btn--ghost btn--sm" onClick={onClose} aria-label="关闭跟练">
              <IconClose size={18} />
            </button>
          </div>
        </div>

        {meniscusWarning && (
          <div className="banner banner--caution" style={{ padding: '8px 10px' }}>
            <div className="banner-body small">{meniscusWarning}</div>
          </div>
        )}

        {/* 骨科细线条动态演示舞台 */}
        <ExerciseDiagram
          exerciseId={exercise.id}
          hasMeniscusRepair={hasMeniscusRepair}
          variant="stage"
          phase={diagramPhase}
          phaseProgress={phaseProgress}
        />

        {/* 当前节拍提示与大号倒计时 */}
        <div className="workout-readout">
          <div className="workout-cue">{cueText}</div>
          <div className="workout-countdown tabular">
            {phase === 'done' ? '完成' : formatSec(remainingSec)}
            {phase !== 'done' && remainingSec < 60 && <span className="workout-unit">秒</span>}
          </div>
        </div>

        {/* 总次数进度卡 */}
        <div className="workout-counter-box">
          <div className="workout-counter-num tabular">
            <strong>{count}</strong>
            <span> / {targetTotalCount} 次</span>
          </div>
          <div className="progress-track">
            <div className="progress-fill" style={{ width: `${progressPct}%` }} />
          </div>
        </div>

        {/* 单手大按钮区：-1 / 开始暂停 / +1 */}
        <div className="workout-controls">
          <button
            type="button"
            className="circle-btn"
            onClick={() => commitCount(countRef.current - 1)}
            disabled={count <= 0}
            aria-label="减少 1 次"
          >
            -1
          </button>
          <button
            type="button"
            className={`circle-btn circle-btn--main ${running ? 'circle-btn--pause' : ''}`}
            onClick={handleToggleRun}
          >
            {running ? '暂停' : phase === 'done' ? '继续练' : '开始'}
          </button>
          <button
            type="button"
            className="circle-btn"
            onClick={() => commitCount(countRef.current + 1)}
            aria-label="增加 1 次"
          >
            +1
          </button>
        </div>

        <button
          type="button"
          className="btn btn--secondary btn--lg btn--full"
          onClick={() => {
            setRunning(false);
            void releaseWakeLock();
            onClose();
          }}
        >
          结束并保存
        </button>

        {/* 动作要点默认折叠，不干扰跟练视觉 */}
        <div style={{ borderTop: '1px solid var(--border-hairline)', paddingTop: 10 }}>
          <button
            type="button"
            className="row-between"
            style={{ width: '100%', padding: '2px 0' }}
            onClick={() => setShowTips((v) => !v)}
          >
            <span className="small" style={{ color: 'var(--ink-secondary)', fontWeight: 600 }}>
              动作细节与注意事项
            </span>
            <IconChevron
              size={16}
              style={{
                color: 'var(--ink-muted)',
                transform: showTips ? 'rotate(180deg)' : 'rotate(0deg)',
                transition: 'transform 150ms ease',
              }}
            />
          </button>
          {showTips && (
            <ul className="exercise-cue-list" style={{ marginTop: 8 }}>
              {exercise.cues.map((c, idx) => (
                <li key={idx}>{c}</li>
              ))}
              {exercise.cautions.map((c, idx) => (
                <li key={`w-${idx}`} style={{ color: 'var(--caution-text)' }}>
                  注意：{c}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}

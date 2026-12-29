import { useEffect, useRef, useState } from 'react';
import { acquireWakeLock, playCue, releaseWakeLock, unlockAudio } from '../lib/audioTimer';
import type { ResolvedExercise } from '../lib/rehabEngine';
import { IconCheck, IconClose, IconVolumeOff, IconVolumeOn } from './Icons';

interface ExerciseTimerModalProps {
  item: ResolvedExercise;
  completedSets: number;
  onRecordSet: () => void;
  onClose: () => void;
}

type StepPhase = 'ready' | 'hold' | 'rest' | 'set-done';

export function ExerciseTimerModal({ item, completedSets, onRecordSet, onClose }: ExerciseTimerModalProps) {
  const { exercise, effectiveReps, effectiveSets, meniscusWarning } = item;
  const holdDur = Math.max(1, exercise.holdSeconds);
  const restDur = Math.max(0, exercise.restSeconds);
  const totalReps = Math.max(1, effectiveReps);

  const [phase, setPhase] = useState<StepPhase>('ready');
  const [repIndex, setRepIndex] = useState(1);
  const [remainingSec, setRemainingSec] = useState(holdDur);
  const [running, setRunning] = useState(false);
  const [muted, setMuted] = useState(false);
  const [wakeActive, setWakeActive] = useState(false);

  const endAtRef = useRef<number>(0);
  const lastWholeSecRef = useRef<number>(holdDur);

  useEffect(() => {
    return () => {
      void releaseWakeLock();
    };
  }, []);

  useEffect(() => {
    if (!running || (phase !== 'hold' && phase !== 'rest')) return;

    const timerId = window.setInterval(() => {
      const msLeft = endAtRef.current - Date.now();
      const secLeft = Math.max(0, Math.ceil(msLeft / 1000));

      if (secLeft !== lastWholeSecRef.current) {
        lastWholeSecRef.current = secLeft;
        setRemainingSec(secLeft);
        if (secLeft > 0 && secLeft <= 3) {
          playCue('tick', muted);
        }
      }

      if (msLeft <= 0) {
        if (phase === 'hold') {
          if (repIndex >= totalReps) {
            setRunning(false);
            setPhase('set-done');
            setRemainingSec(0);
            playCue('complete', muted);
            onRecordSet();
            void releaseWakeLock();
            setWakeActive(false);
          } else if (restDur > 0) {
            setPhase('rest');
            setRemainingSec(restDur);
            lastWholeSecRef.current = restDur;
            endAtRef.current = Date.now() + restDur * 1000;
            playCue('rest', muted);
          } else {
            setRepIndex((r) => r + 1);
            setRemainingSec(holdDur);
            lastWholeSecRef.current = holdDur;
            endAtRef.current = Date.now() + holdDur * 1000;
            playCue('hold', muted);
          }
        } else if (phase === 'rest') {
          setRepIndex((r) => r + 1);
          setPhase('hold');
          setRemainingSec(holdDur);
          lastWholeSecRef.current = holdDur;
          endAtRef.current = Date.now() + holdDur * 1000;
          playCue('hold', muted);
        }
      }
    }, 120);

    return () => window.clearInterval(timerId);
  }, [running, phase, repIndex, totalReps, holdDur, restDur, muted, onRecordSet]);

  const handleToggleRun = async () => {
    if (!running) {
      await unlockAudio();
      const locked = await acquireWakeLock();
      setWakeActive(locked);

      if (phase === 'ready' || phase === 'set-done') {
        setRepIndex(1);
        setPhase('hold');
        setRemainingSec(holdDur);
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
      setWakeActive(false);
    }
  };

  const handleReset = () => {
    setRunning(false);
    setPhase('ready');
    setRepIndex(1);
    setRemainingSec(holdDur);
    lastWholeSecRef.current = holdDur;
    void releaseWakeLock();
    setWakeActive(false);
  };

  const handleManualCompleteSet = () => {
    setRunning(false);
    setPhase('set-done');
    setRemainingSec(0);
    playCue('complete', muted);
    onRecordSet();
    void releaseWakeLock();
    setWakeActive(false);
  };

  const currentTotal = phase === 'rest' ? Math.max(1, restDur) : holdDur;
  const ratio =
    phase === 'ready'
      ? 1
      : phase === 'set-done'
        ? 0
        : Math.max(0, Math.min(1, remainingSec / currentTotal));

  const radius = 92;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - ratio);

  const phaseLabel =
    phase === 'ready'
      ? '准备开始'
      : phase === 'hold'
        ? exercise.timerMode === 'duration'
          ? '持续保持'
          : '发力 / 保持'
        : phase === 'rest'
          ? '放松休息'
          : '本组已完成';

  const ringColor =
    phase === 'rest' ? '#64748B' : phase === 'set-done' ? '#166534' : '#0F6B75';

  const formatTimer = (sec: number) => {
    if (sec >= 60) {
      const m = Math.floor(sec / 60);
      const s = sec % 60;
      return `${m}:${String(s).padStart(2, '0')}`;
    }
    return `${sec}s`;
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label={exercise.name}>
      <div className="timer-sheet">
        <div className="row-between">
          <div style={{ minWidth: 0 }}>
            <div className="small" style={{ color: 'var(--brand-primary)', fontWeight: 600 }}>
              单手节拍计时 · 已完成 {completedSets}/{effectiveSets} 组
            </div>
            <h2 style={{ margin: '2px 0 0', fontSize: 18, fontWeight: 600 }}>{exercise.name}</h2>
          </div>
          <div className="row" style={{ gap: 6 }}>
            <button
              type="button"
              className="btn btn--ghost btn--sm"
              onClick={() => setMuted((m) => !m)}
              aria-label={muted ? '开启提示音' : '静音'}
            >
              {muted ? <IconVolumeOff size={18} /> : <IconVolumeOn size={18} />}
            </button>
            <button
              type="button"
              className="btn btn--ghost btn--sm"
              onClick={onClose}
              aria-label="关闭计时器"
            >
              <IconClose size={18} />
            </button>
          </div>
        </div>

        {meniscusWarning && (
          <div className="banner banner--caution">
            <div className="banner-body">{meniscusWarning}</div>
          </div>
        )}

        <div className="timer-ring-wrap">
          <svg width="210" height="210" viewBox="0 0 210 210" style={{ transform: 'rotate(-90deg)' }}>
            <circle cx="105" cy="105" r={radius} fill="none" stroke="#E8EEF4" strokeWidth="10" />
            <circle
              cx="105"
              cy="105"
              r={radius}
              fill="none"
              stroke={ringColor}
              strokeWidth="10"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={dashOffset}
              style={{ transition: 'stroke-dashoffset 180ms linear, stroke 180ms ease' }}
            />
          </svg>
          <div className="timer-center">
            <span className="timer-phase-label">{phaseLabel}</span>
            <span className="timer-digits tabular">{formatTimer(remainingSec)}</span>
            <span className="timer-progress-meta tabular">
              第 {Math.min(repIndex, totalReps)} / {totalReps} 次
              {wakeActive ? ' · 常亮中' : ''}
            </span>
          </div>
        </div>

        <div className="panel" style={{ padding: 12, background: 'var(--bg-subtle)' }}>
          <div className="small" style={{ fontWeight: 600, color: 'var(--ink-primary)', marginBottom: 4 }}>
            动作要点
          </div>
          <ul className="exercise-cue-list" style={{ marginTop: 2 }}>
            {exercise.cues.map((cue, idx) => (
              <li key={idx}>{cue}</li>
            ))}
          </ul>
          {exercise.cautions.length > 0 && (
            <div className="small" style={{ color: 'var(--caution-text)', marginTop: 6 }}>
              注意：{exercise.cautions[0]}
            </div>
          )}
        </div>

        <div className="stack-sm">
          <button type="button" className="btn btn--primary btn--lg btn--full" onClick={handleToggleRun}>
            {running ? '暂停计时' : phase === 'set-done' ? '开始下一组' : phase === 'ready' ? '开始计时' : '继续计时'}
          </button>
          <div className="row">
            <button type="button" className="btn btn--secondary btn--full" onClick={handleManualCompleteSet}>
              <IconCheck size={17} />
              直接记完本组
            </button>
            <button type="button" className="btn btn--ghost" onClick={handleReset}>
              重置
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

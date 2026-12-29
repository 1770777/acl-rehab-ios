import { useEffect, useRef, useState } from 'react';
import { IconCheck, IconClose } from './Icons';

export type GoniometerMode = 'flexion' | 'extension';

interface GoniometerModalProps {
  mode: GoniometerMode;
  initialValue: number | null;
  meniscusCapDeg: number | null;
  onSave: (angleDeg: number) => void;
  onClose: () => void;
}

type SensorStatus = 'idle' | 'active' | 'unsupported' | 'denied';

interface DeviceOrientationEventWithPerm {
  requestPermission?: () => Promise<'granted' | 'denied'>;
}

export function GoniometerModal({
  mode,
  initialValue,
  meniscusCapDeg,
  onSave,
  onClose,
}: GoniometerModalProps) {
  const defaultAngle = initialValue ?? (mode === 'flexion' ? 90 : 0);
  const [sensorStatus, setSensorStatus] = useState<SensorStatus>('idle');
  const [rawBeta, setRawBeta] = useState<number | null>(null);
  const [zeroOffset, setZeroOffset] = useState<number | null>(null);
  const [manualAngle, setManualAngle] = useState<number>(defaultAngle);
  const [lockedAngle, setLockedAngle] = useState<number | null>(null);
  const receivedEventRef = useRef(false);

  const isFlexion = mode === 'flexion';

  useEffect(() => {
    if (sensorStatus !== 'active') return;

    receivedEventRef.current = false;
    const handleOrientation = (evt: DeviceOrientationEvent) => {
      if (typeof evt.beta !== 'number' || Number.isNaN(evt.beta)) return;
      receivedEventRef.current = true;
      setRawBeta(evt.beta);
    };

    window.addEventListener('deviceorientation', handleOrientation, true);

    // 若 1.2 秒内未收到任何传感器数据（如电脑浏览器或无陀螺仪），自动降级到手动标尺
    const fallbackTimer = window.setTimeout(() => {
      if (!receivedEventRef.current) {
        setSensorStatus('unsupported');
      }
    }, 1200);

    return () => {
      window.clearTimeout(fallbackTimer);
      window.removeEventListener('deviceorientation', handleOrientation, true);
    };
  }, [sensorStatus]);

  const handleEnableSensor = async () => {
    if (typeof window === 'undefined' || typeof DeviceOrientationEvent === 'undefined') {
      setSensorStatus('unsupported');
      return;
    }

    const ctor = DeviceOrientationEvent as unknown as DeviceOrientationEventWithPerm;
    if (typeof ctor.requestPermission === 'function') {
      try {
        const res = await ctor.requestPermission();
        if (res === 'granted') {
          setSensorStatus('active');
        } else {
          setSensorStatus('denied');
        }
      } catch {
        setSensorStatus('denied');
      }
    } else {
      setSensorStatus('active');
    }
  };

  // 计算实时测量角度
  const liveSensorAngle = (() => {
    if (sensorStatus !== 'active' || rawBeta === null) return null;
    const base = zeroOffset ?? 0;
    const delta = Math.abs(rawBeta - base);
    if (isFlexion) {
      return Math.round(Math.max(0, Math.min(150, delta)));
    }
    return Math.round(Math.max(-10, Math.min(45, delta)));
  })();

  const displayedAngle = lockedAngle ?? liveSensorAngle ?? manualAngle;

  const arcMax = isFlexion ? 150 : 45;
  const clampedForArc = Math.max(0, Math.min(arcMax, Math.abs(displayedAngle)));
  const rad = (clampedForArc * Math.PI) / 180;
  const lineEndX = 110 + Math.cos(-rad) * 76;
  const lineEndY = 118 + Math.sin(-rad) * 76;

  const overMeniscusCap = isFlexion && meniscusCapDeg !== null && displayedAngle > meniscusCapDeg;

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="手机辅助量角器">
      <div className="timer-sheet">
        <div className="row-between">
          <div>
            <div className="small" style={{ color: 'var(--brand-primary)', fontWeight: 600 }}>
              手机水平仪辅助量角
            </div>
            <h2 style={{ margin: '2px 0 0', fontSize: 18, fontWeight: 600 }}>
              {isFlexion ? '测量弯腿（屈膝）角度' : '测量伸直角度'}
            </h2>
          </div>
          <button type="button" className="btn btn--ghost btn--sm" onClick={onClose} aria-label="关闭量角器">
            <IconClose size={18} />
          </button>
        </div>

        {/* 骨科量角器可视化 */}
        <div className="gonio-stage">
          <svg viewBox="0 0 220 132" style={{ width: '100%', maxWidth: 250, display: 'block', margin: '0 auto' }}>
            {/* 半圆刻度弧 */}
            <path d="M 34 118 A 76 76 0 0 1 186 118" fill="none" stroke="#E2E8F0" strokeWidth="2" />
            <line x1="28" y1="118" x2="192" y2="118" stroke="#CBD5E1" strokeWidth="1.5" strokeDasharray="3 3" />
            {/* 90° 参考垂线 */}
            <line x1="110" y1="36" x2="110" y2="118" stroke={meniscusCapDeg === 90 ? '#C2592A' : '#E2E8F0'} strokeWidth="1.2" strokeDasharray="3 3" />
            {/* 当前角度指针 */}
            <line
              x1="110"
              y1="118"
              x2={lineEndX}
              y2={lineEndY}
              stroke={overMeniscusCap ? '#B91C1C' : '#0F6B75'}
              strokeWidth="3"
              strokeLinecap="round"
            />
            <circle cx="110" cy="118" r="5" fill="#FFFFFF" stroke="#1E293B" strokeWidth="2" />
            <text x="110" y="28" textAnchor="middle" fontSize="10" fill={meniscusCapDeg === 90 ? '#9A3412' : '#64748B'}>
              90°{meniscusCapDeg === 90 ? '（半月板保护线）' : ''}
            </text>
          </svg>
          <div className="gonio-readout tabular">
            {displayedAngle}°
          </div>
          <div className="small muted">
            {lockedAngle !== null
              ? '已锁定角度，点击下方保存即可'
              : sensorStatus === 'active'
                ? zeroOffset === null
                  ? '传感器已开启：先贴紧小腿点“设为 0° 起点”'
                  : '实时感应中：弯腿/伸直到位后点“锁定读数”或直接保存'
                : isFlexion
                  ? '0° 为伸直，数值越大弯曲越多'
                  : '0° 为完全伸直（越接近 0° 越好）'}
          </div>
        </div>

        {overMeniscusCap && (
          <div className="banner banner--caution" style={{ padding: '8px 10px' }}>
            <div className="banner-body small">
              当前开启了半月板保护（上限 {meniscusCapDeg}°），请确认是否已获医生放行再继续加大角度。
            </div>
          </div>
        )}

        {/* 传感器操作区 */}
        {sensorStatus === 'idle' && (
          <div className="stack-sm">
            <div className="panel" style={{ padding: 12, background: 'var(--bg-subtle)' }}>
              <div className="small" style={{ fontWeight: 600, marginBottom: 4 }}>
                怎么用手机量（2 步）：
              </div>
              <ol className="exercise-cue-list" style={{ marginTop: 2 }}>
                <li>把手机侧边轻贴在<strong>小腿前侧</strong>，点击“设为 0° 起点”。</li>
                <li>慢慢{isFlexion ? '弯腿到极限' : '把腿压直'}，看到稳定度数后点击保存。</li>
              </ol>
            </div>
            <button type="button" className="btn btn--primary btn--full" onClick={handleEnableSensor}>
              开启 iPhone 传感器自动量角
            </button>
          </div>
        )}

        {sensorStatus === 'active' && (
          <div className="row">
            <button
              type="button"
              className="btn btn--secondary btn--full"
              onClick={() => {
                if (rawBeta !== null) {
                  setZeroOffset(rawBeta);
                  setLockedAngle(null);
                }
              }}
            >
              设为 0° 起点
            </button>
            <button
              type="button"
              className="btn btn--ghost"
              onClick={() => setLockedAngle((prev) => (prev === null ? displayedAngle : null))}
            >
              {lockedAngle !== null ? '解除锁定' : '锁定读数'}
            </button>
          </div>
        )}

        {(sensorStatus === 'unsupported' || sensorStatus === 'denied') && (
          <div className="banner banner--info" style={{ padding: '8px 10px' }}>
            <div className="banner-body small">
              {sensorStatus === 'denied'
                ? '未授予动作与方向传感器权限，请使用下方滑块直接记录角度（可在 iOS 设置中重新允许）。'
                : '当前设备未检测到陀螺仪（电脑端预览常见），请直接用下方滑块记录角度。'}
            </div>
          </div>
        )}

        {/* 始终保留手动微调兜底 */}
        <div className="field">
          <div className="field-label-row">
            <span className="field-label">手动微调</span>
            <span className="field-hint tabular">
              {isFlexion ? '0° – 150°' : '-10° – 45°'}
            </span>
          </div>
          <div className="stepper-row">
            <button
              type="button"
              className="stepper-btn"
              onClick={() => {
                setLockedAngle(null);
                setSensorStatus((s) => (s === 'active' ? 'idle' : s));
                setManualAngle((prev) => Math.max(isFlexion ? 0 : -10, prev - (isFlexion ? 5 : 1)));
              }}
            >
              {isFlexion ? '-5' : '-1'}
            </button>
            <input
              type="range"
              className="range-input"
              min={isFlexion ? 0 : -10}
              max={isFlexion ? 150 : 45}
              step={1}
              value={displayedAngle}
              onChange={(e) => {
                setLockedAngle(null);
                setSensorStatus((s) => (s === 'active' ? 'idle' : s));
                setManualAngle(Number(e.target.value));
              }}
              aria-label="手动调整角度"
            />
            <button
              type="button"
              className="stepper-btn"
              onClick={() => {
                setLockedAngle(null);
                setSensorStatus((s) => (s === 'active' ? 'idle' : s));
                setManualAngle((prev) => Math.min(isFlexion ? 150 : 45, prev + (isFlexion ? 5 : 1)));
              }}
            >
              {isFlexion ? '+5' : '+1'}
            </button>
          </div>
        </div>

        <button
          type="button"
          className="btn btn--primary btn--lg btn--full"
          onClick={() => {
            onSave(displayedAngle);
            onClose();
          }}
        >
          <IconCheck size={17} />
          保存 {displayedAngle}° 到今日记录
        </button>

        <div className="small muted" style={{ textAlign: 'center' }}>
          手机自测仅作居家趋势参考，复诊请以医生量角尺为准。
        </div>
      </div>
    </div>
  );
}

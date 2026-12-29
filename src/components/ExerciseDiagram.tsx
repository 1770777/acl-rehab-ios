import { useEffect, useState } from 'react';
import { getExerciseKinematicSpec, type KinematicArchetype } from '../lib/exerciseKinematics';

export type DiagramPhase = 'preview' | 'hold' | 'rest' | 'done';

interface ExerciseDiagramProps {
  exerciseId: string;
  hasMeniscusRepair: boolean;
  variant: 'thumbnail' | 'stage';
  phase?: DiagramPhase;
  phaseProgress?: number;
}

export interface IllustrationEntry {
  peak: string;
  rest?: string;
}

/**
 * 已生成的 Nano Banana 3 高清医学插画映射（术前 5 项 + 术后 0–2 周 6 项全覆盖）
 */
export const ILLUSTRATION_ASSETS: Partial<Record<KinematicArchetype, IllustrationEntry>> = {
  'ankle-pump': {
    peak: 'illustrations/ankle-pump-peak.jpg',
    rest: 'illustrations/ankle-pump-rest.jpg',
  },
  'quad-set': {
    peak: 'illustrations/quad-set-peak.jpg',
    rest: 'illustrations/quad-set-rest.jpg',
  },
  'heel-prop': {
    peak: 'illustrations/heel-prop-peak.jpg',
  },
  slr: {
    peak: 'illustrations/slr-peak.jpg',
    rest: 'illustrations/slr-rest.jpg',
  },
  'heel-slide': {
    peak: 'illustrations/heel-slide-peak.jpg',
  },
  'ice-elevate': {
    peak: 'illustrations/ice-elevate-peak.jpg',
  },
};

function resolveAssetUrl(relPath: string): string {
  const base = import.meta.env.BASE_URL || './';
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  return `${normalizedBase}${relPath}`;
}

const DEG = Math.PI / 180;
function polar(ox: number, oy: number, len: number, angleDeg: number): [number, number] {
  const rad = angleDeg * DEG;
  return [ox + Math.cos(rad) * len, oy + Math.sin(rad) * len];
}
function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * 阶段二至四（暂待 AI 配额刷新）使用的同配色饱满人体扁平医学矢量插画：
 * 与 Nano Banana 3 保持一致的 #F4F7F9 底色、青灰运动服 #7EB3BC、浅灰短裤 #CBD5E1、暖肤色 #F3D0B1 与暖橙肌群高亮 #D9683A。
 */
function FilledClinicalVector({
  archetype,
  peakAngleDeg,
  startAngleDeg,
  isMeniscusCapped,
  t,
}: {
  archetype: KinematicArchetype;
  peakAngleDeg: number;
  startAngleDeg: number;
  isMeniscusCapped: boolean;
  t: number;
}) {
  const ink = '#334155';
  const shirt = '#7EB3BC';
  const shorts = '#CBD5E1';
  const skin = '#F3D0B1';
  const skinFar = '#E5BE9E';
  const hair = '#6B5240';
  const muscle = '#D9683A';
  const propFill = '#DCE6EB';
  const propStroke = '#94A3B8';

  const drawLimb = (
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    w: number,
    color: string,
    highlight = false,
  ) => (
    <g>
      <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={ink} strokeWidth={w + 2.6} strokeLinecap="round" />
      <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={color} strokeWidth={w} strokeLinecap="round" />
      {highlight && (
        <line
          x1={lerp(x1, x2, 0.16)}
          y1={lerp(y1, y2, 0.16)}
          x2={lerp(x1, x2, 0.84)}
          y2={lerp(y1, y2, 0.84)}
          stroke={muscle}
          strokeWidth={Math.max(5, w * 0.52)}
          strokeLinecap="round"
          opacity={0.45 + 0.35 * t}
        />
      )}
    </g>
  );

  const drawHead = (cx: number, cy: number) => (
    <g>
      <circle cx={cx} cy={cy} r={10.5} fill={skin} stroke={ink} strokeWidth={1.6} />
      <path d={`M ${cx - 10} ${cy - 2} A 10.5 10.5 0 0 1 ${cx + 6} ${cy - 9} Q ${cx - 2} ${cy - 4} ${cx - 10} ${cy - 2} Z`} fill={hair} />
    </g>
  );

  const drawMat = (y = 148) => (
    <rect x="28" y={y} width="264" height="8" rx="4" fill={propFill} stroke={propStroke} strokeWidth={1.2} />
  );

  switch (archetype) {
    case 'seated-flex': {
      const flexDeg = lerp(startAngleDeg, peakAngleDeg, t);
      const [ankleX, ankleY] = polar(184, 90, 52, flexDeg);
      const [toeX, toeY] = polar(ankleX, ankleY, 15, flexDeg - 78);
      return (
        <g>
          <rect x="52" y="96" width="128" height="58" rx="6" fill={propFill} stroke={propStroke} strokeWidth={1.3} />
          {drawLimb(122, 90, 184, 90, 14, shorts)}
          {drawLimb(122, 46, 122, 88, 22, shirt)}
          {drawHead(122, 30)}
          {drawLimb(122, 54, 144, 88, 8.5, skin)}
          {/* 90° 保护参考线 */}
          <line x1="184" y1="90" x2="184" y2="156" stroke={isMeniscusCapped ? muscle : '#CBD5E1'} strokeWidth={1.3} strokeDasharray="4 3" />
          {drawLimb(136, 90, 184, 90, 13, skin, true)}
          {drawLimb(184, 90, ankleX, ankleY, 10.5, skin)}
          {drawLimb(ankleX, ankleY, toeX, toeY, 7.5, skin)}
        </g>
      );
    }

    case 'standing-tke': {
      const bend = lerp(24, 0, t);
      const ankleX = 166;
      const ankleY = 144;
      const kneeX = ankleX + Math.sin(bend * DEG) * 44;
      const kneeY = ankleY - Math.cos(bend * DEG) * 44;
      const hipX = 160;
      const hipY = kneeY - 40;
      return (
        <g>
          {drawMat(150)}
          <rect x="248" y="84" width="10" height="34" rx="3" fill={propFill} stroke={propStroke} strokeWidth={1.2} />
          <line x1={kneeX} y1={kneeY} x2="248" y2="100" stroke={muscle} strokeWidth={3} strokeDasharray="5 3" />
          {drawLimb(hipX, hipY, hipX - 8, 144, 11, skinFar)}
          {drawLimb(hipX, hipY - 34, hipX, hipY, 20, shirt)}
          {drawHead(hipX, hipY - 48)}
          {drawLimb(hipX, hipY, kneeX, kneeY, 13, skin, true)}
          {drawLimb(hipX, hipY, lerp(hipX, kneeX, 0.45), lerp(hipY, kneeY, 0.45), 14, shorts)}
          {drawLimb(kneeX, kneeY, ankleX, ankleY, 10.5, skin)}
          {drawLimb(ankleX, ankleY, ankleX + 16, ankleY + 2, 7.5, skin)}
        </g>
      );
    }

    case 'wall-squat': {
      const squatDeg = lerp(8, peakAngleDeg, t);
      const drop = (squatDeg / 60) * 28;
      const wallX = 112;
      const hipX = wallX + 14;
      const hipY = 76 + drop;
      const kneeX = lerp(146, 174, squatDeg / 60);
      const kneeY = lerp(112, 102, squatDeg / 60);
      const ankleX = 176;
      const ankleY = 144;
      return (
        <g>
          <rect x="96" y="12" width="16" height="142" fill={propFill} stroke={propStroke} strokeWidth={1.2} />
          {drawMat(150)}
          {drawLimb(hipX, hipY - 34, hipX, hipY, 20, shirt)}
          {drawHead(hipX, hipY - 48)}
          {drawLimb(hipX, hipY, kneeX, kneeY, 13.5, skin, true)}
          {drawLimb(hipX, hipY, lerp(hipX, kneeX, 0.45), lerp(hipY, kneeY, 0.45), 14.5, shorts)}
          {drawLimb(kneeX, kneeY, ankleX, ankleY, 10.5, skin)}
          {drawLimb(ankleX, ankleY, ankleX + 16, ankleY + 2, 7.5, skin)}
        </g>
      );
    }

    case 'heel-raise': {
      const lift = lerp(0, 13, t);
      const x = 148;
      const ankleY = 144 - lift;
      const kneeY = 102 - lift;
      const hipY = 64 - lift;
      return (
        <g>
          {drawMat(150)}
          <path d="M 204 74 L 204 150 M 204 112 L 236 112 L 236 150" fill="none" stroke={propStroke} strokeWidth={3} strokeLinecap="round" />
          {drawLimb(x, hipY - 32, x, hipY, 20, shirt)}
          {drawHead(x, hipY - 46)}
          {drawLimb(x + 4, hipY - 22, 202, 82, 8, skin)}
          {drawLimb(x, hipY, x + 2, kneeY, 13, shorts)}
          {drawLimb(x + 2, kneeY, x, ankleY, 11, skin, true)}
          {drawLimb(x, ankleY, x + 18, 147, 7.5, skin)}
        </g>
      );
    }

    case 'single-leg-balance': {
      const x = 152;
      return (
        <g>
          {drawMat(150)}
          <rect x="206" y="80" width="44" height="70" rx="4" fill={propFill} stroke={propStroke} strokeWidth={1.2} />
          {drawLimb(x, 74, x - 18, 108, 11, skinFar)}
          {drawLimb(x - 18, 108, x - 24, 132, 9.5, skinFar)}
          {drawLimb(x, 40, x, 74, 20, shirt)}
          {drawHead(x, 25)}
          {drawLimb(x + 4, 48, 208, 82, 8, skin)}
          {drawLimb(x, 74, x + 5, 112, 13, skin, true)}
          {drawLimb(x, 74, x + 2, 92, 14, shorts)}
          {drawLimb(x + 5, 112, x, 145, 10.5, skin)}
          {drawLimb(x, 145, x + 16, 147, 7.5, skin)}
        </g>
      );
    }

    case 'glute-bridge': {
      const lift = lerp(0, 26, t);
      const hipY = 128 - lift;
      const kneeY = 92 - lift * 0.2;
      return (
        <g>
          {drawMat(144)}
          {drawHead(66, 128)}
          {drawLimb(86, 130, 148, hipY, 20, shirt)}
          {drawLimb(148, hipY, 204, kneeY, 13.5, skin, true)}
          {drawLimb(148, hipY, 174, lerp(hipY, kneeY, 0.45), 14.5, shorts)}
          {drawLimb(204, kneeY, 224, 139, 10.5, skin)}
          {drawLimb(224, 139, 240, 141, 7.5, skin)}
        </g>
      );
    }

    case 'step-down': {
      const drop = lerp(0, 20, t);
      const footX = 144;
      const footY = 118;
      const kneeX = footX + 8 + t * 14;
      const kneeY = 86 + drop * 0.45;
      const hipX = footX - 6 - t * 6;
      const hipY = 54 + drop;
      const freeY = lerp(120, 146, t);
      return (
        <g>
          {drawMat(150)}
          <rect x="86" y="122" width="80" height="28" rx="4" fill={propFill} stroke={propStroke} strokeWidth={1.3} />
          {drawLimb(hipX, hipY, 186, freeY - 24, 11, skinFar)}
          {drawLimb(186, freeY - 24, 194, freeY, 9.5, skinFar)}
          {drawLimb(hipX + 2, hipY - 26, hipX, hipY, 19, shirt)}
          {drawHead(hipX + 4, hipY - 38)}
          {drawLimb(hipX, hipY, kneeX, kneeY, 13, skin, true)}
          {drawLimb(hipX, hipY, lerp(hipX, kneeX, 0.46), lerp(hipY, kneeY, 0.46), 14, shorts)}
          {drawLimb(kneeX, kneeY, footX, footY, 10.5, skin)}
          {drawLimb(footX, footY, footX + 16, footY + 2, 7.5, skin)}
        </g>
      );
    }

    case 'clamshell': {
      const openDeg = lerp(0, 36, t);
      const hipX = 148;
      const hipY = 114;
      const [topKneeX, topKneeY] = polar(hipX, hipY, 54, 16 - openDeg);
      return (
        <g>
          {drawMat(144)}
          {drawHead(68, 112)}
          {drawLimb(84, 114, hipX, hipY, 20, shirt)}
          {drawLimb(hipX, hipY, 200, 130, 12, skinFar)}
          {drawLimb(200, 130, 184, 139, 10, skinFar)}
          <line x1="192" y1="128" x2={topKneeX - 6} y2={topKneeY + 2} stroke={muscle} strokeWidth={3} strokeDasharray="4 2" />
          {drawLimb(hipX, hipY, topKneeX, topKneeY, 13, skin, true)}
          {drawLimb(hipX, hipY, lerp(hipX, topKneeX, 0.45), lerp(hipY, topKneeY, 0.45), 14, shorts)}
          {drawLimb(topKneeX, topKneeY, 184, 139, 10.5, skin)}
        </g>
      );
    }

    case 'split-squat': {
      const drop = lerp(0, 26, t);
      const hipX = 150;
      const hipY = 66 + drop;
      const fKneeX = lerp(178, 198, t);
      const fKneeY = lerp(108, 102, t);
      return (
        <g>
          {drawMat(150)}
          {drawLimb(hipX, hipY, 124, 110 + drop * 0.75, 11.5, skinFar)}
          {drawLimb(124, 110 + drop * 0.75, 104, 146, 10, skinFar)}
          {drawLimb(hipX + 2, hipY - 28, hipX, hipY, 19, shirt)}
          {drawHead(hipX + 4, hipY - 40)}
          {drawLimb(hipX, hipY, fKneeX, fKneeY, 13, skin, true)}
          {drawLimb(hipX, hipY, lerp(hipX, fKneeX, 0.45), lerp(hipY, fKneeY, 0.45), 14, shorts)}
          {drawLimb(fKneeX, fKneeY, 194, 146, 10.5, skin)}
          {drawLimb(194, 146, 210, 147, 7.5, skin)}
        </g>
      );
    }

    case 'soft-landing':
    default: {
      const drop = lerp(0, 24, t);
      const hipX = 144 - drop * 0.25;
      const hipY = 66 + drop;
      const kneeX = 162 + drop * 0.5;
      const kneeY = 108 + drop * 0.2;
      return (
        <g>
          {drawMat(150)}
          {drawLimb(hipX + 8, hipY - 26, hipX, hipY, 19, shirt)}
          {drawHead(hipX + 12, hipY - 38)}
          {drawLimb(hipX, hipY, kneeX, kneeY, 13, skin, true)}
          {drawLimb(hipX, hipY, lerp(hipX, kneeX, 0.45), lerp(hipY, kneeY, 0.45), 14, shorts)}
          {drawLimb(kneeX, kneeY, 156, 146, 10.5, skin)}
          {drawLimb(156, 146, 174, 147, 7.5, skin)}
        </g>
      );
    }
  }
}

/**
 * 统一医学插画演示组件：
 * - 术前与术后 0–2 周：使用 Nano Banana 3 高清医学插画（动态动作双关键帧平滑切换）
 * - 阶段二至四：使用同配色饱满人体医学矢量插画（零 404 裂图，支持相位锁死动画）
 */
export function ExerciseDiagram({
  exerciseId,
  hasMeniscusRepair,
  variant,
  phase = 'preview',
  phaseProgress = 0,
}: ExerciseDiagramProps) {
  const spec = getExerciseKinematicSpec(exerciseId, hasMeniscusRepair);
  const assets = ILLUSTRATION_ASSETS[spec.archetype];
  const peakSrc = assets ? resolveAssetUrl(assets.peak) : null;
  const restSrc = assets?.rest ? resolveAssetUrl(assets.rest) : null;

  const [previewShowPeak, setPreviewShowPeak] = useState(true);
  const [clockSec, setClockSec] = useState(0);

  useEffect(() => {
    if (variant !== 'stage') return;
    if (peakSrc && restSrc && phase === 'preview') {
      setPreviewShowPeak(true);
      const id = window.setInterval(() => setPreviewShowPeak((prev) => !prev), 1500);
      return () => window.clearInterval(id);
    }
    if (!peakSrc) {
      let rafId = 0;
      const start = performance.now();
      const tick = (now: number) => {
        setClockSec((now - start) / 1000);
        rafId = window.requestAnimationFrame(tick);
      };
      rafId = window.requestAnimationFrame(tick);
      return () => window.cancelAnimationFrame(rafId);
    }
    return undefined;
  }, [variant, phase, peakSrc, restSrc]);

  // 矢量平滑进度（仅用于无位图资源的阶段二至四）
  let vectorT = 0.9;
  if (!peakSrc && variant === 'stage') {
    if (phase === 'preview') {
      vectorT = 0.5 - 0.5 * Math.cos(clockSec * 1.9);
    } else if (phase === 'hold') {
      vectorT = phaseProgress < 0.25 ? Math.min(1, phaseProgress / 0.25) : 1;
    } else if (phase === 'rest') {
      vectorT = phaseProgress < 0.45 ? Math.max(0, 1 - phaseProgress / 0.45) : 0;
    } else {
      vectorT = 0;
    }
  }

  if (variant === 'thumbnail') {
    return (
      <div className="diagram-thumb" aria-hidden="true">
        {peakSrc ? (
          <img src={peakSrc} alt="" className="diagram-thumb-img" loading="lazy" decoding="async" />
        ) : (
          <svg viewBox="20 10 280 156" className="diagram-thumb-img">
            <FilledClinicalVector
              archetype={spec.archetype}
              peakAngleDeg={spec.peakAngleDeg}
              startAngleDeg={spec.startAngleDeg}
              isMeniscusCapped={spec.isMeniscusCapped}
              t={0.9}
            />
          </svg>
        )}
      </div>
    );
  }

  const showPeakFrame = !restSrc || phase === 'hold' || (phase === 'preview' && previewShowPeak);
  const stageAngleText =
    spec.peakAngleDeg === 0
      ? `${spec.angleUnitLabel} 0°`
      : `${spec.angleUnitLabel} ${Math.abs(spec.peakAngleDeg)}°`;

  return (
    <div className="diagram-stage" role="img" aria-label={`${spec.postureLabel}医学动作示范`}>
      <div className="diagram-stage-meta">
        <span className="diagram-tag">{spec.targetMuscleLabel}</span>
        <span className="diagram-angle tabular">
          {stageAngleText}
          {spec.isMeniscusCapped ? ' · 半月板限≤90°' : ''}
        </span>
      </div>

      <div className="diagram-frame-box">
        {peakSrc ? (
          <>
            {restSrc && (
              <img
                src={restSrc}
                alt={`${spec.postureLabel}起始姿势`}
                className="diagram-frame-img"
                style={{ opacity: showPeakFrame ? 0 : 1 }}
                decoding="async"
              />
            )}
            <img
              src={peakSrc}
              alt={`${spec.postureLabel}发力姿势`}
              className="diagram-frame-img"
              style={{ opacity: showPeakFrame ? 1 : 0 }}
              decoding="async"
            />
          </>
        ) : (
          <svg viewBox="0 0 320 166" className="diagram-frame-img">
            <FilledClinicalVector
              archetype={spec.archetype}
              peakAngleDeg={spec.peakAngleDeg}
              startAngleDeg={spec.startAngleDeg}
              isMeniscusCapped={spec.isMeniscusCapped}
              t={vectorT}
            />
          </svg>
        )}
      </div>

      {spec.safetyAnnotation && (
        <div className="diagram-safety-note">要点：{spec.safetyAnnotation}</div>
      )}
    </div>
  );
}

import { useEffect, useState } from 'react';
import { getExerciseKinematicSpec } from '../lib/exerciseKinematics';

export type DiagramPhase = 'preview' | 'hold' | 'rest' | 'done';

interface ExerciseDiagramProps {
  exerciseId: string;
  hasMeniscusRepair: boolean;
  variant: 'thumbnail' | 'stage';
  phase?: DiagramPhase;
  /** 0..1 当前计时段内进度 */
  phaseProgress?: number;
}

const DEG = Math.PI / 180;

function polar(ox: number, oy: number, len: number, angleDeg: number): [number, number] {
  const rad = angleDeg * DEG;
  return [ox + Math.cos(rad) * len, oy + Math.sin(rad) * len];
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function easeOutCubic(t: number): number {
  const clamped = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - clamped, 3);
}

/**
 * 骨科图谱细线条解剖动态示意图（支持缩略静态图 + 计时相位锁死动画）
 */
export function ExerciseDiagram({
  exerciseId,
  hasMeniscusRepair,
  variant,
  phase = 'preview',
  phaseProgress = 0,
}: ExerciseDiagramProps) {
  const spec = getExerciseKinematicSpec(exerciseId, hasMeniscusRepair);
  const [clockSec, setClockSec] = useState(0);

  // 仅在跟练大画幅（stage）启用流畅 rAF 驱动，列表缩略图静态渲染零耗电
  useEffect(() => {
    if (variant !== 'stage') return;
    let rafId = 0;
    const start = performance.now();
    const tick = (now: number) => {
      setClockSec((now - start) / 1000);
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [variant]);

  // 计算动作插值 t (0 = 起始位, 1 = 发力顶点) 与等长保持时的肌群脉动
  let t = 0.88;
  let pulse = 0.85;
  if (variant === 'stage') {
    if (phase === 'preview') {
      // 柔和循环预览，方便开始前先看清动作轨迹
      t = 0.5 - 0.5 * Math.cos(clockSec * 1.9);
      pulse = 0.5 + 0.5 * t;
    } else if (phase === 'hold') {
      // 前 22% 匀速起升到位，后 78% 稳稳停在顶点做等长保持 + 肌群微脉动
      t = phaseProgress < 0.22 ? easeOutCubic(phaseProgress / 0.22) : 1;
      pulse = 0.62 + 0.38 * Math.sin(clockSec * 5.2);
    } else if (phase === 'rest') {
      // 前 45% 缓慢离心回落，随后完全放松
      t = phaseProgress < 0.45 ? 1 - easeOutCubic(phaseProgress / 0.45) : 0;
      pulse = 0.18;
    } else {
      t = 0;
      pulse = 0.2;
    }
  }

  const currentAngle = Math.round(lerp(spec.startAngleDeg, spec.peakAngleDeg, t));
  const isThumb = variant === 'thumbnail';
  const strokeMain = isThumb ? 2.4 : 1.75;
  const strokeThin = isThumb ? 1.5 : 1.1;
  const muscleOpacity = isThumb ? 0.34 : 0.16 + 0.28 * pulse;
  const muscleStrokeOpacity = isThumb ? 0.85 : 0.45 + 0.5 * pulse;

  const renderJoint = (x: number, y: number, active = false) => (
    <g>
      <circle
        cx={x}
        cy={y}
        r={isThumb ? 4.2 : 3.6}
        fill="#FFFFFF"
        stroke={active ? '#0F6B75' : '#1E293B'}
        strokeWidth={isThumb ? 2 : 1.5}
      />
      {active && <circle cx={x} cy={y} r={1.6} fill="#0F6B75" />}
    </g>
  );

  const renderMuscleHighlight = (x1: number, y1: number, x2: number, y2: number, offset = -6, width = 10) => {
    const mx = (x1 + x2) / 2;
    const my = (y1 + y2) / 2;
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy) || 1;
    const nx = (-dy / len) * offset;
    const ny = (dx / len) * offset;
    const cx = mx + nx;
    const cy = my + ny;
    const sx = x1 + dx * 0.18 + nx * 0.5;
    const sy = y1 + dy * 0.18 + ny * 0.5;
    const ex = x1 + dx * 0.82 + nx * 0.5;
    const ey = y1 + dy * 0.82 + ny * 0.5;
    return (
      <g>
        <path
          d={`M ${sx} ${sy} Q ${cx} ${cy} ${ex} ${ey}`}
          fill="none"
          stroke="#C2592A"
          strokeWidth={width}
          strokeLinecap="round"
          opacity={muscleOpacity}
        />
        <path
          d={`M ${sx} ${sy} Q ${cx} ${cy} ${ex} ${ey}`}
          fill="none"
          stroke="#C2592A"
          strokeWidth={1.3}
          strokeDasharray="3 2.5"
          strokeLinecap="round"
          opacity={muscleStrokeOpacity}
        />
      </g>
    );
  };

  const renderSupineTorso = (hipX: number, hipY: number, pillow = true) => (
    <g>
      {/* 床面/检查床参考线 */}
      <line x1="20" y1="142" x2="300" y2="142" stroke="#CBD5E1" strokeWidth={1.2} />
      <line x1="20" y1="146" x2="300" y2="146" stroke="#E2E8F0" strokeWidth={3} />
      {pillow && (
        <rect x="34" y="130" width="32" height="11" rx="5" fill="#F1F5F9" stroke="#94A3B8" strokeWidth={1} />
      )}
      {/* 头部与躯干（骨科侧视细线条） */}
      <circle cx="52" cy="119" r="10.5" fill="#FFFFFF" stroke="#1E293B" strokeWidth={strokeMain} />
      <path
        d={`M 63 124 L ${hipX} ${hipY}`}
        stroke="#1E293B"
        strokeWidth={isThumb ? 12 : 10}
        strokeLinecap="round"
        opacity={0.08}
      />
      <path
        d={`M 63 122 Q 92 117 ${hipX} ${hipY - 4} L ${hipX} ${hipY + 5} Q 92 132 63 130 Z`}
        fill="#FFFFFF"
        stroke="#1E293B"
        strokeWidth={strokeMain}
        strokeLinejoin="round"
      />
      {/* 手臂平放床面 */}
      <path d="M 74 126 L 108 134 L 136 135" fill="none" stroke="#64748B" strokeWidth={strokeThin} strokeLinecap="round" />
    </g>
  );

  const renderFoot = (ankleX: number, ankleY: number, footAngleDeg: number, active = true) => {
    const [toeX, toeY] = polar(ankleX, ankleY, 20, footAngleDeg);
    const [heelX, heelY] = polar(ankleX, ankleY, 6, footAngleDeg + 150);
    return (
      <path
        d={`M ${heelX} ${heelY} L ${ankleX} ${ankleY} L ${toeX} ${toeY}`}
        fill="none"
        stroke={active ? '#0F6B75' : '#94A3B8'}
        strokeWidth={isThumb ? 3.2 : 2.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    );
  };

  const renderScene = () => {
    const hipX = 136;
    const hipY = 128;

    switch (spec.archetype) {
      case 'ankle-pump': {
        const kneeX = 204;
        const kneeY = 124;
        const ankleX = 266;
        const ankleY = 120;
        // 勾脚(-105°) <-> 绷脚(-48°)
        const footAngle = lerp(-46, -108, t);
        return (
          <g>
            {renderSupineTorso(hipX, hipY)}
            {/* 小腿垫枕 */}
            <rect x="208" y="130" width="44" height="12" rx="4" fill="#EAF4F5" stroke="#94C5CB" strokeWidth={1.1} />
            {/* 患腿骨骼轮廓 */}
            <line x1={hipX} y1={hipY} x2={kneeX} y2={kneeY} stroke="#1E293B" strokeWidth={strokeMain + 1} strokeLinecap="round" />
            <line x1={kneeX} y1={kneeY} x2={ankleX} y2={ankleY} stroke="#1E293B" strokeWidth={strokeMain + 0.6} strokeLinecap="round" />
            {renderMuscleHighlight(kneeX, kneeY, ankleX, ankleY, 7, 9)}
            {renderFoot(ankleX, ankleY, footAngle, true)}
            {/* 勾脚/绷脚方向弧 */}
            <path d="M 278 96 A 24 24 0 0 1 290 118" fill="none" stroke="#0F6B75" strokeWidth={1.2} strokeDasharray="3 2" />
            {renderJoint(hipX, hipY)}
            {renderJoint(kneeX, kneeY)}
            {renderJoint(ankleX, ankleY, true)}
          </g>
        );
      }

      case 'quad-set': {
        const kneeX = 204;
        const kneeY = lerp(124, 130, t);
        const ankleX = 270;
        const ankleY = 130;
        return (
          <g>
            {renderSupineTorso(hipX, hipY)}
            {/* 膝窝薄毛巾 */}
            <ellipse cx={kneeX} cy="137" rx="14" ry="4.5" fill="#EAF4F5" stroke="#0F6B75" strokeWidth={1.1} />
            <line x1={hipX} y1={hipY} x2={kneeX} y2={kneeY} stroke="#1E293B" strokeWidth={strokeMain + 1} strokeLinecap="round" />
            <line x1={kneeX} y1={kneeY} x2={ankleX} y2={ankleY} stroke="#1E293B" strokeWidth={strokeMain + 0.6} strokeLinecap="round" />
            {renderMuscleHighlight(hipX, hipY, kneeX, kneeY, -9, 12)}
            {renderFoot(ankleX, ankleY, -98, true)}
            {/* 向下压膝力箭头 */}
            <g opacity={0.4 + 0.6 * t}>
              <line x1={kneeX} y1="96" x2={kneeX} y2="116" stroke="#C2592A" strokeWidth={1.8} />
              <path d={`M ${kneeX - 4} 112 L ${kneeX} 118 L ${kneeX + 4} 112`} fill="none" stroke="#C2592A" strokeWidth={1.6} />
            </g>
            {renderJoint(hipX, hipY)}
            {renderJoint(kneeX, kneeY, true)}
            {renderJoint(ankleX, ankleY)}
          </g>
        );
      }

      case 'heel-prop': {
        const ankleX = 268;
        const ankleY = 113;
        const kneeX = 202;
        const kneeY = lerp(116, 121, t);
        return (
          <g>
            {renderSupineTorso(hipX, hipY)}
            {/* 脚跟毛巾卷（重点强调膝窝悬空） */}
            <rect x="252" y="118" width="26" height="23" rx="6" fill="#EAF4F5" stroke="#0F6B75" strokeWidth={1.3} />
            {!isThumb && (
              <text x="265" y="133" textAnchor="middle" fontSize="8" fill="#0F6B75" fontWeight="600">
                垫脚跟
              </text>
            )}
            {/* 膝窝悬空标注线 */}
            <line x1={kneeX} y1={kneeY + 6} x2={kneeX} y2="140" stroke="#0F6B75" strokeWidth={1.1} strokeDasharray="2.5 2.5" />
            {!isThumb && (
              <text x={kneeX} y="156" textAnchor="middle" fontSize="8.5" fill="#0F6B75">
                膝窝悬空 · 靠重力压至 0°
              </text>
            )}
            <line x1={hipX} y1={hipY} x2={kneeX} y2={kneeY} stroke="#1E293B" strokeWidth={strokeMain + 1} strokeLinecap="round" />
            <line x1={kneeX} y1={kneeY} x2={ankleX} y2={ankleY} stroke="#1E293B" strokeWidth={strokeMain + 0.6} strokeLinecap="round" />
            {renderMuscleHighlight(hipX + 18, hipY + 3, ankleX - 18, ankleY + 6, 6, 8)}
            {renderFoot(ankleX, ankleY, -95, true)}
            {/* 重力方向微箭头 */}
            <path d={`M ${kneeX} 92 L ${kneeX} 108 M ${kneeX - 3.5} 104 L ${kneeX} 109 L ${kneeX + 3.5} 104`} fill="none" stroke="#0F6B75" strokeWidth={1.5} />
            {renderJoint(hipX, hipY)}
            {renderJoint(kneeX, kneeY, true)}
            {renderJoint(ankleX, ankleY)}
          </g>
        );
      }

      case 'slr': {
        const liftDeg = lerp(0, spec.peakAngleDeg, t);
        const [kneeX, kneeY] = polar(hipX, hipY, 68, -liftDeg);
        const [ankleX, ankleY] = polar(kneeX, kneeY, 64, -liftDeg);
        // 健侧腿屈膝踩床护腰
        const gKneeX = 188;
        const gKneeY = 86;
        const gAnkleX = 216;
        const gAnkleY = 136;
        return (
          <g>
            {renderSupineTorso(hipX, hipY)}
            {/* 健侧保护腿（浅灰后景） */}
            <path
              d={`M ${hipX} ${hipY} L ${gKneeX} ${gKneeY} L ${gAnkleX} ${gAnkleY} L ${gAnkleX + 14} 138`}
              fill="none"
              stroke="#94A3B8"
              strokeWidth={strokeMain}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            {/* 0° 水平参照虚线 */}
            <line x1={hipX} y1={hipY} x2="270" y2={hipY} stroke="#CBD5E1" strokeWidth={1} strokeDasharray="3 3" />
            {/* 患腿全程锁直 */}
            <line x1={hipX} y1={hipY} x2={kneeX} y2={kneeY} stroke="#1E293B" strokeWidth={strokeMain + 1.2} strokeLinecap="round" />
            <line x1={kneeX} y1={kneeY} x2={ankleX} y2={ankleY} stroke="#1E293B" strokeWidth={strokeMain + 0.8} strokeLinecap="round" />
            {renderMuscleHighlight(hipX, hipY, kneeX, kneeY, -9, 12)}
            {renderFoot(ankleX, ankleY, -90 - liftDeg, true)}
            {/* 实时抬高角度弧 */}
            {liftDeg > 3 && (
              <path
                d={`M ${hipX + 46} ${hipY} A 46 46 0 0 0 ${polar(hipX, hipY, 46, -liftDeg)[0]} ${polar(hipX, hipY, 46, -liftDeg)[1]}`}
                fill="none"
                stroke="#C2592A"
                strokeWidth={1.4}
              />
            )}
            {!isThumb && (
              <text x={hipX + 54} y={hipY - 8} fontSize="10" fontWeight="600" fill="#C2592A">
                {Math.round(liftDeg)}°
              </text>
            )}
            {renderJoint(hipX, hipY, true)}
            {renderJoint(kneeX, kneeY, true)}
            {renderJoint(ankleX, ankleY)}
          </g>
        );
      }

      case 'heel-slide': {
        const flexDeg = lerp(8, spec.peakAngleDeg, t);
        // 大腿长度 68，小腿 64，脚跟始终贴在 y = 136 床面滑行
        const thighRad = (flexDeg / 2) * DEG;
        const kneeX = hipX + Math.cos(thighRad) * 68;
        const kneeY = hipY - Math.sin(thighRad) * 68;
        const dy = 136 - kneeY;
        const dx = Math.sqrt(Math.max(120, 64 * 64 - dy * dy));
        const ankleX = kneeX + dx;
        const ankleY = 136;
        return (
          <g>
            {renderSupineTorso(hipX, hipY)}
            {/* 滑动轨迹虚线 */}
            <line x1="176" y1="138" x2="268" y2="138" stroke="#0F6B75" strokeWidth={1.2} strokeDasharray="3 3" />
            {/* 患腿 */}
            <line x1={hipX} y1={hipY} x2={kneeX} y2={kneeY} stroke="#1E293B" strokeWidth={strokeMain + 1.1} strokeLinecap="round" />
            <line x1={kneeX} y1={kneeY} x2={ankleX} y2={ankleY} stroke="#1E293B" strokeWidth={strokeMain + 0.8} strokeLinecap="round" />
            {renderMuscleHighlight(hipX, hipY, kneeX, kneeY, 8, 10)}
            {renderFoot(ankleX, ankleY, -25, true)}
            {/* 半月板限位警示标签 */}
            {!isThumb && (
              <text x={kneeX} y={kneeY - 12} textAnchor="middle" fontSize="10" fontWeight="600" fill={spec.isMeniscusCapped ? '#9A3412' : '#0F6B75'}>
                屈膝 {Math.round(flexDeg)}°{spec.isMeniscusCapped ? '（限≤90°）' : ''}
              </text>
            )}
            {renderJoint(hipX, hipY)}
            {renderJoint(kneeX, kneeY, true)}
            {renderJoint(ankleX, ankleY)}
          </g>
        );
      }

      case 'ice-elevate': {
        const kneeX = 202;
        const kneeY = 112;
        const ankleX = 268;
        const ankleY = 98;
        return (
          <g>
            {renderSupineTorso(hipX, hipY)}
            {/* 抬高楔形枕 */}
            <polygon points="184,141 284,141 284,104" fill="#EAF4F5" stroke="#94C5CB" strokeWidth={1.2} />
            <line x1={hipX} y1={hipY} x2={kneeX} y2={kneeY} stroke="#1E293B" strokeWidth={strokeMain + 1} strokeLinecap="round" />
            <line x1={kneeX} y1={kneeY} x2={ankleX} y2={ankleY} stroke="#1E293B" strokeWidth={strokeMain + 0.8} strokeLinecap="round" />
            {renderFoot(ankleX, ankleY, -98, true)}
            {/* 膝盖冰袋（清晰冷青矩形+干毛巾底层） */}
            <rect
              x={kneeX - 18}
              y={kneeY - 18}
              width="36"
              height="14"
              rx="5"
              fill="#0F6B75"
              opacity={0.18 + 0.2 * pulse}
              stroke="#0F6B75"
              strokeWidth={1.4}
            />
            {!isThumb && (
              <text x={kneeX} y={kneeY - 24} textAnchor="middle" fontSize="9.5" fontWeight="600" fill="#0F6B75">
                隔干毛巾冰敷 15 分钟
              </text>
            )}
            {renderJoint(hipX, hipY)}
            {renderJoint(kneeX, kneeY, true)}
            {renderJoint(ankleX, ankleY)}
          </g>
        );
      }

      case 'seated-flex': {
        // 床边坐位垂腿：大腿水平，小腿从微伸直向后弯至 peakAngleDeg（半月板保护自动限 90°）
        const sHipX = 122;
        const sHipY = 92;
        const kneeX = 186;
        const kneeY = 92;
        const flexDeg = lerp(spec.startAngleDeg, spec.peakAngleDeg, t);
        // 0° 屈膝 = 水平向右(0°), 90° 屈膝 = 垂直向下(90°), 120° 屈膝 = 向床下内收(120°)
        const [ankleX, ankleY] = polar(kneeX, kneeY, 58, flexDeg);
        return (
          <g>
            {/* 地面与床沿 */}
            <line x1="24" y1="158" x2="296" y2="158" stroke="#CBD5E1" strokeWidth={1.2} />
            <path d="M 60 98 L 182 98 L 182 158" fill="none" stroke="#94A3B8" strokeWidth={1.6} />
            <rect x="60" y="98" width="122" height="10" fill="#F1F5F9" />
            {/* 坐姿躯干与头 */}
            <circle cx="118" cy="34" r="10" fill="#FFFFFF" stroke="#1E293B" strokeWidth={strokeMain} />
            <path d="M 114 46 L 122 92" stroke="#1E293B" strokeWidth={strokeMain + 1.4} strokeLinecap="round" />
            {/* 90° 垂直参考虚线 */}
            <line x1={kneeX} y1={kneeY} x2={kneeX} y2="154" stroke={spec.isMeniscusCapped ? '#C2592A' : '#CBD5E1'} strokeWidth={1.1} strokeDasharray="3 3" />
            {/* 大腿与摆动小腿 */}
            <line x1={sHipX} y1={sHipY} x2={kneeX} y2={kneeY} stroke="#1E293B" strokeWidth={strokeMain + 1.2} strokeLinecap="round" />
            <line x1={kneeX} y1={kneeY} x2={ankleX} y2={ankleY} stroke="#0F6B75" strokeWidth={strokeMain + 1} strokeLinecap="round" />
            {renderMuscleHighlight(sHipX, sHipY, kneeX, kneeY, -8, 10)}
            {renderFoot(ankleX, ankleY, flexDeg - 75, true)}
            {!isThumb && (
              <text x="218" y="88" fontSize="10" fontWeight="600" fill={spec.isMeniscusCapped ? '#9A3412' : '#0F6B75'}>
                {Math.round(flexDeg)}°{spec.isMeniscusCapped ? '（半月板限90°）' : ''}
              </text>
            )}
            {renderJoint(sHipX, sHipY)}
            {renderJoint(kneeX, kneeY, true)}
            {renderJoint(ankleX, ankleY)}
          </g>
        );
      }

      case 'standing-tke': {
        const kneeBend = lerp(24, 0, t);
        const ankleX = 178;
        const ankleY = 148;
        const kneeX = ankleX + Math.sin(kneeBend * DEG) * 50;
        const kneeY = ankleY - Math.cos(kneeBend * DEG) * 50;
        const sHipX = 172;
        const sHipY = kneeY - 46;
        return (
          <g>
            <line x1="30" y1="154" x2="290" y2="154" stroke="#CBD5E1" strokeWidth={1.2} />
            {/* 弹力带固定点 */}
            <rect x="256" y="82" width="8" height="32" rx="2" fill="#E2E8F0" stroke="#94A3B8" strokeWidth={1} />
            <line x1={kneeX} y1={kneeY} x2="256" y2="98" stroke="#C2592A" strokeWidth={2.2} strokeDasharray="4 2" />
            {/* 躯干 */}
            <circle cx={sHipX} cy="24" r="9.5" fill="#FFFFFF" stroke="#1E293B" strokeWidth={strokeMain} />
            <line x1={sHipX} y1="34" x2={sHipX} y2={sHipY} stroke="#1E293B" strokeWidth={strokeMain + 1.2} strokeLinecap="round" />
            {/* 患腿 */}
            <line x1={sHipX} y1={sHipY} x2={kneeX} y2={kneeY} stroke="#1E293B" strokeWidth={strokeMain + 1.1} strokeLinecap="round" />
            <line x1={kneeX} y1={kneeY} x2={ankleX} y2={ankleY} stroke="#1E293B" strokeWidth={strokeMain + 0.9} strokeLinecap="round" />
            {renderMuscleHighlight(sHipX, sHipY, kneeX, kneeY, -8, 11)}
            {renderFoot(ankleX, ankleY, 0, true)}
            {renderJoint(sHipX, sHipY)}
            {renderJoint(kneeX, kneeY, true)}
            {renderJoint(ankleX, ankleY)}
          </g>
        );
      }

      case 'wall-squat': {
        const squatDeg = lerp(6, spec.peakAngleDeg, t);
        const drop = (squatDeg / 60) * 30;
        const wallX = 114;
        const sHipX = wallX + 10;
        const sHipY = 78 + drop;
        const ankleX = 176;
        const ankleY = 148;
        const kneeX = lerp(146, 174, squatDeg / 60);
        const kneeY = lerp(114, 104, squatDeg / 60);
        return (
          <g>
            {/* 墙面与地面 */}
            <line x1={wallX} y1="16" x2={wallX} y2="154" stroke="#94A3B8" strokeWidth={2.2} />
            <line x1="80" y1="154" x2="270" y2="154" stroke="#CBD5E1" strokeWidth={1.2} />
            {/* 贴墙躯干与头 */}
            <circle cx={sHipX} cy={sHipY - 50} r="9.5" fill="#FFFFFF" stroke="#1E293B" strokeWidth={strokeMain} />
            <line x1={sHipX} y1={sHipY - 40} x2={sHipX} y2={sHipY} stroke="#1E293B" strokeWidth={strokeMain + 1.4} strokeLinecap="round" />
            {/* 腿部 */}
            <line x1={sHipX} y1={sHipY} x2={kneeX} y2={kneeY} stroke="#1E293B" strokeWidth={strokeMain + 1.2} strokeLinecap="round" />
            <line x1={kneeX} y1={kneeY} x2={ankleX} y2={ankleY} stroke="#1E293B" strokeWidth={strokeMain + 0.9} strokeLinecap="round" />
            {renderMuscleHighlight(sHipX, sHipY, kneeX, kneeY, -8, 11)}
            {renderFoot(ankleX, ankleY, 0, true)}
            {!isThumb && (
              <text x={kneeX + 16} y={kneeY - 2} fontSize="10" fontWeight="600" fill="#0F6B75">
                {Math.round(squatDeg)}°
              </text>
            )}
            {renderJoint(sHipX, sHipY)}
            {renderJoint(kneeX, kneeY, true)}
            {renderJoint(ankleX, ankleY)}
          </g>
        );
      }

      case 'heel-raise': {
        const lift = lerp(0, 14, t);
        const x = 152;
        const toeX = 172;
        const toeY = 152;
        const ankleY = 148 - lift;
        const kneeY = 104 - lift;
        const sHipY = 64 - lift;
        return (
          <g>
            <line x1="40" y1="154" x2="280" y2="154" stroke="#CBD5E1" strokeWidth={1.2} />
            {/* 扶椅示意 */}
            <path d="M 206 76 L 206 154 M 206 112 L 236 112 L 236 154" fill="none" stroke="#94A3B8" strokeWidth={1.5} />
            <circle cx={x} cy={sHipY - 42} r="9" fill="#FFFFFF" stroke="#1E293B" strokeWidth={strokeMain} />
            <line x1={x} y1={sHipY - 32} x2={x} y2={sHipY} stroke="#1E293B" strokeWidth={strokeMain + 1.2} strokeLinecap="round" />
            {/* 扶椅手臂 */}
            <line x1={x} y1={sHipY - 24} x2="206" y2="82" stroke="#64748B" strokeWidth={strokeThin + 0.4} strokeLinecap="round" />
            <line x1={x} y1={sHipY} x2={x + 2} y2={kneeY} stroke="#1E293B" strokeWidth={strokeMain + 1.1} strokeLinecap="round" />
            <line x1={x + 2} y1={kneeY} x2={x} y2={ankleY} stroke="#1E293B" strokeWidth={strokeMain + 0.9} strokeLinecap="round" />
            {renderMuscleHighlight(x + 2, kneeY, x, ankleY, 8, 10)}
            <line x1={x} y1={ankleY} x2={toeX} y2={toeY} stroke="#0F6B75" strokeWidth={2.6} strokeLinecap="round" />
            {renderJoint(x, sHipY)}
            {renderJoint(x + 2, kneeY)}
            {renderJoint(x, ankleY, true)}
          </g>
        );
      }

      case 'single-leg-balance': {
        const sway = Math.sin(t * Math.PI) * 3;
        const x = 154 + sway;
        return (
          <g>
            <line x1="40" y1="154" x2="280" y2="154" stroke="#CBD5E1" strokeWidth={1.2} />
            <path d="M 206 78 L 206 154" stroke="#94A3B8" strokeWidth={1.6} />
            <circle cx={x} cy="24" r="9" fill="#FFFFFF" stroke="#1E293B" strokeWidth={strokeMain} />
            <line x1={x} y1="34" x2={x} y2="74" stroke="#1E293B" strokeWidth={strokeMain + 1.2} strokeLinecap="round" />
            <line x1={x} y1="46" x2="206" y2="82" stroke="#64748B" strokeWidth={strokeThin + 0.3} strokeLinecap="round" />
            {/* 健侧微抬离开地面 */}
            <path d={`M ${x} 74 L ${x - 16} 106 L ${x - 24} 132`} fill="none" stroke="#94A3B8" strokeWidth={strokeMain} strokeLinecap="round" />
            {/* 患侧单腿支撑（极微屈稳态） */}
            <line x1={x} y1="74" x2={x + 5} y2="112" stroke="#1E293B" strokeWidth={strokeMain + 1.2} strokeLinecap="round" />
            <line x1={x + 5} y1="112" x2={x} y2="149" stroke="#1E293B" strokeWidth={strokeMain + 1} strokeLinecap="round" />
            {renderMuscleHighlight(x, 74, x + 5, 112, -8, 10)}
            {renderFoot(x, 149, 0, true)}
            {renderJoint(x, 74)}
            {renderJoint(x + 5, 112, true)}
            {renderJoint(x, 149)}
          </g>
        );
      }

      case 'glute-bridge': {
        const lift = lerp(0, 26, t);
        const shoulderX = 82;
        const shoulderY = 132;
        const bHipX = 148;
        const bHipY = 130 - lift;
        const kneeX = 204;
        const kneeY = 92 - lift * 0.25;
        const ankleX = 224;
        const ankleY = 138;
        return (
          <g>
            <line x1="20" y1="142" x2="300" y2="142" stroke="#CBD5E1" strokeWidth={1.2} />
            <circle cx="58" cy="128" r="9.5" fill="#FFFFFF" stroke="#1E293B" strokeWidth={strokeMain} />
            {/* 肩-髋-膝成一条直线 */}
            <line x1={shoulderX} y1={shoulderY} x2={bHipX} y2={bHipY} stroke="#1E293B" strokeWidth={strokeMain + 1.4} strokeLinecap="round" />
            <line x1={bHipX} y1={bHipY} x2={kneeX} y2={kneeY} stroke="#1E293B" strokeWidth={strokeMain + 1.2} strokeLinecap="round" />
            <line x1={kneeX} y1={kneeY} x2={ankleX} y2={ankleY} stroke="#1E293B" strokeWidth={strokeMain + 0.9} strokeLinecap="round" />
            {renderMuscleHighlight(bHipX, bHipY, kneeX, kneeY, 9, 12)}
            {renderFoot(ankleX, ankleY, 0, true)}
            {renderJoint(bHipX, bHipY, true)}
            {renderJoint(kneeX, kneeY)}
            {renderJoint(ankleX, ankleY)}
          </g>
        );
      }

      case 'step-down': {
        const bend = lerp(0, 1, t);
        const drop = bend * 22;
        const footX = 146;
        const footY = 122;
        const kneeX = footX + 8 + bend * 14;
        const kneeY = 88 + drop * 0.5;
        const sHipX = footX - 6 - bend * 6;
        const sHipY = 54 + drop;
        const freeFootX = 192;
        const freeFootY = lerp(124, 151, bend);
        return (
          <g>
            <line x1="30" y1="154" x2="290" y2="154" stroke="#CBD5E1" strokeWidth={1.2} />
            {/* 台阶 */}
            <rect x="92" y="124" width="74" height="30" rx="3" fill="#EAF4F5" stroke="#94C5CB" strokeWidth={1.3} />
            <circle cx={sHipX + 4} cy={sHipY - 34} r="8.5" fill="#FFFFFF" stroke="#1E293B" strokeWidth={strokeMain} />
            <line x1={sHipX + 2} y1={sHipY - 25} x2={sHipX} y2={sHipY} stroke="#1E293B" strokeWidth={strokeMain + 1.2} strokeLinecap="round" />
            {/* 健侧缓下轻点地面 */}
            <path d={`M ${sHipX} ${sHipY} L ${freeFootX - 6} ${freeFootY - 30} L ${freeFootX} ${freeFootY}`} fill="none" stroke="#94A3B8" strokeWidth={strokeMain} strokeLinecap="round" />
            {/* 患侧台阶离心控制 */}
            <line x1={sHipX} y1={sHipY} x2={kneeX} y2={kneeY} stroke="#1E293B" strokeWidth={strokeMain + 1.2} strokeLinecap="round" />
            <line x1={kneeX} y1={kneeY} x2={footX} y2={footY} stroke="#1E293B" strokeWidth={strokeMain + 1} strokeLinecap="round" />
            {renderMuscleHighlight(sHipX, sHipY, kneeX, kneeY, -8, 11)}
            {renderFoot(footX, footY, 0, true)}
            {renderJoint(sHipX, sHipY)}
            {renderJoint(kneeX, kneeY, true)}
            {renderJoint(footX, footY)}
          </g>
        );
      }

      case 'clamshell': {
        const openDeg = lerp(0, 38, t);
        const cHipX = 148;
        const cHipY = 114;
        const baseKneeX = 204;
        const baseKneeY = 130;
        const [topKneeX, topKneeY] = polar(cHipX, cHipY, 58, 16 - openDeg);
        const ankleX = 186;
        const ankleY = 140;
        return (
          <g>
            <line x1="24" y1="146" x2="296" y2="146" stroke="#CBD5E1" strokeWidth={1.2} />
            <circle cx="64" cy="112" r="9.5" fill="#FFFFFF" stroke="#1E293B" strokeWidth={strokeMain} />
            <line x1="74" y1="114" x2={cHipX} y2={cHipY} stroke="#1E293B" strokeWidth={strokeMain + 1.4} strokeLinecap="round" />
            {/* 下方贴垫腿 */}
            <path d={`M ${cHipX} ${cHipY} L ${baseKneeX} ${baseKneeY} L ${ankleX} ${ankleY}`} fill="none" stroke="#94A3B8" strokeWidth={strokeMain} strokeLinecap="round" />
            {/* 弹力带环 */}
            <line x1={baseKneeX - 6} y1={baseKneeY - 2} x2={topKneeX - 6} y2={topKneeY + 2} stroke="#C2592A" strokeWidth={2} strokeDasharray="3 2" />
            {/* 上方开合腿 */}
            <line x1={cHipX} y1={cHipY} x2={topKneeX} y2={topKneeY} stroke="#1E293B" strokeWidth={strokeMain + 1.2} strokeLinecap="round" />
            <line x1={topKneeX} y1={topKneeY} x2={ankleX} y2={ankleY} stroke="#1E293B" strokeWidth={strokeMain + 0.9} strokeLinecap="round" />
            {renderMuscleHighlight(cHipX - 4, cHipY - 2, topKneeX, topKneeY, -8, 11)}
            {renderJoint(cHipX, cHipY, true)}
            {renderJoint(topKneeX, topKneeY, true)}
            {renderJoint(ankleX, ankleY)}
          </g>
        );
      }

      case 'split-squat': {
        const drop = lerp(0, 28, t);
        const sHipX = 150;
        const sHipY = 66 + drop;
        const frontFootX = 194;
        const frontFootY = 149;
        const frontKneeX = lerp(180, 198, t);
        const frontKneeY = lerp(108, 102, t);
        const backFootX = 104;
        const backFootY = 149;
        const backKneeX = 122;
        const backKneeY = 110 + drop * 0.85;
        return (
          <g>
            <line x1="30" y1="154" x2="290" y2="154" stroke="#CBD5E1" strokeWidth={1.2} />
            <circle cx={sHipX + 4} cy={sHipY - 38} r="8.5" fill="#FFFFFF" stroke="#1E293B" strokeWidth={strokeMain} />
            <line x1={sHipX + 3} y1={sHipY - 29} x2={sHipX} y2={sHipY} stroke="#1E293B" strokeWidth={strokeMain + 1.2} strokeLinecap="round" />
            {/* 后腿 */}
            <path d={`M ${sHipX} ${sHipY} L ${backKneeX} ${backKneeY} L ${backFootX} ${backFootY}`} fill="none" stroke="#94A3B8" strokeWidth={strokeMain} strokeLinecap="round" />
            {/* 前腿（患侧主导） */}
            <line x1={sHipX} y1={sHipY} x2={frontKneeX} y2={frontKneeY} stroke="#1E293B" strokeWidth={strokeMain + 1.2} strokeLinecap="round" />
            <line x1={frontKneeX} y1={frontKneeY} x2={frontFootX} y2={frontFootY} stroke="#1E293B" strokeWidth={strokeMain + 1} strokeLinecap="round" />
            {renderMuscleHighlight(sHipX, sHipY, frontKneeX, frontKneeY, -8, 11)}
            {renderFoot(frontFootX, frontFootY, 0, true)}
            {renderJoint(sHipX, sHipY)}
            {renderJoint(frontKneeX, frontKneeY, true)}
            {renderJoint(frontFootX, frontFootY)}
          </g>
        );
      }

      case 'soft-landing':
      default: {
        const drop = lerp(0, 26, t);
        const sHipX = 144 - drop * 0.3;
        const sHipY = 66 + drop;
        const kneeX = 162 + drop * 0.55;
        const kneeY = 108 + drop * 0.2;
        const ankleX = 156;
        const ankleY = 149;
        return (
          <g>
            <line x1="30" y1="154" x2="290" y2="154" stroke="#CBD5E1" strokeWidth={1.2} />
            <circle cx={sHipX + 12} cy={sHipY - 36} r="8.5" fill="#FFFFFF" stroke="#1E293B" strokeWidth={strokeMain} />
            <line x1={sHipX + 9} y1={sHipY - 27} x2={sHipX} y2={sHipY} stroke="#1E293B" strokeWidth={strokeMain + 1.2} strokeLinecap="round" />
            <line x1={sHipX} y1={sHipY} x2={kneeX} y2={kneeY} stroke="#1E293B" strokeWidth={strokeMain + 1.2} strokeLinecap="round" />
            <line x1={kneeX} y1={kneeY} x2={ankleX} y2={ankleY} stroke="#1E293B" strokeWidth={strokeMain + 1} strokeLinecap="round" />
            {renderMuscleHighlight(sHipX, sHipY, kneeX, kneeY, -8, 11)}
            {renderFoot(ankleX, ankleY, 0, true)}
            {renderJoint(sHipX, sHipY)}
            {renderJoint(kneeX, kneeY, true)}
            {renderJoint(ankleX, ankleY)}
          </g>
        );
      }
    }
  };

  if (isThumb) {
    return (
      <div className="diagram-thumb" aria-hidden="true">
        <svg viewBox="20 12 280 154" className="diagram-svg">
          {renderScene()}
        </svg>
      </div>
    );
  }

  return (
    <div className="diagram-stage" role="img" aria-label={`${spec.postureLabel}动态解剖示意图`}>
      <div className="diagram-stage-meta">
        <span className="diagram-tag">{spec.targetMuscleLabel}</span>
        <span className="diagram-angle tabular">
          {spec.angleUnitLabel} {Math.abs(currentAngle)}°
          {spec.isMeniscusCapped ? ' · 半月板限≤90°' : ''}
        </span>
      </div>
      <svg viewBox="0 0 320 166" className="diagram-svg">
        {/* 细骨科背景参考格线 */}
        <line x1="16" y1="42" x2="304" y2="42" stroke="#F1F5F9" strokeWidth={1} />
        <line x1="16" y1="84" x2="304" y2="84" stroke="#F1F5F9" strokeWidth={1} />
        <line x1="16" y1="126" x2="304" y2="126" stroke="#F1F5F9" strokeWidth={1} />
        {renderScene()}
      </svg>
      {spec.safetyAnnotation && (
        <div className="diagram-safety-note">要点：{spec.safetyAnnotation}</div>
      )}
    </div>
  );
}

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

const DEG = Math.PI / 180;

function polar(ox: number, oy: number, len: number, angleDeg: number): [number, number] {
  const rad = angleDeg * DEG;
  return [ox + Math.cos(rad) * len, oy + Math.sin(rad) * len];
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function easeOutQuart(x: number): number {
  const c = Math.max(0, Math.min(1, x));
  return 1 - Math.pow(1 - c, 4);
}

function easeInOutSine(x: number): number {
  const c = Math.max(0, Math.min(1, x));
  return -(Math.cos(Math.PI * c) - 1) / 2;
}

/**
 * 构造真实渐变粗细的解剖肢体轮廓（带自然肌肉弧度与圆润关节端帽），
 * 彻底告别均匀细棍火柴人。
 */
function buildTaperedLimbPath(
  x1: number,
  y1: number,
  r1: number,
  x2: number,
  y2: number,
  r2: number,
  bulgeTop = 0,
  bulgeBottom = 0,
): string {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;

  const ax1 = x1 + nx * r1;
  const ay1 = y1 + ny * r1;
  const ax2 = x2 + nx * r2;
  const ay2 = y2 + ny * r2;

  const bx1 = x1 - nx * r1;
  const by1 = y1 - ny * r1;
  const bx2 = x2 - nx * r2;
  const by2 = y2 - ny * r2;

  const mx = (x1 + x2) / 2;
  const my = (y1 + y2) / 2;
  const mr = (r1 + r2) / 2;

  const cTopX = mx + nx * (mr + bulgeTop);
  const cTopY = my + ny * (mr + bulgeTop);
  const cBotX = mx - nx * (mr + bulgeBottom);
  const cBotY = my - ny * (mr + bulgeBottom);

  return [
    `M ${ax1.toFixed(1)} ${ay1.toFixed(1)}`,
    `Q ${cTopX.toFixed(1)} ${cTopY.toFixed(1)} ${ax2.toFixed(1)} ${ay2.toFixed(1)}`,
    `A ${r2.toFixed(1)} ${r2.toFixed(1)} 0 0 0 ${bx2.toFixed(1)} ${by2.toFixed(1)}`,
    `Q ${cBotX.toFixed(1)} ${cBotY.toFixed(1)} ${bx1.toFixed(1)} ${by1.toFixed(1)}`,
    `A ${r1.toFixed(1)} ${r1.toFixed(1)} 0 0 0 ${ax1.toFixed(1)} ${ay1.toFixed(1)}`,
    'Z',
  ].join(' ');
}

/**
 * 构造肢体内部的解剖肌群高亮区（例如股四头肌、小腿三头肌）
 */
function buildMuscleBellyPath(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  sideSign: 1 | -1,
  thickness: number,
  insetStart = 0.14,
  insetEnd = 0.84,
): string {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 1;
  const nx = (-dy / len) * sideSign;
  const ny = (dx / len) * sideSign;

  const sx = x1 + dx * insetStart;
  const sy = y1 + dy * insetStart;
  const ex = x1 + dx * insetEnd;
  const ey = y1 + dy * insetEnd;
  const mx = (sx + ex) / 2;
  const my = (sy + ey) / 2;

  const outerX = mx + nx * thickness;
  const outerY = my + ny * thickness;
  const innerX = mx - nx * (thickness * 0.28);
  const innerY = my - ny * (thickness * 0.28);

  return `M ${sx.toFixed(1)} ${sy.toFixed(1)} Q ${outerX.toFixed(1)} ${outerY.toFixed(1)} ${ex.toFixed(1)} ${ey.toFixed(1)} Q ${innerX.toFixed(1)} ${innerY.toFixed(1)} ${sx.toFixed(1)} ${sy.toFixed(1)} Z`;
}

/**
 * 构造真实的侧视脚掌轮廓（围绕脚踝轴点旋转）
 */
function SculptedFoot({
  ankleX,
  ankleY,
  angleDeg,
  fill,
  stroke,
  sock = true,
}: {
  ankleX: number;
  ankleY: number;
  angleDeg: number;
  fill: string;
  stroke: string;
  sock?: boolean;
}) {
  return (
    <g transform={`translate(${ankleX.toFixed(1)}, ${ankleY.toFixed(1)}) rotate(${angleDeg.toFixed(1)})`}>
      {/* 脚踝到脚跟与脚趾的自然侧影 */}
      <path
        d="M -5 -4 C -8 1 -7 6 -2 7 L 16 7.5 C 21 7.5 23.5 5 22.5 2.5 C 21.5 0.5 16 -0.5 10 -2 L 4 -5 Z"
        fill={sock ? '#F8FAFC' : fill}
        stroke={stroke}
        strokeWidth="1.45"
        strokeLinejoin="round"
      />
      {sock && (
        <path
          d="M 14 0.3 C 19 0.8 22.2 2.4 22.5 4.2 C 22.5 6.4 19.5 7.4 15.5 7.4 L 13 7.3 Z"
          fill="#DDE7EA"
          opacity="0.7"
        />
      )}
    </g>
  );
}

/**
 * 透视医疗康复垫（参考专业康复 App 的空间立体感）
 */
function PerspectiveMat({ y = 144 }: { y?: number }) {
  return (
    <g>
      <polygon
        points={`28,${y - 10} 292,${y - 10} 308,${y + 8} 12,${y + 8}`}
        fill="#E3ECEF"
        stroke="#C5D5DA"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      <polygon
        points={`12,${y + 8} 308,${y + 8} 308,${y + 13} 12,${y + 13}`}
        fill="#CBD9DF"
      />
      {/* 极淡的身体投影，增强贴地感 */}
      <ellipse cx="152" cy={y - 1} rx="108" ry="5" fill="#94A3B8" opacity="0.16" />
    </g>
  );
}

/**
 * 饱满的仰卧上半身（真实头部侧影、发型、肩颈、青灰上衣胸廓、灰短裤与自然手臂）
 */
function SupineBody({ hipX, hipY, pillow = true }: { hipX: number; hipY: number; pillow?: boolean }) {
  const ink = '#2C3E4A';
  const shirt = '#2F7D85';
  const shirtLight = '#409199';
  const skin = '#F2C9A8';
  const hair = '#4A3B32';

  return (
    <g>
      {pillow && (
        <path
          d="M 36 135 Q 40 124 58 125 Q 72 126 75 136 Q 74 140 68 140 L 40 140 Q 35 140 36 135 Z"
          fill="#F8FAFC"
          stroke="#B8C9D0"
          strokeWidth="1.2"
        />
      )}
      {/* 颈部 */}
      <path d="M 66 121 L 78 122 L 78 132 L 66 131 Z" fill={skin} />
      {/* 头部侧影 + 发型 */}
      <g>
        <ellipse cx="55" cy="121" rx="12.5" ry="11.5" fill={skin} stroke={ink} strokeWidth="1.5" />
        {/* 鼻梁微轮廓 */}
        <path d="M 55 109.5 Q 58 106.5 60 110.5" fill={skin} stroke={ink} strokeWidth="1.3" strokeLinecap="round" />
        {/* 柔和头发剪影 */}
        <path
          d="M 43 123 C 41 114 48 108 56 109.5 C 51 111.5 48 115 48 121 C 48 126 52 130 58 131.5 C 50 133.5 44 129.5 43 123 Z"
          fill={hair}
        />
      </g>
      {/* 饱满青灰运动上衣（胸廓至腰部） */}
      <path
        d={`M 74 117 C 90 111 112 112 132 ${hipY - 12} L ${hipX + 4} ${hipY - 10} L ${hipX + 2} ${hipY + 11} L 76 137 C 72 135 71 122 74 117 Z`}
        fill={shirt}
        stroke={ink}
        strokeWidth="1.55"
        strokeLinejoin="round"
      />
      {/* 上衣微立体高光面 */}
      <path
        d="M 80 119 C 96 114 114 115 130 119 C 114 121 96 122 80 124 Z"
        fill={shirtLight}
        opacity="0.55"
      />
      {/* 贴床自然手臂（袖口 + 无缝前臂与手掌） */}
      <path
        d="M 80 123 C 85 119 93 120 98 125 L 95 135 L 78 133 Z"
        fill="#276C73"
        stroke={ink}
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      <path
        d="M 94 125.5 L 126 130 L 146 132 C 150.5 132.5 151 136.8 146.5 137.4 L 125 137.5 L 93 134.8 Z"
        fill={skin}
        stroke={ink}
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
    </g>
  );
}

/**
 * 饱满的坐姿/站姿上半身组件
 */
function UprightTorso({
  hipX,
  hipY,
  leanDeg = 0,
  armTarget,
}: {
  hipX: number;
  hipY: number;
  leanDeg?: number;
  armTarget?: [number, number];
}) {
  const ink = '#2C3E4A';
  const shirt = '#2F7D85';
  const skin = '#F2C9A8';
  const hair = '#4A3B32';

  const [shoulderX, shoulderY] = polar(hipX, hipY, 40, -90 + leanDeg);
  const [headX, headY] = polar(shoulderX, shoulderY, 16, -90 + leanDeg * 0.5);

  return (
    <g>
      {/* 躯干上衣 */}
      <path
        d={buildTaperedLimbPath(hipX, hipY, 11.5, shoulderX, shoulderY, 12.2, 1.5, 1)}
        fill={shirt}
        stroke={ink}
        strokeWidth="1.55"
      />
      {/* 颈与头 */}
      <circle cx={headX} cy={headY} r="10.8" fill={skin} stroke={ink} strokeWidth="1.5" />
      <path
        d={`M ${headX - 10.5} ${headY - 1} A 10.8 10.8 0 0 1 ${headX + 7} ${headY - 8.5} Q ${headX - 2} ${headY - 4} ${headX - 10.5} ${headY - 1} Z`}
        fill={hair}
      />
      {/* 手臂 */}
      {armTarget ? (
        <path
          d={buildTaperedLimbPath(shoulderX + 2, shoulderY + 4, 4.8, armTarget[0], armTarget[1], 3.5)}
          fill={skin}
          stroke={ink}
          strokeWidth="1.4"
        />
      ) : (
        <path
          d={buildTaperedLimbPath(shoulderX + 1, shoulderY + 5, 4.8, hipX + 6, hipY + 4, 3.6)}
          fill={skin}
          stroke={ink}
          strokeWidth="1.4"
        />
      )}
    </g>
  );
}

/**
 * 饱满人体 60fps 连续骨骼动画场景渲染器
 */
function AnatomicalScene({
  archetype,
  startAngleDeg,
  peakAngleDeg,
  isMeniscusCapped,
  t,
  pulse,
  isThumb,
}: {
  archetype: KinematicArchetype;
  startAngleDeg: number;
  peakAngleDeg: number;
  isMeniscusCapped: boolean;
  t: number;
  pulse: number;
  isThumb: boolean;
}) {
  const ink = '#2C3E4A';
  const skin = '#F2C9A8';
  const skinFar = '#D9B192';
  const shorts = '#D0DCE2';
  const shortsFar = '#B8C7CF';
  const muscle = '#D96432';
  const towelFill = '#F8FAFC';
  const towelStroke = '#94A3B8';

  const muscleOpacity = isThumb ? 0.85 : 0.25 + 0.65 * Math.min(1, t * 0.75 + pulse * 0.35);
  const hipX = 144;
  const hipY = 128;

  // 辅助绘制饱满单条腿（大腿 + 短裤裤管 + 肌群高亮 + 小腿 + 脚掌）
  const renderFullLeg = (opts: {
    hx: number;
    hy: number;
    kx: number;
    ky: number;
    ax: number;
    ay: number;
    footAngleDeg: number;
    isFar?: boolean;
    highlightZone?: 'quad' | 'hamstring' | 'calf' | 'knee' | 'none';
    showShorts?: boolean;
  }) => {
    const {
      hx,
      hy,
      kx,
      ky,
      ax,
      ay,
      footAngleDeg,
      isFar = false,
      highlightZone = 'none',
      showShorts = true,
    } = opts;
    const legSkin = isFar ? skinFar : skin;
    const legStroke = isFar ? '#64748B' : ink;

    const shortEndX = lerp(hx, kx, 0.4);
    const shortEndY = lerp(hy, ky, 0.4);
    const calfPath = buildTaperedLimbPath(kx, ky, 6.8, ax, ay, 4.2, 2.2, 0.5);
    const thighPath = buildTaperedLimbPath(hx, hy, 10.6, kx, ky, 7.2, 1.0, 2.0);
    const strokeW = isFar ? 2.5 : 3.0;

    return (
      <g>
        {/* 真实侧影脚掌 */}
        <SculptedFoot
          ankleX={ax}
          ankleY={ay}
          angleDeg={footAngleDeg}
          fill={legSkin}
          stroke={legStroke}
          sock={!isFar}
        />
        {/* Pass 1: 整条腿统一外描边，彻底消除膝关节内部交叉圆环缝隙 */}
        <path d={calfPath} fill="none" stroke={legStroke} strokeWidth={strokeW} strokeLinejoin="round" />
        <path d={thighPath} fill="none" stroke={legStroke} strokeWidth={strokeW} strokeLinejoin="round" />
        {/* Pass 2: 无缝皮肤填充 */}
        <path d={calfPath} fill={legSkin} />
        <path d={thighPath} fill={legSkin} />
        {/* 小腿肌群高亮（后侧腓肠肌） */}
        {!isFar && highlightZone === 'calf' && (
          <path
            d={buildMuscleBellyPath(kx, ky, ax, ay, 1, 6.8, 0.12, 0.78)}
            fill={muscle}
            opacity={muscleOpacity}
          />
        )}
        {/* 大腿前侧股四头肌高亮（解剖正上方） */}
        {!isFar && highlightZone === 'quad' && (
          <g opacity={muscleOpacity}>
            <path d={buildMuscleBellyPath(hx, hy, kx, ky, -1, 9.2, 0.16, 0.86)} fill={muscle} />
            <line
              x1={lerp(hx, kx, 0.25)}
              y1={lerp(hy, ky, 0.25) - 3}
              x2={lerp(hx, kx, 0.78)}
              y2={lerp(hy, ky, 0.78) - 2}
              stroke="#FFF7ED"
              strokeWidth="0.95"
              strokeDasharray="3 2.5"
              opacity="0.72"
            />
          </g>
        )}
        {!isFar && highlightZone === 'hamstring' && (
          <path
            d={buildMuscleBellyPath(hx, hy, kx, ky, 1, 8.2, 0.15, 0.85)}
            fill={muscle}
            opacity={muscleOpacity}
          />
        )}
        {!isFar && highlightZone === 'knee' && (
          <circle cx={kx} cy={ky} r="8.5" fill={muscle} opacity={muscleOpacity * 0.6} />
        )}
        {/* 灰色运动短裤裤管 */}
        {showShorts && (
          <path
            d={buildTaperedLimbPath(hx - 2, hy, 12.2, shortEndX, shortEndY, 10.6, 0.6, 0.6)}
            fill={isFar ? shortsFar : shorts}
            stroke={legStroke}
            strokeWidth={isFar ? '1.2' : '1.45'}
          />
        )}
      </g>
    );
  };

  switch (archetype) {
    case 'slr': {
      // 连续 0° -> 30° 真实直腿抬高！
      const liftDeg = lerp(0, peakAngleDeg, t);
      const [kneeX, kneeY] = polar(hipX, hipY, 64, -liftDeg);
      const [ankleX, ankleY] = polar(kneeX, kneeY, 60, -liftDeg);

      // 健侧护腰屈膝踩床
      const gKneeX = 194;
      const gKneeY = 82;
      const gAnkleX = 224;
      const gAnkleY = 135;

      const [arcEndX, arcEndY] = polar(hipX, hipY, 54, -liftDeg);

      return (
        <g>
          <PerspectiveMat y={144} />
          {/* 后景健侧腿 */}
          {renderFullLeg({
            hx: hipX,
            hy: hipY - 2,
            kx: gKneeX,
            ky: gKneeY,
            ax: gAnkleX,
            ay: gAnkleY,
            footAngleDeg: 0,
            isFar: true,
          })}
          {/* 0° 水平参照线 */}
          <line x1={hipX} y1={hipY + 8} x2="278" y2={hipY + 8} stroke="#CBD5E1" strokeWidth="1" strokeDasharray="3 3" />
          {/* 饱满患腿：全程锁直连续抬起 */}
          {renderFullLeg({
            hx: hipX,
            hy: hipY,
            kx: kneeX,
            ky: kneeY,
            ax: ankleX,
            ay: ankleY,
            footAngleDeg: -90 - liftDeg,
            highlightZone: 'quad',
          })}
          <SupineBody hipX={hipX} hipY={hipY} />
          {/* 实时动态角度弧与跟随度数 */}
          {liftDeg > 2 && (
            <g>
              <path
                d={`M ${hipX + 54} ${hipY} A 54 54 0 0 0 ${arcEndX.toFixed(1)} ${arcEndY.toFixed(1)}`}
                fill="none"
                stroke="#C2592A"
                strokeWidth="1.6"
                strokeDasharray="3 2"
              />
              {!isThumb && (
                <text x={hipX + 61} y={hipY - 6} fontSize="11" fontWeight="700" fill="#C2592A">
                  {Math.round(liftDeg)}°
                </text>
              )}
            </g>
          )}
        </g>
      );
    }

    case 'ankle-pump': {
      // 小腿搭在毛巾卷上，脚掌连续 -30°(绷脚) <-> +20°(勾脚)
      const footAngle = lerp(-46, -108, t);
      const kneeX = 208;
      const kneeY = 124;
      const ankleX = 266;
      const ankleY = 119;
      return (
        <g>
          <PerspectiveMat y={144} />
          {/* 后景腿（同幅度微动） */}
          {renderFullLeg({
            hx: hipX,
            hy: hipY - 4,
            kx: kneeX - 4,
            ky: kneeY - 5,
            ax: ankleX - 4,
            ay: ankleY - 5,
            footAngleDeg: footAngle,
            isFar: true,
          })}
          {/* 小腿垫枕 */}
          <rect x="216" y="125" width="38" height="15" rx="7" fill={towelFill} stroke={towelStroke} strokeWidth="1.3" />
          <path d="M 222 132 L 248 132" stroke="#CBD5E1" strokeWidth="1" />
          {/* 前景患腿 */}
          {renderFullLeg({
            hx: hipX,
            hy: hipY,
            kx: kneeX,
            ky: kneeY,
            ax: ankleX,
            ay: ankleY,
            footAngleDeg: footAngle,
            highlightZone: 'calf',
          })}
          <SupineBody hipX={hipX} hipY={hipY} />
          {/* 踝关节往复引导弧 */}
          <path d="M 284 96 A 26 26 0 0 1 294 122" fill="none" stroke="#0F6B75" strokeWidth="1.4" strokeDasharray="3 2.5" />
          {!isThumb && (
            <text x="278" y="88" textAnchor="middle" fontSize="10" fontWeight="600" fill="#0F6B75">
              {t > 0.55 ? '勾脚' : '绷脚'}
            </text>
          )}
        </g>
      );
    }

    case 'quad-set': {
      // 膝盖下压薄毛巾，毛巾真实受压微形变 + 股四头肌高亮鼓起
      const press = t * 5.5;
      const kneeX = 208;
      const kneeY = 123 + press;
      const ankleX = 268;
      const ankleY = 128;
      const towelH = 12 - t * 3.5;
      return (
        <g>
          <PerspectiveMat y={144} />
          {renderFullLeg({
            hx: hipX,
            hy: hipY - 4,
            kx: kneeX - 4,
            ky: 124,
            ax: ankleX - 4,
            ay: 125,
            footAngleDeg: -82,
            isFar: true,
          })}
          {/* 膝窝下方受压薄毛巾 */}
          <rect
            x={kneeX - 16}
            y={140 - towelH}
            width="32"
            height={towelH}
            rx="4.5"
            fill={towelFill}
            stroke="#0F6B75"
            strokeWidth="1.2"
          />
          {renderFullLeg({
            hx: hipX,
            hy: hipY,
            kx: kneeX,
            ky: kneeY,
            ax: ankleX,
            ay: ankleY,
            footAngleDeg: -96,
            highlightZone: 'quad',
          })}
          <SupineBody hipX={hipX} hipY={hipY} />
          {/* 随下压出现的柔和向下施力箭头 */}
          <g opacity={0.3 + 0.7 * t} transform={`translate(0, ${(t * 5).toFixed(1)})`}>
            <line x1={kneeX} y1="90" x2={kneeX} y2="108" stroke="#C2592A" strokeWidth="2" strokeLinecap="round" />
            <path d={`M ${kneeX - 4.5} 104 L ${kneeX} 110 L ${kneeX + 4.5} 104`} fill="none" stroke="#C2592A" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
          </g>
        </g>
      );
    }

    case 'heel-prop': {
      // 毛巾稳垫脚跟，膝盖在重力下从微屈缓慢压平至 0°
      const ankleX = 264;
      const ankleY = 112;
      const kneeX = 206;
      const kneeY = lerp(114, 121, t);
      return (
        <g>
          <PerspectiveMat y={144} />
          {renderFullLeg({
            hx: hipX,
            hy: hipY - 4,
            kx: 204,
            ky: 125,
            ax: 262,
            ay: 126,
            footAngleDeg: -85,
            isFar: true,
          })}
          {/* 脚跟处厚毛巾卷（远离膝窝！） */}
          <rect x="246" y="117" width="32" height="23" rx="9" fill={towelFill} stroke="#0F6B75" strokeWidth="1.35" />
          <ellipse cx="262" cy="128" rx="9" ry="5" fill="none" stroke="#CBD5E1" strokeWidth="1.2" />
          {/* 膝窝悬空虚线标注 */}
          <line x1={kneeX} y1={kneeY + 7} x2={kneeX} y2="140" stroke="#0F6B75" strokeWidth="1.3" strokeDasharray="3 2.5" />
          {renderFullLeg({
            hx: hipX,
            hy: hipY,
            kx: kneeX,
            ky: kneeY,
            ax: ankleX,
            ay: ankleY,
            footAngleDeg: -95,
            highlightZone: 'hamstring',
          })}
          <SupineBody hipX={hipX} hipY={hipY} />
          <g transform={`translate(0, ${(t * 4).toFixed(1)})`}>
            <line x1={kneeX} y1="88" x2={kneeX} y2="104" stroke="#0F6B75" strokeWidth="1.8" strokeLinecap="round" />
            <path d={`M ${kneeX - 4} 100 L ${kneeX} 106 L ${kneeX + 4} 100`} fill="none" stroke="#0F6B75" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          </g>
        </g>
      );
    }

    case 'heel-slide': {
      // 真实二连杆 IK：脚跟紧贴床面 y=135 从伸直一路滑向臀部，半月板保护自动停在 90°！
      const flexDeg = lerp(8, peakAngleDeg, t);
      const L1 = 64;
      const L2 = 60;
      const footY = 135;
      // 几何求解：以大腿仰角 theta 控制精确屈膝角 flexDeg
      const kneeAngleRad = (180 - flexDeg) * DEG;
      const hipToAnkle = Math.sqrt(L1 * L1 + L2 * L2 - 2 * L1 * L2 * Math.cos(kneeAngleRad));
      const cosAlpha = Math.max(-1, Math.min(1, (L1 * L1 + hipToAnkle * hipToAnkle - L2 * L2) / (2 * L1 * hipToAnkle)));
      const alpha = Math.acos(cosAlpha);
      const baseSlope = Math.asin(Math.max(-1, Math.min(1, (footY - hipY) / Math.max(10, hipToAnkle))));
      const thighUpAngle = alpha - baseSlope;

      const kneeX = hipX + Math.cos(thighUpAngle) * L1;
      const kneeY = hipY - Math.sin(thighUpAngle) * L1;
      const ankleX = hipX + Math.cos(baseSlope) * hipToAnkle;
      const ankleY = footY;

      return (
        <g>
          <PerspectiveMat y={144} />
          {/* 后景平放好腿 */}
          {renderFullLeg({
            hx: hipX,
            hy: hipY - 3,
            kx: 206,
            ky: 127,
            ax: 266,
            ay: 130,
            footAngleDeg: -84,
            isFar: true,
          })}
          {/* 床面滑行引导线 */}
          <line x1="186" y1="142" x2="268" y2="142" stroke="#0F6B75" strokeWidth="1.4" strokeDasharray="4 3" />
          {/* 前景患腿：平滑屈伸 */}
          {renderFullLeg({
            hx: hipX,
            hy: hipY,
            kx: kneeX,
            ky: kneeY,
            ax: ankleX,
            ay: ankleY,
            footAngleDeg: lerp(-78, -6, t),
            highlightZone: 'quad',
          })}
          <SupineBody hipX={hipX} hipY={hipY} />
          {!isThumb && (
            <text
              x={kneeX}
              y={Math.max(22, kneeY - 14)}
              textAnchor="middle"
              fontSize="11"
              fontWeight="700"
              fill={isMeniscusCapped ? '#C2592A' : '#0F6B75'}
            >
              {Math.round(flexDeg)}°{isMeniscusCapped ? '（限≤90°）' : ''}
            </text>
          )}
        </g>
      );
    }

    case 'ice-elevate': {
      const kneeX = 206;
      const kneeY = 109;
      const ankleX = 266;
      const ankleY = 93;
      return (
        <g>
          <PerspectiveMat y={144} />
          {renderFullLeg({
            hx: hipX,
            hy: hipY - 3,
            kx: 206,
            ky: 128,
            ax: 266,
            ay: 130,
            footAngleDeg: -84,
            isFar: true,
          })}
          {/* 斜坡抬高枕 */}
          <path
            d="M 184 140 L 278 140 L 278 104 Q 278 98 271 100 L 188 131 Q 182 134 184 140 Z"
            fill="#DCE7EC"
            stroke="#9EB4BE"
            strokeWidth="1.3"
          />
          {renderFullLeg({
            hx: hipX,
            hy: hipY,
            kx: kneeX,
            ky: kneeY,
            ax: ankleX,
            ay: ankleY,
            footAngleDeg: -98,
          })}
          {/* 干毛巾 + 冷敷冰袋 */}
          <g transform={`translate(${kneeX}, ${kneeY - 10}) rotate(-14)`}>
            <rect x="-18" y="-3" width="36" height="8" rx="3.5" fill="#FFFFFF" stroke="#94A3B8" strokeWidth="1.2" />
            <rect x="-15" y="-11" width="30" height="9" rx="4.5" fill="#7DD3FC" stroke="#0F6B75" strokeWidth="1.3" />
            {/* 柔和冷敷波纹 */}
            <ellipse
              cx="0"
              cy="-6"
              rx={19 + pulse * 4}
              ry={9 + pulse * 2.5}
              fill="none"
              stroke="#0F6B75"
              strokeWidth="1.1"
              opacity={0.45 * (1 - pulse * 0.5)}
            />
          </g>
          <SupineBody hipX={hipX} hipY={hipY} />
        </g>
      );
    }

    case 'seated-flex': {
      const sHipX = 122;
      const sHipY = 92;
      const kneeX = 186;
      const kneeY = 92;
      const flexDeg = lerp(startAngleDeg, peakAngleDeg, t);
      const [ankleX, ankleY] = polar(kneeX, kneeY, 54, flexDeg);
      return (
        <g>
          <PerspectiveMat y={154} />
          {/* 诊疗床面 */}
          <rect x="52" y="99" width="134" height="55" rx="6" fill="#DCE7EC" stroke="#9EB4BE" strokeWidth="1.3" />
          <rect x="52" y="99" width="134" height="10" rx="3" fill="#EAF2F5" />
          {/* 90° 参考垂线 */}
          <line x1={kneeX} y1={kneeY} x2={kneeX} y2="154" stroke={isMeniscusCapped ? '#C2592A' : '#CBD5E1'} strokeWidth="1.3" strokeDasharray="4 3" />
          {renderFullLeg({
            hx: sHipX,
            hy: sHipY,
            kx: kneeX,
            ky: kneeY,
            ax: ankleX,
            ay: ankleY,
            footAngleDeg: flexDeg - 75,
            highlightZone: 'quad',
          })}
          <UprightTorso hipX={sHipX} hipY={sHipY - 2} leanDeg={-4} armTarget={[150, 96]} />
          {!isThumb && (
            <text x="220" y="90" fontSize="11" fontWeight="700" fill={isMeniscusCapped ? '#C2592A' : '#0F6B75'}>
              {Math.round(flexDeg)}°{isMeniscusCapped ? '（限90°）' : ''}
            </text>
          )}
        </g>
      );
    }

    case 'standing-tke': {
      const bend = lerp(24, 0, t);
      const ankleX = 166;
      const ankleY = 143;
      const kneeX = ankleX + Math.sin(bend * DEG) * 44;
      const kneeY = ankleY - Math.cos(bend * DEG) * 44;
      const sHipX = 160;
      const sHipY = kneeY - 42;
      return (
        <g>
          <PerspectiveMat y={150} />
          <rect x="248" y="82" width="10" height="36" rx="3" fill="#CBD5E1" stroke="#94A3B8" strokeWidth="1.2" />
          <line x1={kneeX + 5} y1={kneeY} x2="248" y2="100" stroke="#C2592A" strokeWidth="2.8" strokeDasharray="5 3" />
          {renderFullLeg({
            hx: sHipX,
            hy: sHipY,
            kx: sHipX - 4,
            ky: 102,
            ax: sHipX - 10,
            ay: 143,
            footAngleDeg: 0,
            isFar: true,
          })}
          {renderFullLeg({
            hx: sHipX,
            hy: sHipY,
            kx: kneeX,
            ky: kneeY,
            ax: ankleX,
            ay: ankleY,
            footAngleDeg: 0,
            highlightZone: 'quad',
          })}
          <UprightTorso hipX={sHipX} hipY={sHipY - 2} />
        </g>
      );
    }

    case 'wall-squat': {
      const squatDeg = lerp(8, peakAngleDeg, t);
      const drop = (squatDeg / 60) * 28;
      const wallX = 112;
      const sHipX = wallX + 15;
      const sHipY = 78 + drop;
      const kneeX = lerp(146, 174, squatDeg / 60);
      const kneeY = lerp(112, 102, squatDeg / 60);
      const ankleX = 176;
      const ankleY = 143;
      return (
        <g>
          <PerspectiveMat y={150} />
          <rect x="92" y="10" width="20" height="140" rx="2" fill="#DCE7EC" stroke="#9EB4BE" strokeWidth="1.2" />
          {renderFullLeg({
            hx: sHipX,
            hy: sHipY,
            kx: kneeX,
            ky: kneeY,
            ax: ankleX,
            ay: ankleY,
            footAngleDeg: 0,
            highlightZone: 'quad',
          })}
          <UprightTorso hipX={sHipX} hipY={sHipY - 2} />
          {!isThumb && (
            <text x={kneeX + 16} y={kneeY} fontSize="11" fontWeight="700" fill="#0F6B75">
              {Math.round(squatDeg)}°
            </text>
          )}
        </g>
      );
    }

    case 'heel-raise': {
      const lift = lerp(0, 14, t);
      const x = 148;
      const ankleY = 142 - lift;
      const kneeY = 100 - lift;
      const sHipY = 64 - lift;
      return (
        <g>
          <PerspectiveMat y={150} />
          <path d="M 206 72 L 206 148 M 206 112 L 238 112 L 238 148" fill="none" stroke="#94A3B8" strokeWidth="3.2" strokeLinecap="round" />
          {renderFullLeg({
            hx: x,
            hy: sHipY,
            kx: x + 2,
            ky: kneeY,
            ax: x,
            ay: ankleY,
            footAngleDeg: lerp(0, 26, t),
            highlightZone: 'calf',
          })}
          <UprightTorso hipX={x} hipY={sHipY - 2} armTarget={[204, 80]} />
        </g>
      );
    }

    case 'single-leg-balance': {
      const sway = Math.sin(t * Math.PI * 2) * 2.2;
      const x = 152 + sway;
      return (
        <g>
          <PerspectiveMat y={150} />
          <rect x="206" y="78" width="44" height="72" rx="4" fill="#DCE7EC" stroke="#9EB4BE" strokeWidth="1.2" />
          {renderFullLeg({
            hx: x,
            hy: 76,
            kx: x - 18,
            ky: 108,
            ax: x - 24,
            ay: 132,
            footAngleDeg: 14,
            isFar: true,
          })}
          {renderFullLeg({
            hx: x,
            hy: 76,
            kx: x + 5,
            ky: 112,
            ax: x,
            ay: 144,
            footAngleDeg: 0,
            highlightZone: 'quad',
          })}
          <UprightTorso hipX={x} hipY={74} armTarget={[208, 82]} />
        </g>
      );
    }

    case 'glute-bridge': {
      const lift = lerp(0, 26, t);
      const bHipX = 148;
      const bHipY = 128 - lift;
      const kneeX = 204;
      const kneeY = 92 - lift * 0.22;
      const ankleX = 224;
      const ankleY = 138;
      return (
        <g>
          <PerspectiveMat y={144} />
          {/* 仰卧顶髋躯干 */}
          <path
            d={buildTaperedLimbPath(82, 130, 11, bHipX, bHipY, 11.5, 1.2, 1.2)}
            fill="#2F7D85"
            stroke={ink}
            strokeWidth="1.55"
          />
          <circle cx="64" cy="126" r="10.5" fill={skin} stroke={ink} strokeWidth="1.5" />
          {renderFullLeg({
            hx: bHipX,
            hy: bHipY,
            kx: kneeX,
            ky: kneeY,
            ax: ankleX,
            ay: ankleY,
            footAngleDeg: 0,
            highlightZone: 'hamstring',
          })}
        </g>
      );
    }

    case 'step-down': {
      const drop = lerp(0, 22, t);
      const footX = 144;
      const footY = 117;
      const kneeX = footX + 8 + t * 14;
      const kneeY = 85 + drop * 0.45;
      const sHipX = footX - 6 - t * 6;
      const sHipY = 54 + drop;
      const freeY = lerp(118, 144, t);
      return (
        <g>
          <PerspectiveMat y={150} />
          <rect x="86" y="122" width="80" height="28" rx="4" fill="#DCE7EC" stroke="#9EB4BE" strokeWidth="1.3" />
          {renderFullLeg({
            hx: sHipX,
            hy: sHipY,
            kx: 184,
            ky: freeY - 26,
            ax: 194,
            ay: freeY,
            footAngleDeg: 0,
            isFar: true,
          })}
          {renderFullLeg({
            hx: sHipX,
            hy: sHipY,
            kx: kneeX,
            ky: kneeY,
            ax: footX,
            ay: footY,
            footAngleDeg: 0,
            highlightZone: 'quad',
          })}
          <UprightTorso hipX={sHipX} hipY={sHipY - 2} leanDeg={8} />
        </g>
      );
    }

    case 'clamshell': {
      const openDeg = lerp(0, 38, t);
      const cHipX = 148;
      const cHipY = 114;
      const [topKneeX, topKneeY] = polar(cHipX, cHipY, 54, 16 - openDeg);
      return (
        <g>
          <PerspectiveMat y={144} />
          <path
            d={buildTaperedLimbPath(82, 116, 11, cHipX, cHipY, 12, 1, 1)}
            fill="#2F7D85"
            stroke={ink}
            strokeWidth="1.55"
          />
          <circle cx="66" cy="113" r="10.5" fill={skin} stroke={ink} strokeWidth="1.5" />
          {renderFullLeg({
            hx: cHipX,
            hy: cHipY,
            kx: 200,
            ky: 129,
            ax: 184,
            ay: 138,
            footAngleDeg: 10,
            isFar: true,
          })}
          <line x1="190" y1="128" x2={topKneeX - 6} y2={topKneeY + 2} stroke="#C2592A" strokeWidth="3" strokeDasharray="4 2.5" />
          {renderFullLeg({
            hx: cHipX,
            hy: cHipY,
            kx: topKneeX,
            ky: topKneeY,
            ax: 184,
            ay: 138,
            footAngleDeg: 10,
            highlightZone: 'quad',
          })}
        </g>
      );
    }

    case 'split-squat': {
      const drop = lerp(0, 26, t);
      const sHipX = 150;
      const sHipY = 66 + drop;
      const fKneeX = lerp(178, 198, t);
      const fKneeY = lerp(108, 102, t);
      return (
        <g>
          <PerspectiveMat y={150} />
          {renderFullLeg({
            hx: sHipX,
            hy: sHipY,
            kx: 124,
            ky: 110 + drop * 0.72,
            ax: 104,
            ay: 144,
            footAngleDeg: 22,
            isFar: true,
          })}
          {renderFullLeg({
            hx: sHipX,
            hy: sHipY,
            kx: fKneeX,
            ky: fKneeY,
            ax: 194,
            ay: 144,
            footAngleDeg: 0,
            highlightZone: 'quad',
          })}
          <UprightTorso hipX={sHipX} hipY={sHipY - 2} leanDeg={6} />
        </g>
      );
    }

    case 'soft-landing':
    default: {
      const drop = lerp(0, 24, t);
      const sHipX = 144 - drop * 0.25;
      const sHipY = 66 + drop;
      const kneeX = 162 + drop * 0.5;
      const kneeY = 108 + drop * 0.2;
      return (
        <g>
          <PerspectiveMat y={150} />
          {renderFullLeg({
            hx: sHipX,
            hy: sHipY,
            kx: kneeX,
            ky: kneeY,
            ax: 156,
            ay: 144,
            footAngleDeg: 0,
            highlightZone: 'quad',
          })}
          <UprightTorso hipX={sHipX} hipY={sHipY - 2} leanDeg={14} armTarget={[174, 86 + drop * 0.5]} />
        </g>
      );
    }
  }
}

/**
 * 纯代码 60fps 饱满人体解剖连续动画引擎：
 * 零重影淡入淡出、零外部位图依赖、全站 22 项动作统一画风，严格同步计时相位与半月板 90° 限位。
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

  useEffect(() => {
    if (variant !== 'stage') return;
    if (
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }
    let rafId = 0;
    const start = performance.now();
    const tick = (now: number) => {
      setClockSec((now - start) / 1000);
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [variant]);

  let t = 0.88;
  let pulse = 0.7;

  if (variant === 'stage') {
    if (phase === 'preview') {
      // 3.4 秒一个完整流畅示范循环：起升 -> 顶点小停顿 -> 缓放
      const cycle = (clockSec % 3.4) / 3.4;
      if (cycle < 0.34) {
        t = easeInOutSine(cycle / 0.34);
      } else if (cycle < 0.62) {
        t = 1;
      } else if (cycle < 0.9) {
        t = 1 - easeInOutSine((cycle - 0.62) / 0.28);
      } else {
        t = 0;
      }
      pulse = 0.5 + 0.5 * Math.sin(clockSec * 4.5);
    } else if (phase === 'hold') {
      // 前 22% 平滑到位，后 78% 稳稳定格等长保持 + 肌肉柔和呼吸
      t = phaseProgress < 0.22 ? easeOutQuart(phaseProgress / 0.22) : 1;
      pulse = 0.55 + 0.45 * Math.sin(clockSec * 4.8);
    } else if (phase === 'rest') {
      // 前 45% 缓慢离心回落，随后平静放松
      t = phaseProgress < 0.45 ? 1 - easeInOutSine(phaseProgress / 0.45) : 0;
      pulse = 0.1;
    } else {
      t = 0;
      pulse = 0.1;
    }
  }

  const currentAngle = Math.round(lerp(spec.startAngleDeg, spec.peakAngleDeg, t));
  const isMotionActive = phase === 'hold' || (phase === 'preview' && t > 0.5);
  const stepBarPct =
    phase === 'hold' || phase === 'rest'
      ? Math.round(Math.max(0, Math.min(1, phaseProgress)) * 100)
      : Math.round(t * 100);

  if (variant === 'thumbnail') {
    return (
      <div className="diagram-thumb" aria-hidden="true">
        <svg viewBox="16 14 288 152" className="diagram-thumb-img">
          <AnatomicalScene
            archetype={spec.archetype}
            startAngleDeg={spec.startAngleDeg}
            peakAngleDeg={spec.peakAngleDeg}
            isMeniscusCapped={spec.isMeniscusCapped}
            t={0.92}
            pulse={0.8}
            isThumb
          />
        </svg>
      </div>
    );
  }

  return (
    <div className="diagram-stage" role="img" aria-label={`${spec.postureLabel}连续骨骼动作示范`}>
      <div className="diagram-stage-meta">
        <span className="row" style={{ gap: 6 }}>
          <span className={`phase-dot ${isMotionActive ? 'phase-dot--active' : ''}`} />
          <span className="diagram-tag">{spec.targetMuscleLabel}</span>
        </span>
        <span className="diagram-angle tabular">
          {spec.angleUnitLabel} {Math.abs(currentAngle)}°
          {spec.isMeniscusCapped ? ' · 半月板限≤90°' : ''}
        </span>
      </div>

      <div className="diagram-frame-box">
        <svg viewBox="8 8 304 164" className="diagram-vector-stage">
          <AnatomicalScene
            archetype={spec.archetype}
            startAngleDeg={spec.startAngleDeg}
            peakAngleDeg={spec.peakAngleDeg}
            isMeniscusCapped={spec.isMeniscusCapped}
            t={t}
            pulse={pulse}
            isThumb={false}
          />
        </svg>
      </div>

      <div className="cadence-track" aria-hidden="true">
        <div
          className={`cadence-fill ${phase === 'rest' ? 'cadence-fill--rest' : ''}`}
          style={{ width: `${stepBarPct}%` }}
        />
      </div>

      {spec.safetyAnnotation && (
        <div className="diagram-safety-note">要点：{spec.safetyAnnotation}</div>
      )}
    </div>
  );
}

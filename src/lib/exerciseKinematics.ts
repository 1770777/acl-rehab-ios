export type KinematicArchetype =
  | 'ankle-pump'
  | 'quad-set'
  | 'heel-prop'
  | 'slr'
  | 'heel-slide'
  | 'ice-elevate'
  | 'seated-flex'
  | 'standing-tke'
  | 'wall-squat'
  | 'heel-raise'
  | 'single-leg-balance'
  | 'glute-bridge'
  | 'step-down'
  | 'clamshell'
  | 'split-squat'
  | 'soft-landing';

export interface ExerciseKinematicSpec {
  exerciseId: string;
  archetype: KinematicArchetype;
  postureLabel: string;
  targetMuscleLabel: string;
  activeCue: string;
  restCue: string;
  startAngleDeg: number;
  peakAngleDeg: number;
  meniscusCapDeg?: number;
  angleUnitLabel: string;
  safetyAnnotation?: string;
}

const BASE_SPECS: Record<string, ExerciseKinematicSpec> = {
  'pre-ankle-pump': {
    exerciseId: 'pre-ankle-pump',
    archetype: 'ankle-pump',
    postureLabel: '仰卧抬腿',
    targetMuscleLabel: '小腿肌群泵血',
    activeCue: '用力勾脚保持',
    restCue: '缓慢绷脚回正',
    startAngleDeg: -30,
    peakAngleDeg: 20,
    angleUnitLabel: '踝关节背屈',
    safetyAnnotation: '匀速全幅度',
  },
  'pre-quad-set': {
    exerciseId: 'pre-quad-set',
    archetype: 'quad-set',
    postureLabel: '仰卧伸直',
    targetMuscleLabel: '股四头肌（大腿前侧）',
    activeCue: '压紧膝窝保持',
    restCue: '大腿放松',
    startAngleDeg: 5,
    peakAngleDeg: 0,
    angleUnitLabel: '伸膝角度',
    safetyAnnotation: '膝窝下垫薄巾',
  },
  'pre-heel-prop': {
    exerciseId: 'pre-heel-prop',
    archetype: 'heel-prop',
    postureLabel: '仰卧脚跟垫高',
    targetMuscleLabel: '膝后伸展软组织',
    activeCue: '放松自然下垂伸直',
    restCue: '轻缓收腿休息',
    startAngleDeg: 8,
    peakAngleDeg: 0,
    angleUnitLabel: '伸直目标',
    safetyAnnotation: '毛巾垫脚跟·膝窝悬空',
  },
  'pre-slr': {
    exerciseId: 'pre-slr',
    archetype: 'slr',
    postureLabel: '仰卧单腿',
    targetMuscleLabel: '股四头肌（锁膝抬腿）',
    activeCue: '锁直膝盖抬起保持',
    restCue: '缓慢放回床面',
    startAngleDeg: 0,
    peakAngleDeg: 30,
    angleUnitLabel: '直腿抬高',
    safetyAnnotation: '全程膝盖 0° 锁直',
  },
  'pre-heel-slide': {
    exerciseId: 'pre-heel-slide',
    archetype: 'heel-slide',
    postureLabel: '仰卧滑床',
    targetMuscleLabel: '膝关节屈曲活动度',
    activeCue: '脚跟贴床缓慢弯腿',
    restCue: '缓慢滑回伸直',
    startAngleDeg: 0,
    peakAngleDeg: 115,
    meniscusCapDeg: 90,
    angleUnitLabel: '屈膝角度',
    safetyAnnotation: '无痛牵拉·勿硬掰',
  },
  'p1-ankle-pump': {
    exerciseId: 'p1-ankle-pump',
    archetype: 'ankle-pump',
    postureLabel: '仰卧垫高',
    targetMuscleLabel: '小腿肌群防血栓',
    activeCue: '最大幅度勾脚保持',
    restCue: '缓慢绷脚放松',
    startAngleDeg: -30,
    peakAngleDeg: 20,
    angleUnitLabel: '踝关节背屈',
    safetyAnnotation: '高频防血栓',
  },
  'p1-quad-set': {
    exerciseId: 'p1-quad-set',
    archetype: 'quad-set',
    postureLabel: '仰卧压膝',
    targetMuscleLabel: '股四头肌唤醒',
    activeCue: '收紧大腿向下压实',
    restCue: '完全放松',
    startAngleDeg: 5,
    peakAngleDeg: 0,
    angleUnitLabel: '完全伸直',
    safetyAnnotation: '正常呼吸不憋气',
  },
  'p1-heel-prop': {
    exerciseId: 'p1-heel-prop',
    archetype: 'heel-prop',
    postureLabel: '脚跟垫高悬空',
    targetMuscleLabel: '恢复 0° 完全伸直',
    activeCue: '靠重力温和压直',
    restCue: '缓慢放松',
    startAngleDeg: 10,
    peakAngleDeg: 0,
    angleUnitLabel: '伸直角度',
    safetyAnnotation: '禁止垫在膝盖正下方',
  },
  'p1-heel-slide': {
    exerciseId: 'p1-heel-slide',
    archetype: 'heel-slide',
    postureLabel: '毛巾辅助屈膝',
    targetMuscleLabel: '早期温和弯腿',
    activeCue: '轻拉毛巾屈膝保持',
    restCue: '缓慢放直休息',
    startAngleDeg: 0,
    peakAngleDeg: 90,
    meniscusCapDeg: 90,
    angleUnitLabel: '屈膝角度',
    safetyAnnotation: '以次日不肿为准',
  },
  'p1-slr': {
    exerciseId: 'p1-slr',
    archetype: 'slr',
    postureLabel: '支具直腿抬高',
    targetMuscleLabel: '股四头肌抗萎缩',
    activeCue: '先锁直再抬离床面',
    restCue: '慢放回床面',
    startAngleDeg: 0,
    peakAngleDeg: 25,
    angleUnitLabel: '抬高角度',
    safetyAnnotation: '膝盖不掉弯',
  },
  'p1-ice': {
    exerciseId: 'p1-ice',
    archetype: 'ice-elevate',
    postureLabel: '抬高患肢冰敷',
    targetMuscleLabel: '膝关节前侧与两侧',
    activeCue: '隔毛巾冰敷消肿',
    restCue: '冰敷结束',
    startAngleDeg: 20,
    peakAngleDeg: 20,
    angleUnitLabel: '抬高角度',
    safetyAnnotation: '垫干毛巾防冻伤',
  },
  'p2-seated-flex': {
    exerciseId: 'p2-seated-flex',
    archetype: 'seated-flex',
    postureLabel: '床边坐位垂腿',
    targetMuscleLabel: '健侧辅助屈膝',
    activeCue: '健侧轻带向后弯腿',
    restCue: '缓慢回伸休息',
    startAngleDeg: 35,
    peakAngleDeg: 120,
    meniscusCapDeg: 90,
    angleUnitLabel: '屈膝角度',
    safetyAnnotation: '轻度牵拉即可',
  },
  'p2-tke': {
    exerciseId: 'p2-tke',
    archetype: 'standing-tke',
    postureLabel: '站姿弹力带',
    targetMuscleLabel: '股四头肌终末锁膝',
    activeCue: '向后绷直膝盖保持',
    restCue: '缓慢微屈回到 25°',
    startAngleDeg: 25,
    peakAngleDeg: 0,
    angleUnitLabel: '终末伸膝',
    safetyAnnotation: '脚跟踩实不过伸',
  },
  'p2-mini-squat': {
    exerciseId: 'p2-mini-squat',
    archetype: 'wall-squat',
    postureLabel: '靠墙微蹲',
    targetMuscleLabel: '股四头肌与臀肌',
    activeCue: '靠墙微蹲 40° 保持',
    restCue: '扶墙缓起休息',
    startAngleDeg: 0,
    peakAngleDeg: 40,
    angleUnitLabel: '微蹲屈膝',
    safetyAnnotation: '膝盖对准第二脚趾',
  },
  'p2-heel-raise': {
    exerciseId: 'p2-heel-raise',
    archetype: 'heel-raise',
    postureLabel: '扶椅提踵',
    targetMuscleLabel: '小腿三头肌',
    activeCue: '踮脚至顶点保持',
    restCue: '2 秒缓慢落跟',
    startAngleDeg: 0,
    peakAngleDeg: 32,
    angleUnitLabel: '提踵幅度',
    safetyAnnotation: '双脚均匀受力',
  },
  'p2-weight-shift': {
    exerciseId: 'p2-weight-shift',
    archetype: 'single-leg-balance',
    postureLabel: '扶椅单腿站立',
    targetMuscleLabel: '膝关节本体感觉',
    activeCue: '重心移至患侧稳住',
    restCue: '双脚着地放松',
    startAngleDeg: 0,
    peakAngleDeg: 12,
    angleUnitLabel: '微屈稳态',
    safetyAnnotation: '骨盆水平不塌陷',
  },
  'p3-wall-sit': {
    exerciseId: 'p3-wall-sit',
    archetype: 'wall-squat',
    postureLabel: '靠墙静蹲 60°',
    targetMuscleLabel: '股四头肌等长耐力',
    activeCue: '稳定保持 55°–60°',
    restCue: '缓慢站起放松',
    startAngleDeg: 0,
    peakAngleDeg: 58,
    angleUnitLabel: '静蹲屈膝',
    safetyAnnotation: '小腿基本垂直地面',
  },
  'p3-bridge': {
    exerciseId: 'p3-bridge',
    archetype: 'glute-bridge',
    postureLabel: '仰卧臀桥',
    targetMuscleLabel: '臀大肌与腘绳肌',
    activeCue: '脚跟发力顶髋保持',
    restCue: '逐节慢落骨盆',
    startAngleDeg: 0,
    peakAngleDeg: 28,
    angleUnitLabel: '伸髋幅度',
    safetyAnnotation: '肩髋膝呈直线',
  },
  'p3-step-down': {
    exerciseId: 'p3-step-down',
    archetype: 'step-down',
    postureLabel: '单腿缓下台阶',
    targetMuscleLabel: '股四头肌离心控制',
    activeCue: '3 秒慢下点地控制',
    restCue: '平稳蹬回台阶',
    startAngleDeg: 5,
    peakAngleDeg: 50,
    angleUnitLabel: '下蹲屈膝',
    safetyAnnotation: '严禁膝盖向内扣',
  },
  'p3-clamshell': {
    exerciseId: 'p3-clamshell',
    archetype: 'clamshell',
    postureLabel: '侧卧贝壳开合',
    targetMuscleLabel: '臀中肌（防膝内扣）',
    activeCue: '缓慢打开上方膝盖',
    restCue: '控制合拢',
    startAngleDeg: 0,
    peakAngleDeg: 40,
    angleUnitLabel: '髋外展角',
    safetyAnnotation: '骨盆垂直不后倒',
  },
  'p4-split-squat': {
    exerciseId: 'p4-split-squat',
    archetype: 'split-squat',
    postureLabel: '前后分腿蹲',
    targetMuscleLabel: '单侧下肢综合肌力',
    activeCue: '垂直慢蹲底部停顿',
    restCue: '发力站起回正',
    startAngleDeg: 5,
    peakAngleDeg: 80,
    angleUnitLabel: '前膝屈角',
    safetyAnnotation: '前膝稳定对准脚尖',
  },
  'p4-landing': {
    exerciseId: 'p4-landing',
    archetype: 'soft-landing',
    postureLabel: '双腿静音缓冲',
    targetMuscleLabel: '屈髋屈膝吸能控制',
    activeCue: '轻落屈膝定住缓冲',
    restCue: '站直准备下一次',
    startAngleDeg: 0,
    peakAngleDeg: 50,
    angleUnitLabel: '落地屈膝',
    safetyAnnotation: '双膝间距稳不内夹',
  },
};

export function getExerciseKinematicSpec(
  exerciseId: string,
  hasMeniscusRepair: boolean,
): ExerciseKinematicSpec & { isMeniscusCapped: boolean } {
  const base = BASE_SPECS[exerciseId] ?? {
    exerciseId,
    archetype: 'quad-set',
    postureLabel: '居家康复姿势',
    targetMuscleLabel: '股四头肌与膝稳定',
    activeCue: '发力保持',
    restCue: '缓慢放松',
    startAngleDeg: 0,
    peakAngleDeg: 0,
    angleUnitLabel: '控制角度',
  };

  if (hasMeniscusRepair && base.meniscusCapDeg !== undefined) {
    return {
      ...base,
      peakAngleDeg: Math.min(base.peakAngleDeg, base.meniscusCapDeg),
      isMeniscusCapped: true,
    };
  }

  return {
    ...base,
    isMeniscusCapped: false,
  };
}

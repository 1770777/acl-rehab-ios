import type {
  DailyLog,
  GraftType,
  MilestoneState,
  PatientProfile,
  PhaseId,
  RehabExercise,
  RehabPhase,
  RehabProtocol,
  SorenessEvaluation,
  SwellingLevel,
} from '../types/rehab';

const SWELLING_SCORE: Record<SwellingLevel, number> = {
  none: 0,
  mild: 1,
  moderate: 2,
  severe: 3,
};

export const SWELLING_LABELS: Record<SwellingLevel, string> = {
  none: '无肿胀',
  mild: '轻度',
  moderate: '中度',
  severe: '明显肿胀',
};

export const GRAFT_LABELS: Record<GraftType, string> = {
  unknown: '尚未手术 / 待术后确认',
  hamstring: '自体腘绳肌腱',
  patellar: '自体骨-髌腱-骨（BPTB）',
  quadriceps: '自体股四头肌腱',
  allograft: '同种异体肌腱',
};

export function formatLocalDate(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function parseLocalDate(dateStr: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const dt = new Date(year, month - 1, day);
  if (dt.getFullYear() !== year || dt.getMonth() !== month - 1 || dt.getDate() !== day) {
    return null;
  }
  return dt;
}

/**
 * 计算相对于手术日期的天数：
 * - 手术日当天为 0
 * - 手术前为负数（例如 -7 表示距手术还有 7 天）
 * - 手术后为正数（例如 14 表示术后第 14 天）
 */
export function getDaysFromSurgery(surgeryDate: string | null, referenceDate = formatLocalDate()): number | null {
  if (!surgeryDate) return null;
  const start = parseLocalDate(surgeryDate);
  const ref = parseLocalDate(referenceDate);
  if (!start || !ref) return null;
  const msPerDay = 24 * 60 * 60 * 1000;
  return Math.round((ref.getTime() - start.getTime()) / msPerDay);
}

export function getSuggestedPhaseByTime(
  profile: PatientProfile,
  protocol: RehabProtocol,
  today = formatLocalDate(),
): PhaseId {
  if (profile.mode === 'prehab' || !profile.surgeryDate) {
    return 'prehab';
  }
  const days = getDaysFromSurgery(profile.surgeryDate, today);
  if (days === null || days < 0) {
    return 'prehab';
  }
  for (const phase of protocol.phases) {
    if (phase.minPostOpDay === null) continue;
    const withinMin = days >= phase.minPostOpDay;
    const withinMax = phase.maxPostOpDay === null || days <= phase.maxPostOpDay;
    if (withinMin && withinMax) {
      return phase.id;
    }
  }
  return 'phase-4';
}

export function getPhaseById(protocol: RehabProtocol, phaseId: PhaseId): RehabPhase {
  return protocol.phases.find((p) => p.id === phaseId) ?? protocol.phases[0];
}

export function getPhaseMilestoneProgress(phase: RehabPhase, milestones: MilestoneState) {
  const total = phase.milestones.length;
  const completed = phase.milestones.filter((m) => Boolean(milestones.completedIds[m.id])).length;
  const criticalTotal = phase.milestones.filter((m) => m.critical).length;
  const criticalCompleted = phase.milestones.filter(
    (m) => m.critical && Boolean(milestones.completedIds[m.id]),
  ).length;
  return {
    total,
    completed,
    criticalTotal,
    criticalCompleted,
    readyToAdvance: criticalTotal > 0 ? criticalCompleted === criticalTotal : completed === total,
  };
}

export interface ResolvedExercise {
  exercise: RehabExercise;
  disabledByMeniscus: boolean;
  meniscusWarning: string | null;
  effectiveFlexionCapDeg: number | null;
  effectiveSets: number;
  effectiveReps: number;
  targetTotalCount: number;
}

export function resolvePhaseExercises(phase: RehabPhase, profile: PatientProfile): ResolvedExercise[] {
  return phase.exercises.map((exercise) => {
    const override = profile.hasMeniscusRepair ? exercise.meniscusOverride : undefined;
    const effectiveSets = override?.targetSets ?? exercise.sets;
    const effectiveReps = override?.targetReps ?? exercise.reps;
    const targetTotalCount =
      exercise.timerMode === 'duration' ? effectiveSets : Math.max(1, effectiveSets * effectiveReps);
    return {
      exercise,
      disabledByMeniscus: Boolean(override?.disabled),
      meniscusWarning: override?.warning ?? null,
      effectiveFlexionCapDeg: override?.maxFlexionDeg ?? null,
      effectiveSets,
      effectiveReps,
      targetTotalCount,
    };
  });
}

export function getExerciseDoneCount(
  record: { completedSets: number; completedReps?: number } | undefined,
  item: ResolvedExercise,
): number {
  if (!record) return 0;
  if (typeof record.completedReps === 'number') {
    return Math.max(0, record.completedReps);
  }
  if (item.exercise.timerMode === 'duration') {
    return Math.max(0, record.completedSets);
  }
  return Math.max(0, record.completedSets * item.effectiveReps);
}

export function getEffectiveFlexionTarget(phase: RehabPhase, profile: PatientProfile): {
  targetDeg: number;
  isCappedByMeniscus: boolean;
} {
  if (profile.hasMeniscusRepair && phase.romTarget.meniscusFlexionCapDeg !== undefined) {
    return {
      targetDeg: Math.min(phase.romTarget.flexionTargetDeg, phase.romTarget.meniscusFlexionCapDeg),
      isCappedByMeniscus: true,
    };
  }
  return {
    targetDeg: phase.romTarget.flexionTargetDeg,
    isCappedByMeniscus: false,
  };
}

/**
 * 24 小时疼痛与肿胀反跳规则（Soreness Rules）
 * 仅作居家训练负荷自检提示，不替代临床诊断。
 */
export function evaluateSorenessRules(logs: DailyLog[], today = formatLocalDate()): SorenessEvaluation {
  const sorted = [...logs].sort((a, b) => a.date.localeCompare(b.date));
  const latest = sorted.find((l) => l.date === today) ?? sorted[sorted.length - 1];
  if (!latest) {
    return {
      level: 'ok',
      title: '尚无今日临床指标',
      summary: '训练后请花 15 秒记录伸直/屈曲角度、疼痛评分与肿胀，系统将自动评估负荷反应。',
      reasons: [],
    };
  }

  const latestIdx = sorted.findIndex((l) => l.date === latest.date);
  const previous = latestIdx > 0 ? sorted[latestIdx - 1] : null;
  const stopReasons: string[] = [];
  const cautionReasons: string[] = [];

  if (latest.redFlagsChecked.length > 0) {
    stopReasons.push(`已勾选 ${latest.redFlagsChecked.length} 项红旗警示症状，请暂停训练并及时联系医生。`);
  }
  if (latest.painVas !== null && latest.painVas >= 6) {
    stopReasons.push(`当前疼痛评分 ${latest.painVas}/10（≥ 6 分），超出安全训练痛感上限。`);
  } else if (latest.painVas !== null && latest.painVas >= 4) {
    cautionReasons.push(`当前疼痛评分 ${latest.painVas}/10（4–5 分），建议维持当前强度或略减量，避免硬掰角度。`);
  }

  if (latest.morningStiffnessPain !== null && latest.morningStiffnessPain >= 4) {
    stopReasons.push(`次日晨起静息痛 ${latest.morningStiffnessPain}/10（≥ 4 分），提示前日训练负荷偏高出现反跳。`);
  } else if (latest.morningStiffnessPain !== null && latest.morningStiffnessPain === 3) {
    cautionReasons.push('次日晨起静息痛 3/10，建议今日不增加新难度，训练后加强冰敷抬高。');
  }

  if (latest.swelling === 'severe') {
    stopReasons.push('关节呈明显肿胀，建议以冰敷、抬高与踝泵消肿为主，暂缓加量。');
  } else if (latest.swelling && previous?.swelling) {
    const diff = SWELLING_SCORE[latest.swelling] - SWELLING_SCORE[previous.swelling];
    if (diff >= 2) {
      stopReasons.push(`肿胀较上次记录（${previous.date}）明显加重，请休整 24–48 小时并密切观察。`);
    } else if (diff === 1) {
      cautionReasons.push(`肿胀较上次记录（${previous.date}）轻度增加，建议今日保持原负荷并增加冰敷。`);
    }
  }

  if (stopReasons.length > 0) {
    return {
      level: 'stop',
      title: '建议暂缓加量 / 优先消肿与联系医生',
      summary: '检测到红旗项或较明显的疼痛/肿胀反跳信号，请不要勉强完成全部力量与屈膝练习。',
      reasons: [...stopReasons, ...cautionReasons],
    };
  }

  if (cautionReasons.length > 0) {
    return {
      level: 'caution',
      title: '负荷临界：建议维持当前强度',
      summary: '关节存在轻度反应，今日不建议盲目突破角度或增加组数，练后及时冰敷 15 分钟。',
      reasons: cautionReasons,
    };
  }

  return {
    level: 'ok',
    title: '关节反应平稳，可按当前计划执行',
    summary: '近期疼痛与肿胀处于安全可控区间，坚持动作质量优先于速度。',
    reasons: [],
  };
}

export function createEmptyDailyLog(date: string, phaseId: PhaseId): DailyLog {
  return {
    date,
    phaseId,
    extensionDeficitDeg: null,
    flexionDeg: null,
    painVas: null,
    morningStiffnessPain: null,
    swelling: null,
    redFlagsChecked: [],
    exercises: {},
    note: '',
    updatedAt: new Date().toISOString(),
  };
}

export function buildClinicSummaryText(
  profile: PatientProfile,
  protocol: RehabProtocol,
  logs: DailyLog[],
  today = formatLocalDate(),
): string {
  const phase = getPhaseById(protocol, profile.activePhaseId);
  const days = getDaysFromSurgery(profile.surgeryDate, today);
  const recent = [...logs]
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 14);

  const stageDesc =
    profile.mode === 'prehab' || days === null || days < 0
      ? days !== null && days < 0
        ? `术前准备期（距手术 ${Math.abs(days)} 天）`
        : '术前准备期（尚未确定手术日期）'
      : `术后第 ${days} 天（第 ${Math.floor(days / 7) + 1} 周）`;

  const extLogs = recent.filter((l) => l.extensionDeficitDeg !== null);
  const flexLogs = recent.filter((l) => l.flexionDeg !== null);
  const painLogs = recent.filter((l) => l.painVas !== null);

  const latestExt = extLogs[0]?.extensionDeficitDeg;
  const bestFlex = flexLogs.length > 0 ? Math.max(...flexLogs.map((l) => l.flexionDeg ?? 0)) : null;
  const latestFlex = flexLogs[0]?.flexionDeg;
  const avgPain =
    painLogs.length > 0
      ? (painLogs.reduce((acc, l) => acc + (l.painVas ?? 0), 0) / painLogs.length).toFixed(1)
      : null;

  const lines: string[] = [
    `【ACL 居家康复复诊摘要｜${today}】`,
    `患侧：${profile.affectedSide === 'left' ? '左膝' : '右膝'} | 状态：${stageDesc}`,
    `当前阶段：${phase.title}`,
    `半月板缝合保护：${profile.hasMeniscusRepair ? '是（已开启限位/负重保护）' : '否'} | 移植物：${GRAFT_LABELS[profile.graftType]}`,
    `支具/角度限制：${profile.braceRangeLimit || '未填写'}`,
    '',
    `近 ${recent.length} 条记录关键指标：`,
    `- 最新伸直差值：${latestExt !== undefined && latestExt !== null ? `${latestExt}°（0°为完全伸直）` : '未记录'}`,
    `- 最新 / 最高屈膝角度：${latestFlex !== undefined && latestFlex !== null ? `${latestFlex}°` : '未记录'} / ${bestFlex !== null ? `${bestFlex}°` : '未记录'}`,
    `- 近期平均疼痛（VAS 0-10）：${avgPain ?? '未记录'}`,
    `- 最新肿胀状态：${recent[0]?.swelling ? SWELLING_LABELS[recent[0].swelling] : '未记录'}`,
  ];

  if (profile.doctorNotes.trim()) {
    lines.push(`- 已录主刀医嘱备注：${profile.doctorNotes.trim()}`);
  }

  if (recent.length > 0) {
    lines.push('', '近期每日明细（日期 | 伸直差 | 屈膝 | 疼痛 | 肿胀 | 打卡动作数）：');
    for (const log of recent.slice(0, 7)) {
      const doneCount = Object.values(log.exercises).filter(
        (e) => (e.completedReps ?? e.completedSets) > 0,
      ).length;
      lines.push(
        `${log.date} | 伸直:${log.extensionDeficitDeg ?? '-'}° | 屈膝:${log.flexionDeg ?? '-'}° | 痛:${log.painVas ?? '-'} | 肿:${log.swelling ? SWELLING_LABELS[log.swelling] : '-'} | 完成:${doneCount}项`,
      );
    }
  }

  lines.push('', '注：以上为患者居家自测记录，供复诊沟通参考。');
  return lines.join('\n');
}

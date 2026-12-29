export type RehabStageMode = 'prehab' | 'postop';

export type GraftType = 'unknown' | 'hamstring' | 'patellar' | 'quadriceps' | 'allograft';

export type SwellingLevel = 'none' | 'mild' | 'moderate' | 'severe';

export type PhaseId = 'prehab' | 'phase-1' | 'phase-2' | 'phase-3' | 'phase-4';

export type TimerMode = 'hold-rest' | 'reps-pace' | 'duration';

export interface ExerciseMeniscusOverride {
  disabled?: boolean;
  warning?: string;
  maxFlexionDeg?: number;
  targetSets?: number;
  targetReps?: number;
  note?: string;
}

export interface RehabExercise {
  id: string;
  name: string;
  category: 'mobility' | 'activation' | 'strength' | 'balance' | 'recovery';
  summary: string;
  frequency: string;
  sets: number;
  reps: number;
  holdSeconds: number;
  restSeconds: number;
  timerMode: TimerMode;
  cues: string[];
  cautions: string[];
  meniscusOverride?: ExerciseMeniscusOverride;
}

export interface MilestoneCriterion {
  id: string;
  title: string;
  detail: string;
  critical?: boolean;
}

export interface RehabPhase {
  id: PhaseId;
  code: string;
  title: string;
  windowLabel: string;
  minPostOpDay: number | null;
  maxPostOpDay: number | null;
  clinicalFocus: string;
  romTarget: {
    extensionTargetDeg: number;
    flexionTargetDeg: number;
    meniscusFlexionCapDeg?: number;
  };
  weightBearing: {
    standard: string;
    withMeniscusRepair: string;
  };
  precautions: string[];
  meniscusPrecautions: string[];
  milestones: MilestoneCriterion[];
  exercises: RehabExercise[];
}

export interface RedFlagItem {
  id: string;
  title: string;
  detail: string;
  action: string;
}

export interface RehabProtocol {
  protocolVersion: string;
  sourceName: string;
  updatedAt: string;
  disclaimer: string;
  redFlags: RedFlagItem[];
  phases: RehabPhase[];
}

export interface PatientProfile {
  mode: RehabStageMode;
  surgeryDate: string | null; // YYYY-MM-DD
  affectedSide: 'left' | 'right';
  hasMeniscusRepair: boolean;
  graftType: GraftType;
  braceRangeLimit: string;
  doctorNotes: string;
  activePhaseId: PhaseId;
  manualPhaseOverride: boolean;
  updatedAt: string;
}

export interface ExerciseCompletion {
  exerciseId: string;
  completedSets: number;
  targetSets: number;
  completedReps?: number;
  targetReps?: number;
  completedAt: string;
}

export interface DailyLog {
  date: string; // YYYY-MM-DD
  phaseId: PhaseId;
  extensionDeficitDeg: number | null; // 0 = 完全伸直，>0 表示差多少度伸直，<0 表示过伸
  flexionDeg: number | null; // 最大屈膝角度
  painVas: number | null; // 0 - 10
  morningStiffnessPain: number | null; // 次日晨起静息痛 0 - 10
  swelling: SwellingLevel | null;
  redFlagsChecked: string[];
  exercises: Record<string, ExerciseCompletion>;
  note: string;
  updatedAt: string;
}

export interface MilestoneState {
  completedIds: Record<string, string>; // milestoneId -> ISO timestamp
}

export interface RehabBackupPayload {
  schemaVersion: 1;
  exportedAt: string;
  app: 'acl-rehab-ios';
  profile: PatientProfile;
  protocol: RehabProtocol;
  logs: DailyLog[];
  milestones: MilestoneState;
}

export interface SorenessEvaluation {
  level: 'ok' | 'caution' | 'stop';
  title: string;
  summary: string;
  reasons: string[];
}

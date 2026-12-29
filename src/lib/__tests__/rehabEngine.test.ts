import { describe, expect, it } from 'vitest';
import { createDefaultProfile, DEFAULT_PROTOCOL } from '../../data/defaultProtocol';
import {
  buildClinicSummaryText,
  createEmptyDailyLog,
  evaluateSorenessRules,
  getDaysFromSurgery,
  getEffectiveFlexionTarget,
  getExerciseDoneCount,
  getPhaseById,
  getPhaseMilestoneProgress,
  getSuggestedPhaseByTime,
  resolvePhaseExercises,
} from '../rehabEngine';
import { getExerciseKinematicSpec } from '../exerciseKinematics';

describe('rehabEngine', () => {
  it('calculates days relative to surgery date accurately without timezone drift', () => {
    expect(getDaysFromSurgery('2026-12-20', '2026-12-20')).toBe(0);
    expect(getDaysFromSurgery('2026-12-20', '2026-12-29')).toBe(9);
    expect(getDaysFromSurgery('2027-01-05', '2026-12-29')).toBe(-7);
    expect(getDaysFromSurgery(null, '2026-12-29')).toBeNull();
    expect(getDaysFromSurgery('invalid', '2026-12-29')).toBeNull();
  });

  it('keeps patient in prehab when surgery has not occurred yet', () => {
    const profile = createDefaultProfile();
    expect(getSuggestedPhaseByTime(profile, DEFAULT_PROTOCOL, '2026-12-29')).toBe('prehab');

    const futureSurgery = { ...profile, mode: 'postop' as const, surgeryDate: '2027-01-10' };
    expect(getSuggestedPhaseByTime(futureSurgery, DEFAULT_PROTOCOL, '2026-12-29')).toBe('prehab');

    const postOpDay20 = { ...profile, mode: 'postop' as const, surgeryDate: '2026-12-09' };
    expect(getSuggestedPhaseByTime(postOpDay20, DEFAULT_PROTOCOL, '2026-12-29')).toBe('phase-2');
  });

  it('applies meniscus repair safety overrides to exercises and flexion caps', () => {
    const phase2 = getPhaseById(DEFAULT_PROTOCOL, 'phase-2');
    const standardProfile = createDefaultProfile();
    const meniscusProfile = { ...standardProfile, hasMeniscusRepair: true };

    const stdFlex = getEffectiveFlexionTarget(phase2, standardProfile);
    const menFlex = getEffectiveFlexionTarget(phase2, meniscusProfile);
    expect(stdFlex.targetDeg).toBe(125);
    expect(stdFlex.isCappedByMeniscus).toBe(false);
    expect(menFlex.targetDeg).toBe(90);
    expect(menFlex.isCappedByMeniscus).toBe(true);

    const resolved = resolvePhaseExercises(phase2, meniscusProfile);
    const miniSquat = resolved.find((item) => item.exercise.id === 'p2-mini-squat');
    expect(miniSquat?.disabledByMeniscus).toBe(true);
    expect(miniSquat?.meniscusWarning).toContain('半月板');
  });

  it('evaluates 24-hour soreness and swelling rebound rules', () => {
    const day1 = { ...createEmptyDailyLog('2026-12-28', 'phase-1'), painVas: 2, swelling: 'none' as const };
    const day2Ok = { ...createEmptyDailyLog('2026-12-29', 'phase-1'), painVas: 2, swelling: 'none' as const };
    expect(evaluateSorenessRules([day1, day2Ok], '2026-12-29').level).toBe('ok');

    const day2Caution = { ...createEmptyDailyLog('2026-12-29', 'phase-1'), painVas: 4, swelling: 'mild' as const };
    expect(evaluateSorenessRules([day1, day2Caution], '2026-12-29').level).toBe('caution');

    const day2StopSwelling = {
      ...createEmptyDailyLog('2026-12-29', 'phase-1'),
      painVas: 3,
      swelling: 'moderate' as const,
    };
    expect(evaluateSorenessRules([day1, day2StopSwelling], '2026-12-29').level).toBe('stop');

    const day2StopRedFlag = {
      ...createEmptyDailyLog('2026-12-29', 'phase-1'),
      painVas: 2,
      redFlagsChecked: ['rf-dvt'],
    };
    expect(evaluateSorenessRules([day2StopRedFlag], '2026-12-29').level).toBe('stop');
  });

  it('tracks critical milestones for criteria-based progression and builds clinic summary', () => {
    const phase1 = getPhaseById(DEFAULT_PROTOCOL, 'phase-1');
    expect(getPhaseMilestoneProgress(phase1, { completedIds: {} }).readyToAdvance).toBe(false);
    expect(
      getPhaseMilestoneProgress(phase1, {
        completedIds: { 'p1-ext': '2026-12-29T00:00:00Z', 'p1-slr': '2026-12-29T00:00:00Z' },
      }).readyToAdvance,
    ).toBe(true);

    const profile = { ...createDefaultProfile(), mode: 'postop' as const, surgeryDate: '2026-12-15', activePhaseId: 'phase-1' as const };
    const log = {
      ...createEmptyDailyLog('2026-12-29', 'phase-1'),
      extensionDeficitDeg: 0,
      flexionDeg: 95,
      painVas: 2,
      swelling: 'mild' as const,
    };
    const summary = buildClinicSummaryText(profile, DEFAULT_PROTOCOL, [log], '2026-12-29');
    expect(summary).toContain('术后第 14 天');
    expect(summary).toContain('95°');
    expect(summary).toContain('轻度');
  });

  it('provides dedicated kinematic specs for every exercise and caps flexion animations under meniscus repair', () => {
    const allExercises = DEFAULT_PROTOCOL.phases.flatMap((phase) => phase.exercises);
    expect(allExercises.length).toBeGreaterThanOrEqual(20);
    for (const ex of allExercises) {
      const spec = getExerciseKinematicSpec(ex.id, false);
      expect(spec.exerciseId).toBe(ex.id);
    }

    const seatedStd = getExerciseKinematicSpec('p2-seated-flex', false);
    const seatedMen = getExerciseKinematicSpec('p2-seated-flex', true);
    expect(seatedStd.peakAngleDeg).toBe(120);
    expect(seatedMen.peakAngleDeg).toBe(90);
    expect(seatedMen.isMeniscusCapped).toBe(true);
  });

  it('computes total rep targets and remains compatible with legacy set-based records', () => {
    const prehab = getPhaseById(DEFAULT_PROTOCOL, 'prehab');
    const resolved = resolvePhaseExercises(prehab, createDefaultProfile());
    const slr = resolved.find((r) => r.exercise.id === 'pre-slr')!;
    const prop = resolved.find((r) => r.exercise.id === 'pre-heel-prop')!;

    expect(slr.targetTotalCount).toBe(30); // 3 sets * 10 reps
    expect(prop.targetTotalCount).toBe(2); // duration exercise counts sessions

    expect(getExerciseDoneCount({ completedSets: 1 }, slr)).toBe(10);
    expect(getExerciseDoneCount({ completedSets: 1, completedReps: 14 }, slr)).toBe(14);
  });
});

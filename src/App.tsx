import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  createEmptyDailyLog,
  evaluateSorenessRules,
  formatLocalDate,
  getDaysFromSurgery,
  getPhaseById,
} from './lib/rehabEngine';
import {
  createInitialState,
  detectRuntimeEnvironment,
  loadPersistedState,
  type PersistedState,
  replaceAllState,
  requestPersistentStorage,
  saveDailyLog,
  saveMilestones,
  saveProfile,
  saveProtocol,
  type StorageHealth,
} from './lib/storage';
import type { DailyLog, PatientProfile, PhaseId, RehabProtocol } from './types/rehab';
import { TodayView } from './pages/TodayView';
import { LogView } from './pages/LogView';
import { PlanView } from './pages/PlanView';
import { SettingsView } from './pages/SettingsView';
import { IconAlert, IconChart, IconPlan, IconSettings, IconToday } from './components/Icons';

type TabKey = 'today' | 'log' | 'plan' | 'settings';

export function App() {
  const [activeTab, setActiveTab] = useState<TabKey>('today');
  const [state, setState] = useState<PersistedState>(() => createInitialState());
  const [loaded, setLoaded] = useState(false);
  const [storageHealth, setStorageHealth] = useState<StorageHealth>({
    engine: 'indexeddb',
    persisted: null,
    quotaBytes: null,
    usageBytes: null,
  });
  const [runtimeEnv, setRuntimeEnv] = useState(() => detectRuntimeEnvironment());
  const [toast, setToast] = useState<string | null>(null);

  const today = formatLocalDate();

  const notify = useCallback((message: string) => {
    setToast(message);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 2800);
    return () => window.clearTimeout(id);
  }, [toast]);

  useEffect(() => {
    let mounted = true;
    void (async () => {
      const { state: persisted, engine } = await loadPersistedState();
      if (!mounted) return;
      setState(persisted);
      setLoaded(true);
      const health = await requestPersistentStorage(engine);
      if (mounted) setStorageHealth(health);
    })();

    const handleOnlineChange = () => setRuntimeEnv(detectRuntimeEnvironment());
    window.addEventListener('online', handleOnlineChange);
    window.addEventListener('offline', handleOnlineChange);
    return () => {
      mounted = false;
      window.removeEventListener('online', handleOnlineChange);
      window.removeEventListener('offline', handleOnlineChange);
    };
  }, []);

  const todayLog = useMemo(() => {
    return (
      state.logs.find((l) => l.date === today) ??
      createEmptyDailyLog(today, state.profile.activePhaseId)
    );
  }, [state.logs, state.profile.activePhaseId, today]);

  const soreness = useMemo(() => evaluateSorenessRules(state.logs, today), [state.logs, today]);

  const updateLogForDate = useCallback((date: string, updater: (prevLog: DailyLog) => DailyLog) => {
    setState((prev) => {
      const idx = prev.logs.findIndex((l) => l.date === date);
      const baseLog = idx >= 0 ? prev.logs[idx] : createEmptyDailyLog(date, prev.profile.activePhaseId);
      const nextLog: DailyLog = {
        ...updater(baseLog),
        date,
        updatedAt: new Date().toISOString(),
      };
      const nextLogs =
        idx >= 0
          ? prev.logs.map((l, i) => (i === idx ? nextLog : l))
          : [...prev.logs, nextLog].sort((a, b) => a.date.localeCompare(b.date));
      const nextState: PersistedState = { ...prev, logs: nextLogs };
      void saveDailyLog(nextLog, nextState);
      return nextState;
    });
  }, []);

  const handleIncrementExerciseSet = useCallback(
    (exerciseId: string, targetSets: number) => {
      let computedSets = 1;
      updateLogForDate(today, (base) => {
        const current = base.exercises[exerciseId];
        computedSets = (current?.completedSets ?? 0) + 1;
        return {
          ...base,
          exercises: {
            ...base.exercises,
            [exerciseId]: {
              exerciseId,
              completedSets: computedSets,
              targetSets,
              completedAt: new Date().toISOString(),
            },
          },
        };
      });
      notify(
        computedSets >= targetSets
          ? `已完成 ${computedSets}/${targetSets} 组（本项今日达标）`
          : `已记录第 ${computedSets}/${targetSets} 组`,
      );
    },
    [notify, today, updateLogForDate],
  );

  const handleToggleRedFlag = useCallback(
    (redFlagId: string) => {
      updateLogForDate(today, (base) => {
        const exists = base.redFlagsChecked.includes(redFlagId);
        return {
          ...base,
          redFlagsChecked: exists
            ? base.redFlagsChecked.filter((id) => id !== redFlagId)
            : [...base.redFlagsChecked, redFlagId],
        };
      });
    },
    [today, updateLogForDate],
  );

  const handleToggleMilestone = useCallback((milestoneId: string) => {
    setState((prev) => {
      const nextIds = { ...prev.milestones.completedIds };
      if (nextIds[milestoneId]) {
        delete nextIds[milestoneId];
      } else {
        nextIds[milestoneId] = new Date().toISOString();
      }
      const nextMilestones = { completedIds: nextIds };
      const nextState = { ...prev, milestones: nextMilestones };
      void saveMilestones(nextMilestones, nextState);
      return nextState;
    });
  }, []);

  const handleUpdateProfile = useCallback((patch: Partial<PatientProfile>) => {
    setState((prev) => {
      const nextProfile: PatientProfile = {
        ...prev.profile,
        ...patch,
        updatedAt: new Date().toISOString(),
      };
      const nextState = { ...prev, profile: nextProfile };
      void saveProfile(nextProfile, nextState);
      return nextState;
    });
  }, []);

  const handleSelectActivePhase = useCallback(
    (phaseId: PhaseId) => {
      handleUpdateProfile({
        activePhaseId: phaseId,
        mode: phaseId === 'prehab' ? 'prehab' : 'postop',
        manualPhaseOverride: true,
      });
      notify('已更新当前执行阶段');
    },
    [handleUpdateProfile, notify],
  );

  const handleReplaceProtocol = useCallback((protocol: RehabProtocol) => {
    setState((prev) => {
      const nextState = { ...prev, protocol };
      void saveProtocol(protocol, nextState);
      return nextState;
    });
  }, []);

  const handleRestoreBackup = useCallback((nextState: PersistedState) => {
    setState(nextState);
    void replaceAllState(nextState);
  }, []);

  const handleResetAllData = useCallback(() => {
    const clean = createInitialState();
    setState(clean);
    void replaceAllState(clean);
    notify('已清空本机记录并恢复初始状态');
  }, [notify]);

  const activePhase = getPhaseById(state.protocol, state.profile.activePhaseId);
  const daysFromSurgery = getDaysFromSurgery(state.profile.surgeryDate, today);

  const statusHeadline = (() => {
    if (state.profile.mode === 'prehab' || daysFromSurgery === null || daysFromSurgery < 0) {
      if (daysFromSurgery !== null && daysFromSurgery < 0) {
        return `距手术 ${Math.abs(daysFromSurgery)} 天 · 术前准备`;
      }
      return '术前准备期 · 尚未手术';
    }
    return `术后第 ${daysFromSurgery} 天 · 第 ${Math.floor(daysFromSurgery / 7) + 1} 周`;
  })();

  return (
    <div className="app-shell">
      <header className="app-header">
        <div className="header-identity">
          <div className="header-kicker">
            <span>ACL 康复记录</span>
            <span>·</span>
            <span>{state.profile.affectedSide === 'left' ? '左膝' : '右膝'}</span>
            {!runtimeEnv.isOnline && <span className="badge badge--neutral">离线模式</span>}
          </div>
          <h1 className="header-title tabular">{statusHeadline}</h1>
        </div>
        <div className="header-badges">
          {state.profile.hasMeniscusRepair && <span className="badge badge--caution">半月板保护</span>}
          <span className="badge badge--brand mono">{activePhase.code}</span>
        </div>
      </header>

      <main className="app-main">
        {/* 微信内置浏览器防丢失拦截提示 */}
        {runtimeEnv.isWeChat && (
          <div className="banner banner--caution" role="alert">
            <IconAlert size={18} className="banner-icon" />
            <div className="banner-body">
              <div className="banner-title">检测到在微信内打开，存在清缓存丢数据风险</div>
              <div>
                请点击右上角“···”选择<strong>在默认浏览器（Safari）打开</strong>，再点底部分享按钮“添加到主屏幕”长期使用。
              </div>
            </div>
          </div>
        )}

        {!loaded ? (
          <div className="panel">
            <div className="muted">正在从本机 IndexedDB 载入康复记录...</div>
          </div>
        ) : activeTab === 'today' ? (
          <TodayView
            today={today}
            profile={state.profile}
            protocol={state.protocol}
            todayLog={todayLog}
            milestones={state.milestones}
            soreness={soreness}
            onIncrementExerciseSet={handleIncrementExerciseSet}
            onToggleRedFlag={handleToggleRedFlag}
            onNavigate={setActiveTab}
          />
        ) : activeTab === 'log' ? (
          <LogView
            today={today}
            profile={state.profile}
            protocol={state.protocol}
            logs={state.logs}
            soreness={soreness}
            onUpdateLog={updateLogForDate}
            onNotify={notify}
          />
        ) : activeTab === 'plan' ? (
          <PlanView
            profile={state.profile}
            protocol={state.protocol}
            milestones={state.milestones}
            onToggleMilestone={handleToggleMilestone}
            onSelectActivePhase={handleSelectActivePhase}
          />
        ) : (
          <SettingsView
            state={state}
            storageHealth={storageHealth}
            runtimeEnv={runtimeEnv}
            onUpdateProfile={handleUpdateProfile}
            onReplaceProtocol={handleReplaceProtocol}
            onRestoreBackup={handleRestoreBackup}
            onResetAllData={handleResetAllData}
            onNotify={notify}
          />
        )}
      </main>

      <nav className="bottom-nav" aria-label="主导航">
        <button
          type="button"
          className={`nav-btn ${activeTab === 'today' ? 'nav-btn--active' : ''}`}
          onClick={() => setActiveTab('today')}
        >
          <IconToday size={21} />
          <span>今日训练</span>
        </button>
        <button
          type="button"
          className={`nav-btn ${activeTab === 'log' ? 'nav-btn--active' : ''}`}
          onClick={() => setActiveTab('log')}
        >
          <IconChart size={21} />
          <span>记录与曲线</span>
        </button>
        <button
          type="button"
          className={`nav-btn ${activeTab === 'plan' ? 'nav-btn--active' : ''}`}
          onClick={() => setActiveTab('plan')}
        >
          <IconPlan size={21} />
          <span>阶段标准</span>
        </button>
        <button
          type="button"
          className={`nav-btn ${activeTab === 'settings' ? 'nav-btn--active' : ''}`}
          onClick={() => setActiveTab('settings')}
        >
          <IconSettings size={21} />
          <span>医嘱与备份</span>
        </button>
      </nav>

      {toast && (
        <div className="toast" role="status" aria-live="polite">
          {toast}
        </div>
      )}
    </div>
  );
}

export default App;

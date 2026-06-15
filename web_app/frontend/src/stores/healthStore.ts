// Zustand 状态管理 — 健康数据中心
import { create } from 'zustand';
import type { AnalysisResult, HealthRecord, UserProfile } from '../types/health';

interface HealthState {
  // 用户
  profile: UserProfile;
  setProfile: (p: Partial<UserProfile>) => void;

  // Apple Watch 导入数据
  healthRecords: HealthRecord[];
  setHealthRecords: (records: HealthRecord[]) => void;
  recordTypes: string[];
  setRecordTypes: (types: string[]) => void;

  // 分析结果
  analysisResult: AnalysisResult | null;
  setAnalysisResult: (r: AnalysisResult) => void;

  // 口述记录历史
  voiceLogs: { id: string; date: string; text: string; dietResult?: unknown; emotionResult?: unknown }[];
  addVoiceLog: (log: { date: string; text: string; dietResult?: unknown; emotionResult?: unknown }) => void;
  removeVoiceLog: (id: string) => void;

  // 预警历史
  alerts: { date: string; level: string; direction: string; detail: string }[];
  addAlert: (alert: { date: string; level: string; direction: string; detail: string }) => void;
  clearAlerts: () => void;
}

export const useHealthStore = create<HealthState>((set) => ({
  profile: { age: 45, sex: 'male', heightCm: 180, weightKg: 88 },
  setProfile: (p) => set((s) => ({ profile: { ...s.profile, ...p } })),

  healthRecords: [],
  setHealthRecords: (records) => set({ healthRecords: records }),
  recordTypes: [],
  setRecordTypes: (types) => set({ recordTypes: types }),

  analysisResult: null,
  setAnalysisResult: (r) => set({ analysisResult: r }),

  voiceLogs: [],
  addVoiceLog: (log) => set((s) => ({
    voiceLogs: [...s.voiceLogs.slice(-99), { ...log, id: log.date + '_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6) }]
  })),
  removeVoiceLog: (id) => set((s) => ({ voiceLogs: s.voiceLogs.filter(l => l.id !== id) })),

  alerts: [],
  addAlert: (alert) => set((s) => ({ alerts: [...s.alerts.slice(-199), alert] })),
  clearAlerts: () => set({ alerts: [] }),
}));

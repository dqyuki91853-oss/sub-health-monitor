// 亚健康监测与预警系统 — TypeScript 类型定义
export type Reliability = 'green' | 'yellow' | 'red';
export type EvidenceLevel = '🏥 强' | '📊 中等' | '💡 启发式';
export type WarningLevel = 'green' | 'yellow' | 'orange' | 'red';

export interface ThresholdRule {
  condition: string;
  threshold?: number | [number, number];
  delta?: number;
  delta_pct?: number;
  risk: string;
  evidence: EvidenceLevel;
}

export interface ThresholdDef {
  name: string;
  unit: string;
  reliability: Reliability;
  normal: string;
  yellow?: ThresholdRule;
  orange?: ThresholdRule;
  red?: ThresholdRule;
  ref: string;
  aw_note?: string;
}

export interface ThresholdResult {
  reliability: Reliability;
  metric: string;
  unit: string;
  normal: string;
  value: number;
  status: WarningLevel | 'no_data';
  color: string;
  detail: string;
  risk: string;
  evidence: string;
  aw_note: string;
}

export interface DietItem { category: string; food: string; count: number; score: number; or_gout?: number; }
export interface DietResult {
  total_risk: number; total_protect: number; net_score: number;
  risk_level: WarningLevel; risk_items: DietItem[]; protective_items: DietItem[];
}

export interface EmotionItem { type: string; keyword: string; score: number; }
export interface EmotionResult {
  emotions: EmotionItem[]; overall_score: number; signals: string[];
}

export interface AssessmentResult {
  risk_score: number; risk_level: WarningLevel;
  risk_items?: string[]; risk_factors?: string[]; protective_factors?: string[];
  signals?: string[]; estimated_ua_range?: string; recommendation?: string;
}

export interface SportsResult { vo2max: number; vo2max_level: string; recovery: string[]; }

export interface AnalysisResult {
  overall_level: WarningLevel;
  red_count: number; orange_count: number; yellow_count: number;
  bmi: number; sleep_hours: number;
  threshold_results: ThresholdResult[];
  diet: DietResult;
  emotion: EmotionResult;
  uric_acid: AssessmentResult;
  metabolic: AssessmentResult;
  nafld: AssessmentResult;
  iron_deficiency: AssessmentResult;
  gi_issues: AssessmentResult;
  sports: SportsResult;
  mental_health: AssessmentResult;
  brain_fog: AssessmentResult;
  radar: Record<string, number>;
  all_warnings: [string, string, string][];
}

export interface HealthRecord {
  date: string;
  type: string;
  value: number;
  unit: string;
  sourceName: string;
  startDate?: string;
  endDate?: string;
}

export interface UserProfile {
  age: number; sex: 'male' | 'female';
  heightCm: number; weightKg: number;
  dob?: string;
}

// ============================================================
// 智能追问系统类型（新增）
// ============================================================

export type FollowUpPriority = 'P0' | 'P1' | 'P2' | 'P3';

export interface FollowUpOption {
  label: string;
  value: string;
  estimatedGrams?: number;
  icon?: string;
}

export interface FollowUpQuestion {
  id: string;
  foodItemIndex: number;
  foodName: string;
  questionText: string;
  questionType: 'portion' | 'decompose' | 'detail';
  options: FollowUpOption[];
  priority: FollowUpPriority;
  skipped?: boolean;
  answered?: string;
}

export interface DetectedGap {
  foodName: string;
  foodIndex: number;
  portionConfidence: number;  // 0-1
  isComposite: boolean;
  subItems?: string[];
  missingDetails: { field: string; impact: 'high' | 'medium' | 'low' }[];
  followupPriority: number;   // 0-10
}

export interface DetectResult {
  gaps: DetectedGap[];
  mergedQuestions: FollowUpQuestion[];
  totalQuestions: number;
}

// ============================================================
// Apple Watch 聚合指标（新增）
// ============================================================

export interface AggregatedMetrics {
  resting_hr_7d: number;
  resting_hr_30d: number;
  hrv_sdnn_7d: number;
  vo2max_latest: number;
  steps_avg_7d: number;
  steps_avg_30d: number;
  sleep_hours_avg_7d: number;
  walking_hr_avg_7d: number;
  hr_recovery_latest: number;
  active_energy_avg_7d: number;
  spo2_avg: number;
  deep_sleep_pct_7d: number;
  respiratory_rate_avg: number;
}

// ============================================================
// 饮食记录扩展类型
// ============================================================

export interface DietRecord {
  id: string;
  timestamp: string;
  mealType: 'breakfast' | 'lunch' | 'dinner' | 'snack';
  rawText: string;
  foodItems: StructuredFoodItem[];
  followupRounds: number;
  overallConfidence: number;
}

export interface StructuredFoodItem {
  name: string;
  isComposite: boolean;
  subItems?: SubFoodItem[];
  amountGrams?: number;
  amountUnit?: 'g' | 'ml' | 'piece' | 'bowl' | 'serving';
  amountConfidence?: 'high' | 'medium' | 'low';
  cookingMethod?: string;
  missingDetails?: string[];
}

export interface SubFoodItem {
  name: string;
  amountGrams?: number;
  proportion?: number;
}

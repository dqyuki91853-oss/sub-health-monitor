import { useState, useEffect, useMemo } from 'react'
import { useHealthStore } from '../stores/healthStore'
import MetricCard from '../components/MetricCard'
import RadarChart from '../components/RadarChart'
import type { AnalysisResult } from '../types/health'

const API = '/api/analyze'

const DEFAULT_FORM = {
  age: '45', sex: 'male', height_cm: '180', weight_kg: '88', sleep_hours: '7.5',
  resting_hr: '70', hrv_sdnn: '22', vo2max: '36', vo2max_trend: '-3', spo2: '95',
  steps: '6000', walking_hr: '105', hr_recovery: '22', active_energy: '300',
  temp_offset: '0.2', temp_amplitude: '1.5', respiratory_rate: '16',
  noise_db: '45', walking_steadiness: '1.0', daylight_min: '30',
  hrv_trend_7d: '0', rhr_trend_7d: '0', diet_fructose: '0', iron_intake: '5',
  deep_sleep_pct: '16', dha_intake: '300', hydration_ok: 'true', breakfast_protein: 'true',
  transcript: '',
}

// Apple Health 字段名 -> 表单字段名映射
const FIELD_MAP: Record<string, string> = {
  'HKQuantityTypeIdentifierRestingHeartRate': 'resting_hr',
  'HKQuantityTypeIdentifierHeartRateVariabilitySDNN': 'hrv_sdnn',
  'HKQuantityTypeIdentifierVO2Max': 'vo2max',
  'HKQuantityTypeIdentifierOxygenSaturation': 'spo2',
  'HKQuantityTypeIdentifierStepCount': 'steps',
  'HKQuantityTypeIdentifierWalkingHeartRateAverage': 'walking_hr',
  'HKQuantityTypeIdentifierHeartRateRecoveryOneMinute': 'hr_recovery',
  'HKQuantityTypeIdentifierActiveEnergyBurned': 'active_energy',
  'HKQuantityTypeIdentifierRespiratoryRate': 'respiratory_rate',
  'HKQuantityTypeIdentifierAppleSleepingWristTemperature': 'temp_offset',
  'HKQuantityTypeIdentifierEnvironmentalAudioExposure': 'noise_db',
  'HKQuantityTypeIdentifierTimeInDaylight': 'daylight_min',
}

export default function Dashboard() {
  const { analysisResult, setAnalysisResult, healthRecords, profile, addAlert } = useHealthStore()
  const [form, setForm] = useState(DEFAULT_FORM)
  const [loading, setLoading] = useState(false)
  const [activeTab, setActiveTab] = useState('radar')

  const update = (k: string, v: string) => setForm(f => ({ ...f, [k]: v }))

  // 从导入的 Apple Watch 数据计算聚合值
  const aggregatedMetrics = useMemo(() => {
    if (!healthRecords.length) return null
    const now = new Date()
    const agg: Record<string, number[]> = {}

    for (const r of healthRecords) {
      if (!r.startDate || !r.value) continue
      const d = new Date(r.startDate)
      const daysAgo = (now.getTime() - d.getTime()) / (86400000)
      if (daysAgo > 365 || daysAgo < 0) continue // 只看1年内

      const key = FIELD_MAP[r.type]
      if (!key) continue
      if (!agg[key]) agg[key] = []
      agg[key].push(Number(r.value))
    }

    const result: Record<string, string> = {}
    for (const [key, vals] of Object.entries(agg)) {
      if (vals.length === 0) continue
      // 取最近 30 天的中位数
      const sorted = [...vals].sort((a, b) => a - b)
      const median = sorted[Math.floor(sorted.length / 2)]
      result[key] = median.toFixed(key === 'steps' ? 0 : key === 'hrv_sdnn' ? 0 : 1)
    }
    return result
  }, [healthRecords])

  // 当导入数据后自动填充表单
  useEffect(() => {
    if (aggregatedMetrics && Object.keys(aggregatedMetrics).length > 0) {
      setForm(f => ({
        ...f,
        ...aggregatedMetrics,
        age: String(profile.age || 45),
        sex: profile.sex || 'male',
        height_cm: String(profile.heightCm || 180),
        weight_kg: String(profile.weightKg || 88),
      }))
    } else {
      setForm(f => ({
        ...f,
        age: String(profile.age || 45),
        sex: profile.sex || 'male',
        height_cm: String(profile.heightCm || 180),
        weight_kg: String(profile.weightKg || 88),
      }))
    }
  }, [aggregatedMetrics, profile])

  useEffect(() => {
    // Auto-run on mount if no result yet
    if (!analysisResult) {
      runAnalysis()
    }
  }, [])

  const runAnalysis = async () => {
    setLoading(true)
    try {
      const res = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(form) })
      const json = await res.json()
      if (json.success) {
        setAnalysisResult(json.data as AnalysisResult)
        // Add any red/orange alerts
        const d = json.data as AnalysisResult
        d.all_warnings?.forEach(([level, direction, detail]) => {
          if (level === 'red' || level === 'orange') {
            addAlert({ date: new Date().toISOString().slice(0, 10), level, direction, detail })
          }
        })
      }
    } catch (e) { console.error(e) }
    setLoading(false)
  }

  const r = analysisResult
  const radarData = r?.radar ? Object.entries(r.radar).map(([name, score]) => ({ name, score })) : []

  const WARN_LABELS: Record<string, string> = {
    green: '🟢 健康 — 指标正常', yellow: '🟡 关注 — 轻度偏离',
    orange: '🟠 预警 — 中度偏离，建议关注', red: '🔴 危险 — 建议就医',
  }

  const dirCards = r ? [
    ['🧬 高尿酸/痛风', r.uric_acid], ['🩸 代谢综合征', r.metabolic],
    ['🫁 NAFLD 脂肪肝', r.nafld], ['🩸 缺铁性贫血', r.iron_deficiency],
    ['🫄 胃肠问题', r.gi_issues], ['🧠 心理健康', r.mental_health],
    ['🌫️ 脑雾/认知', r.brain_fog], ['🏃 运动表现', { risk_level: r.sports.vo2max_level === '偏低' ? 'yellow' : 'green', risk_score: 100 - r.sports.vo2max * 2, signals: r.sports.recovery }],
  ] : []

  const tabs = [
    { key: 'radar', label: '📊 雷达图' },
    { key: 'uric', label: '🧬 尿酸' },
    { key: 'thresholds', label: '📡 阈值' },
    { key: 'diet', label: '🍖 饮食' },
    { key: 'emotion', label: '😊 情绪' },
  ]

  return (
    <div>
      {/* Overall Badge */}
      {r && (
        <div className="text-center mb-6">
          <div className={`inline-block px-8 py-3 rounded-xl text-2xl font-bold ${
            r.overall_level === 'red' ? 'bg-red-100 text-red-700 border-2 border-red-400' :
            r.overall_level === 'orange' ? 'bg-orange-100 text-orange-700 border-2 border-orange-400' :
            r.overall_level === 'yellow' ? 'bg-yellow-100 text-yellow-700 border-2 border-yellow-400' :
            'bg-green-100 text-green-700 border-2 border-green-400'
          }`}>
            {WARN_LABELS[r.overall_level] || '🟢 健康'}
          </div>
          <div className="mt-2 text-sm text-gray-500">
            🔴{r.red_count} 🟠{r.orange_count} 🟡{r.yellow_count} | BMI {r.bmi}
          </div>
        </div>
      )}

      {/* Form (collapsible) */}
      <details className="mb-4 bg-white rounded-xl shadow p-4">
        <summary className="font-bold cursor-pointer text-lg">
          📋 健康数据输入（点击展开）
          {aggregatedMetrics && Object.keys(aggregatedMetrics).length > 0 && (
            <span className="ml-2 text-xs text-blue-500 font-normal">
              📡 已从 Apple Watch 导入数据自动填充
            </span>
          )}
        </summary>
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3 mt-3">
          {Object.entries(form).filter(([k]) => !['transcript','hydration_ok','breakfast_protein','sex'].includes(k)).map(([k, v]) => (
            <div key={k}>
              <label className="text-xs text-gray-500 block">{k.replace(/_/g, ' ')}</label>
              <input className="w-full border rounded px-2 py-1 text-sm" value={v}
                onChange={e => update(k, e.target.value)} />
            </div>
          ))}
          <div className="col-span-full">
            <label className="text-xs text-gray-500 block">口述文本</label>
            <textarea className="w-full border rounded px-2 py-1 text-sm" rows={2} value={form.transcript}
              onChange={e => update('transcript', e.target.value)} />
          </div>
        </div>
        <button onClick={runAnalysis} disabled={loading}
          className="mt-3 w-full bg-blue-600 text-white font-bold py-3 rounded-xl hover:bg-blue-700 disabled:opacity-50 text-lg">
          {loading ? '⏳ 分析中...' : '🔍 开始分析'}
        </button>
      </details>

      {loading && <div className="text-center py-12"><div className="animate-spin text-4xl">⏳</div><p>分析中...</p></div>}

      {r && !loading && (
        <>
          {/* Tabs */}
          <div className="flex gap-2 mb-4 flex-wrap">
            {tabs.map(t => (
              <button key={t.key} onClick={() => setActiveTab(t.key)}
                className={`px-4 py-2 rounded-lg text-sm font-medium transition ${activeTab === t.key ? 'bg-blue-600 text-white' : 'bg-white hover:bg-gray-100'}`}>
                {t.label}
              </button>
            ))}
          </div>

          {/* Tab Content */}
          {activeTab === 'radar' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="bg-white rounded-xl shadow p-4"><RadarChart data={radarData} /></div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 content-start">
                {dirCards.map(([name, res]) => {
                  const cls = (res as {risk_level: string}).risk_level === 'red' ? 'border-red-400 bg-red-50' :
                    (res as {risk_level: string}).risk_level === 'orange' ? 'border-orange-400 bg-orange-50' :
                    (res as {risk_level: string}).risk_level === 'yellow' ? 'border-yellow-400 bg-yellow-50' : 'border-green-400 bg-green-50'
                  const items = (res as {risk_items?: string[], risk_factors?: string[], signals?: string[]}).risk_items ||
                    (res as {risk_items?: string[], risk_factors?: string[], signals?: string[]}).risk_factors ||
                    (res as {risk_items?: string[], risk_factors?: string[], signals?: string[]}).signals || []
                  return (
                    <div key={name as string} className={`border-l-4 rounded-lg p-3 ${cls}`}>
                      <div className="font-semibold text-sm">{name as string}</div>
                      <div className="text-xs text-gray-600">{items.slice(0, 2).join(' | ')}</div>
                    </div>
                  )
                })}
              </div>
            </div>
          )}

          {activeTab === 'uric' && (
            <div className="bg-white rounded-xl shadow p-6">
              <h3 className="text-xl font-bold mb-3">🧬 高尿酸/痛风风险评估</h3>
              <p><strong>风险评分:</strong> {r.uric_acid.risk_score}/100 | <strong>等级:</strong> {r.uric_acid.risk_level}</p>
              <p><strong>估计尿酸范围:</strong> {r.uric_acid.estimated_ua_range}</p>
              <div className="grid grid-cols-2 gap-4 mt-3">
                <div><strong>⚠️ 风险因素:</strong><ul className="list-disc pl-5 text-sm">{r.uric_acid.risk_factors?.map((f,i) => <li key={i}>{f}</li>)}</ul></div>
                <div><strong>✅ 保护因素:</strong><ul className="list-disc pl-5 text-sm">{r.uric_acid.protective_factors?.map((f,i) => <li key={i}>{f}</li>)}</ul></div>
              </div>
            </div>
          )}

          {activeTab === 'thresholds' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {r.threshold_results.map((tr, i) => <MetricCard key={i} r={tr} />)}
            </div>
          )}

          {activeTab === 'diet' && (
            <div className="bg-white rounded-xl shadow p-6">
              <h3 className="text-xl font-bold mb-3">🍖 饮食嘌呤分析</h3>
              <p><strong>嘌呤风险:</strong> {r.diet.total_risk} | <strong>保护:</strong> {r.diet.total_protect} | <strong>净得分:</strong> {r.diet.net_score}</p>
              <div className="mt-3"><strong>⚠️ 高风险食物:</strong>
                <div className="flex flex-wrap gap-1 mt-1">{r.diet.risk_items.map((item, i) =>
                  <span key={i} className="bg-red-100 text-red-700 px-2 py-0.5 rounded text-xs">{item.food}({item.category}) ×{item.count} +{item.score}</span>
                )}</div>
              </div>
              <div className="mt-3"><strong>✅ 保护食物:</strong>
                <div className="flex flex-wrap gap-1 mt-1">{r.diet.protective_items.map((item, i) =>
                  <span key={i} className="bg-green-100 text-green-700 px-2 py-0.5 rounded text-xs">{item.food}({item.category}) ×{item.count} {item.score}</span>
                )}</div>
              </div>
            </div>
          )}

          {activeTab === 'emotion' && (
            <div className="bg-white rounded-xl shadow p-6">
              <h3 className="text-xl font-bold mb-3">😊 情绪分析</h3>
              <p><strong>综合得分:</strong> {r.emotion.overall_score}</p>
              <div className="flex flex-wrap gap-1 mt-2">
                {r.emotion.emotions.map((e, i) =>
                  <span key={i} className={`px-2 py-0.5 rounded text-xs ${e.score < 0 ? 'bg-red-100 text-red-700' : 'bg-green-100 text-green-700'}`}>
                    {e.type}: {e.score}
                  </span>
                )}
              </div>
              {r.emotion.signals.length > 0 && <div className="mt-3"><strong>🔔 信号:</strong> {r.emotion.signals.join(' | ')}</div>}
            </div>
          )}
        </>
      )}
    </div>
  )
}

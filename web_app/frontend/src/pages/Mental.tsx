import { useHealthStore } from '../stores/healthStore'

const WARN_BADGES: Record<string, { icon: string; label: string; className: string }> = {
  green: { icon: '🟢', label: '正常', className: 'bg-green-100 text-green-700' },
  yellow: { icon: '🟡', label: '关注', className: 'bg-yellow-100 text-yellow-700' },
  orange: { icon: '🟠', label: '预警', className: 'bg-orange-100 text-orange-700' },
  red: { icon: '🔴', label: '危险', className: 'bg-red-100 text-red-700' },
}

export default function Mental() {
  const { analysisResult } = useHealthStore()
  const r = analysisResult

  if (!r) {
    return (
      <div className="text-center py-20 text-gray-400">
        <div className="text-5xl mb-4">🧠</div>
        <p className="text-lg">暂无心理健康数据</p>
        <p className="text-sm mt-1">请在「仪表盘」输入数据并运行分析</p>
      </div>
    )
  }

  const mentalBadge = WARN_BADGES[r.mental_health.risk_level]
  const brainBadge = WARN_BADGES[r.brain_fog.risk_level]
  const emotionScore = r.emotion.overall_score

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      {/* 综合心理健康 */}
      <div className="bg-white rounded-xl shadow p-6">
        <h2 className="text-xl font-bold mb-4">🧠 心理健康综合评估</h2>

        {/* 心理评分 */}
        <div className="grid grid-cols-2 gap-4 mb-6">
          <div className={`text-center p-4 rounded-xl ${mentalBadge.className}`}>
            <div className="text-3xl font-bold">{r.mental_health.risk_score}</div>
            <div className="text-xs mt-1">心理健康分</div>
            <div className="text-xs mt-0.5">{mentalBadge.icon} {mentalBadge.label}</div>
          </div>
          <div className={`text-center p-4 rounded-xl ${brainBadge.className}`}>
            <div className="text-3xl font-bold">{r.brain_fog.risk_score}</div>
            <div className="text-xs mt-1">脑雾/认知分</div>
            <div className="text-xs mt-0.5">{brainBadge.icon} {brainBadge.label}</div>
          </div>
        </div>

        {/* 信号详情 */}
        {r.mental_health.signals && r.mental_health.signals.length > 0 && (
          <div className="mb-4">
            <h3 className="font-semibold text-sm mb-2">⚠️ 心理健康信号</h3>
            <div className="space-y-1">
              {r.mental_health.signals.map((s, i) => (
                <div key={i} className="text-xs bg-red-50 text-red-700 px-3 py-1.5 rounded">
                  {s}
                </div>
              ))}
            </div>
          </div>
        )}

        {r.brain_fog.risk_items && r.brain_fog.risk_items.length > 0 && (
          <div className="mb-4">
            <h3 className="font-semibold text-sm mb-2">🌫️ 脑雾/认知信号</h3>
            <div className="space-y-1">
              {r.brain_fog.risk_items.map((item, i) => (
                <div key={i} className="text-xs bg-orange-50 text-orange-700 px-3 py-1.5 rounded">
                  {item}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* 情绪分析 */}
      <div className="bg-white rounded-xl shadow p-6">
        <h2 className="text-xl font-bold mb-4">😊 情绪状态分析</h2>

        <div className="text-center mb-4">
          <div className={`text-5xl font-bold ${emotionScore > 0 ? 'text-green-600' : emotionScore < -2 ? 'text-red-600' : 'text-yellow-600'}`}>
            {emotionScore > 0 ? '+' : ''}{emotionScore}
          </div>
          <div className="text-sm text-gray-500">情绪综合得分</div>
        </div>

        {r.emotion.emotions.length > 0 ? (
          <div className="space-y-2 mb-4">
            {r.emotion.emotions.map((e, i) => (
              <div key={i} className={`flex items-center justify-between px-3 py-2 rounded-lg text-sm ${
                e.score < 0 ? 'bg-red-50' : 'bg-green-50'
              }`}>
                <div>
                  <span className="font-medium">{e.type}</span>
                  <span className="text-gray-500 text-xs ml-2">关键词: {e.keyword}</span>
                </div>
                <span className={`font-bold ${e.score < 0 ? 'text-red-600' : 'text-green-600'}`}>
                  {e.score}
                </span>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-gray-400 text-sm mb-4">未检测到情绪关键词。在每日记录中描述情绪状态即可自动分析。</p>
        )}

        {r.emotion.signals.length > 0 && (
          <div>
            <h3 className="font-semibold text-sm mb-2">🔔 生活事件信号</h3>
            <div className="flex flex-wrap gap-1">
              {r.emotion.signals.map((s, i) => (
                <span key={i} className="bg-blue-100 text-blue-700 px-2 py-1 rounded text-xs">
                  {s}
                </span>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* 关键机制说明 */}
      <div className="bg-white rounded-xl shadow p-6 lg:col-span-2">
        <h2 className="text-xl font-bold mb-4">🔬 手表数据 ↔ 心理健康机制</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-sm">
          <div className="p-3 bg-purple-50 rounded-lg border-l-4 border-purple-400">
            <div className="font-semibold">HRV 持续下降</div>
            <div className="text-xs text-gray-600 mt-1">
              最核心的慢性压力/Burnout 信号。HPA 轴失调的经典自主神经表现。
              连续 7 天低于基线 + 静息心率上升 = 职业倦怠高风险。
            </div>
          </div>
          <div className="p-3 bg-indigo-50 rounded-lg border-l-4 border-indigo-400">
            <div className="font-semibold">睡眠 {'<'}6h + HRV 波动</div>
            <div className="text-xs text-gray-600 mt-1">
              睡眠剥夺 → 杏仁核对负面刺激反应增强 60%。
              连续高 GI 餐 + 睡眠不足 + HRV 波动异常 → 当天情绪不稳定高风险。
            </div>
          </div>
          <div className="p-3 bg-blue-50 rounded-lg border-l-4 border-blue-400">
            <div className="font-semibold">深睡 {'<'}15% + DHA 不足</div>
            <div className="text-xs text-gray-600 mt-1">
              深度睡眠是脑部清理 β-淀粉样蛋白的关键期。
              DHA {'<'}250mg/天 + 水合不足 + B族维生素缺口 → 次日脑雾概率上升。
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

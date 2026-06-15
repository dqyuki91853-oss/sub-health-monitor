import { useHealthStore } from '../stores/healthStore'

export default function Sleep() {
  const { analysisResult } = useHealthStore()
  const r = analysisResult

  if (!r) {
    return (
      <div className="text-center py-20 text-gray-400">
        <div className="text-5xl mb-4">😴</div>
        <p className="text-lg">暂无睡眠数据</p>
        <p className="text-sm mt-1">请在「仪表盘」输入睡眠数据并运行分析</p>
      </div>
    )
  }

  // 从 threshold_results 中提取睡眠相关指标
  const sleepMetrics = r.threshold_results.filter(tr =>
    ['总睡眠时间', '深睡比例', '睡眠效率', 'REM 比例'].includes(tr.metric)
  )

  const sleepHours = r.sleep_hours || 7.5
  const sleepStatus = sleepHours < 6 ? 'red' : sleepHours > 9 ? 'orange' : sleepHours < 7 ? 'yellow' : 'green'

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      {/* 睡眠概览 */}
      <div className="bg-white rounded-xl shadow p-6">
        <h2 className="text-xl font-bold mb-4">😴 睡眠概览</h2>

        <div className="text-center mb-6">
          <div className={`inline-block text-6xl font-bold ${
            sleepStatus === 'red' ? 'text-red-600' :
            sleepStatus === 'orange' ? 'text-orange-600' :
            sleepStatus === 'yellow' ? 'text-yellow-600' : 'text-green-600'
          }`}>
            {sleepHours}
          </div>
          <div className="text-sm text-gray-500">小时</div>
          <div className={`inline-block mt-2 px-3 py-1 rounded-full text-xs font-medium ${
            sleepStatus === 'red' ? 'bg-red-100 text-red-700' :
            sleepStatus === 'orange' ? 'bg-orange-100 text-orange-700' :
            sleepStatus === 'yellow' ? 'bg-yellow-100 text-yellow-700' :
            'bg-green-100 text-green-700'
          }`}>
            {sleepStatus === 'red' ? '⚠️ 严重不足 (<6h)' :
             sleepStatus === 'orange' ? '⚠️ 过长 (>9h)' :
             sleepStatus === 'yellow' ? '📊 略不足 (<7h)' : '✅ 正常 (7-8h)'}
          </div>
        </div>

        {/* 睡眠阈值参考 */}
        <div className="space-y-2">
          <div className="flex justify-between text-xs">
            <span>🔴 危险区</span>
            <span className="text-red-600">&lt;6h 或 &gt;9h（U 形死亡率）</span>
          </div>
          <div className="flex justify-between text-xs">
            <span>🟢 最佳区间</span>
            <span className="text-green-600">7-8h（最低全因死亡率）</span>
          </div>
          <div className="flex justify-between text-xs">
            <span>💡 来源</span>
            <span className="text-gray-400">多个大型荟萃分析（Cappuccio 2010, Yin 2017）</span>
          </div>
        </div>
      </div>

      {/* 睡眠质量指标 */}
      <div className="bg-white rounded-xl shadow p-6">
        <h2 className="text-xl font-bold mb-4">📊 睡眠质量指标</h2>

        {sleepMetrics.length > 0 ? (
          <div className="space-y-3">
            {sleepMetrics.map((m, i) => (
              <div key={i} className={`border-l-4 rounded-lg p-3 ${
                m.status === 'red' ? 'border-l-red-500 bg-red-50' :
                m.status === 'orange' ? 'border-l-orange-500 bg-orange-50' :
                m.status === 'yellow' ? 'border-l-yellow-500 bg-yellow-50' :
                'border-l-green-500 bg-green-50'
              }`}>
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-sm">{m.metric}</span>
                  {m.aw_note && <span className="text-xs text-amber-600 italic">⚠️ AW 局限</span>}
                </div>
                <div className="text-xl font-bold mt-1">
                  {m.value} <span className="text-sm font-normal text-gray-500">{m.unit}</span>
                </div>
                <div className="text-xs text-gray-500 mt-1">{m.detail}</div>
                {m.risk && <div className="text-xs text-red-600 mt-0.5">{m.risk}</div>}
                {m.evidence && <div className="text-xs text-gray-400 mt-0.5">{m.evidence}</div>}
              </div>
            ))}
          </div>
        ) : (
          <p className="text-gray-400 text-sm">暂无睡眠分期数据，请在仪表盘输入 deep_sleep_pct 等参数</p>
        )}
      </div>

      {/* AW 睡眠精度说明 */}
      <div className="bg-white rounded-xl shadow p-6 lg:col-span-2">
        <h2 className="text-xl font-bold mb-4">⚠️ Apple Watch 睡眠精度局限</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="p-3 bg-amber-50 rounded-lg border-l-4 border-amber-400">
            <div className="font-semibold text-sm">深睡低估约 43 分钟</div>
            <div className="text-xs text-gray-600 mt-1">
              Harvard 2024 头对头研究：Apple Watch S8 vs. PSG（多导睡眠监测）。
              同1晚睡眠，AW 深睡值可能比真实 PSG 值低约 4-5 个百分点。
            </div>
            <div className="text-xs text-amber-700 mt-1 font-medium">推荐：追踪个人化月度/季度变化趋势，而非与人口正常范围比对</div>
          </div>
          <div className="p-3 bg-amber-50 rounded-lg border-l-4 border-amber-400">
            <div className="font-semibold text-sm">浅睡高估约 45 分钟</div>
            <div className="text-xs text-gray-600 mt-1">
              AW 在区分 N2（浅睡）和 N3（深睡）时误差最大，为三款主流可穿戴设备中分期误差最大的。
            </div>
          </div>
          <div className="p-3 bg-green-50 rounded-lg border-l-4 border-green-400">
            <div className="font-semibold text-sm">睡眠/觉醒判断准确</div>
            <div className="text-xs text-gray-600 mt-1">
              灵敏度 ≥95%，判断「是否睡着」与 PSG 无显著差异。睡眠总时长和睡眠效率相对可靠。
            </div>
          </div>
          <div className="p-3 bg-amber-50 rounded-lg border-l-4 border-amber-400">
            <div className="font-semibold text-sm">REM 分期中等准确</div>
            <div className="text-xs text-gray-600 mt-1">
              REM 分期精度介于深睡和觉醒之间，适合趋势观察但不适合单日精确判断。
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

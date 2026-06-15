import { useHealthStore } from '../stores/healthStore'
import MetricCard from '../components/MetricCard'

export default function Heart() {
  const { analysisResult } = useHealthStore()
  const r = analysisResult

  if (!r) {
    return (
      <div className="text-center py-20 text-gray-400">
        <div className="text-5xl mb-4">🫀</div>
        <p className="text-lg">暂无心脏健康数据</p>
        <p className="text-sm mt-1">请在「仪表盘」输入数据并运行分析</p>
      </div>
    )
  }

  const heartMetrics = r.threshold_results.filter(tr =>
    ['静息心率', 'HRV (SDNN)', '心率恢复 1min', 'ECG 房颤'].includes(tr.metric)
  )

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      {/* 心脏指标卡片 */}
      <div className="space-y-3">
        <h2 className="text-xl font-bold">🫀 心血管健康指标</h2>
        {heartMetrics.length > 0 ? (
          heartMetrics.map((m, i) => <MetricCard key={i} r={m} />)
        ) : (
          <MetricCard r={{
            reliability: 'green', metric: '静息心率', unit: 'bpm', normal: '60-80',
            value: 70, status: 'normal', color: 'green', detail: '70 bpm 正常',
            risk: '', evidence: '', aw_note: ''
          }} />
        )}
      </div>

      {/* 风险说明 */}
      <div className="space-y-4">
        <div className="bg-white rounded-xl shadow p-6">
          <h3 className="font-bold text-lg mb-3">📐 关键阈值参考</h3>
          <div className="space-y-3 text-sm">
            <div className="p-3 bg-red-50 rounded-lg border-l-4 border-red-400">
              <div className="font-medium">🔴 静息心率 {'>'}80 bpm（持续）</div>
              <div className="text-xs text-gray-600 mt-1">
                全因死亡风险显著升高 HR 1.43（95% CI 1.25-1.63 vs. {'<'}65 bpm）
              </div>
              <div className="text-xs text-gray-400 mt-0.5">🏥 Gothenburg 21年随访队列（n=1,798）</div>
            </div>
            <div className="p-3 bg-red-50 rounded-lg border-l-4 border-red-400">
              <div className="font-medium">🔴 1 分钟 HRR {'<'}12 bpm</div>
              <div className="text-xs text-gray-600 mt-1">
                全因死亡风险约 4 倍（Cole 1999 NEJM n=2,428）
              </div>
              <div className="text-xs text-gray-400 mt-0.5">🏥 Shetler 2001 JACC（n=2,193）复现</div>
            </div>
            <div className="p-3 bg-orange-50 rounded-lg border-l-4 border-orange-400">
              <div className="font-medium">🟠 24h SDNN {'<'}50 ms</div>
              <div className="text-xs text-gray-600 mt-1">
                心血管高危 — MI 后死亡风险约 5 倍
              </div>
              <div className="text-xs text-gray-400 mt-0.5">🏥 Task Force 1996，2024 心衰 Meta ES=1.75</div>
            </div>
            <div className="p-3 bg-yellow-50 rounded-lg border-l-4 border-yellow-400">
              <div className="font-medium">⚠️ AW HRV 重要说明</div>
              <div className="text-xs text-gray-600 mt-1">
                AW 存储的是短时程 SDNN（非 24 小时），来自 PPG（本质为 PRV 而非真正心电 HRV）。
                以上 24h SDNN 阈值不能直接除以 3 换算为短时程值。
              </div>
              <div className="text-xs text-amber-700 mt-1 font-medium">
                推荐使用方向性（升高/降低趋势）和个人化基线（主体内纵向比较）替代固定数字阈值
              </div>
            </div>
          </div>
        </div>

        {/* 心率恢复说明 */}
        <div className="bg-white rounded-xl shadow p-6">
          <h3 className="font-bold text-lg mb-3">🏃 心率恢复（Cardio Recovery）说明</h3>
          <div className="text-sm text-gray-600 space-y-2">
            <p>以上阈值来自标准化临床分级运动试验（Bruce 跑台/踏车，有标准缓和期，2 分钟手动节律带 ECG）。</p>
            <p>Apple Watch 的 Cardio Recovery 是运动结束后被动自动测量、运动强度和缓和期未标准化，与临床 HRR <strong>不可直接换算</strong>。</p>
            <p className="text-green-700">推荐：个人基线纵向比较（看看自己的恢复值是否在逐步提升 / 下降）更合理。</p>
          </div>
        </div>
      </div>
    </div>
  )
}

import { useHealthStore } from '../stores/healthStore'

const LEVEL_COLORS: Record<string, string> = {
  red: 'border-red-400 bg-red-50', orange: 'border-orange-400 bg-orange-50',
  yellow: 'border-yellow-400 bg-yellow-50', green: 'border-green-400 bg-green-50',
}
const LEVEL_ICON: Record<string, string> = { red: '🔴', orange: '🟠', yellow: '🟡', green: '🟢' }

export default function Alerts() {
  const { alerts, clearAlerts, analysisResult } = useHealthStore()

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      <div className="bg-white rounded-xl shadow p-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-xl font-bold">🚨 预警中心</h2>
          <button onClick={clearAlerts} className="text-sm text-gray-500 hover:text-red-500">清空全部</button>
        </div>

        {alerts.length === 0 && !analysisResult ? (
          <p className="text-gray-400 text-sm">暂无预警，请在仪表盘运行分析</p>
        ) : (
          <div className="space-y-2 max-h-[600px] overflow-y-auto">
            {alerts.length === 0 && analysisResult && (
              <p className="text-green-600 text-sm">✅ 当前无红色/橙色预警</p>
            )}
            {[...alerts].reverse().map((a, i) => (
              <div key={i} className={`border-l-4 rounded-lg p-3 ${LEVEL_COLORS[a.level]}`}>
                <div className="flex items-center gap-2">
                  <span className="text-lg">{LEVEL_ICON[a.level]}</span>
                  <span className="font-semibold text-sm">{a.direction}</span>
                  <span className="text-xs text-gray-400">{a.date}</span>
                </div>
                <div className="text-xs text-gray-600 mt-1">{a.detail}</div>
              </div>
            ))}
          </div>
        )}
      </div>

      {analysisResult && (
        <div className="bg-white rounded-xl shadow p-6">
          <h2 className="text-xl font-bold mb-4">📊 当前评估详情</h2>
          <div className="space-y-3 text-sm">
            <div className="flex justify-between"><span>综合等级</span><span className={`font-bold text-lg ${analysisResult.overall_level === 'red' ? 'text-red-600' : analysisResult.overall_level === 'orange' ? 'text-orange-600' : analysisResult.overall_level === 'yellow' ? 'text-yellow-600' : 'text-green-600'}`}>{LEVEL_ICON[analysisResult.overall_level]} {analysisResult.overall_level}</span></div>
            <div className="flex justify-between"><span>🔴 红色预警</span><span className="font-bold">{analysisResult.red_count}</span></div>
            <div className="flex justify-between"><span>🟠 橙色预警</span><span className="font-bold">{analysisResult.orange_count}</span></div>
            <div className="flex justify-between"><span>🟡 黄色关注</span><span className="font-bold">{analysisResult.yellow_count}</span></div>
            <div className="flex justify-between"><span>BMI</span><span>{analysisResult.bmi}</span></div>
          </div>

          {analysisResult.all_warnings.length > 0 && (
            <div className="mt-4">
              <h3 className="font-bold mb-2">全部预警项</h3>
              {analysisResult.all_warnings.map((w, i) => (
                <div key={i} className={`inline-block px-2 py-1 rounded text-xs mr-1 mb-1 ${LEVEL_COLORS[w[0]]}`}>
                  {LEVEL_ICON[w[0]]} {w[1]}: {w[2]}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

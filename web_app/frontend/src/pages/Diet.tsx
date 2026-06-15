import { useState, useMemo, useRef, useEffect } from 'react'
import { useHealthStore } from '../stores/healthStore'
import * as echarts from 'echarts'

// 获取过去 N 天的日期数组（YYYY-MM-DD）
function getLastNDays(n: number): string[] {
  const days: string[] = []
  const now = new Date()
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(now)
    d.setDate(d.getDate() - i)
    days.push(d.toISOString().slice(0, 10))
  }
  return days
}

// 获取 ISO 周标识 (YYYY-Www)
function getISOWeekLabel(dateStr: string): string {
  const d = new Date(dateStr)
  const dayNum = d.getUTCDay() || 7
  d.setUTCDate(d.getUTCDate() + 4 - dayNum)
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1))
  const weekNo = Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7)
  return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`
}

// 从周标识中提取简短标签 ("W23")
function shortWeekLabel(isoWeek: string): string {
  const parts = isoWeek.split('-W')
  return `W${parts[1]}`
}

// 时间格式化组件 —— 过去N天+周趋势
function WeeklyTrendChart({ voiceLogs }: { voiceLogs: { date: string; dietResult?: unknown }[] }) {
  const chartRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!chartRef.current) return
    const days = getLastNDays(14) // 取14天展示

    // 按天聚合嘌呤净分
    const dailyScores = days.map(day => {
      const dayLogs = voiceLogs.filter(l => l.date === day)
      if (dayLogs.length === 0) return null
      const scores = dayLogs
        .map(l => (l.dietResult as any)?.net_score)
        .filter((s: unknown): s is number => s !== undefined && s !== null)
      return scores.length > 0 ? Math.round(scores.reduce((a: number, b: number) => a + b, 0) / scores.length * 10) / 10 : null
    })

    const riskScores = days.map(day => {
      const dayLogs = voiceLogs.filter(l => l.date === day)
      if (dayLogs.length === 0) return null
      const scores = dayLogs
        .map(l => (l.dietResult as any)?.total_risk)
        .filter((s: unknown): s is number => s !== undefined && s !== null)
      return scores.length > 0 ? Math.round(scores.reduce((a: number, b: number) => a + b, 0) / scores.length * 10) / 10 : null
    })

    const chart = echarts.init(chartRef.current)
    chart.setOption({
      tooltip: { trigger: 'axis', formatter: (params: any) => {
        const d = params[0]?.axisValue || ''
        let html = `<strong>${d}</strong><br/>`
        params.forEach((p: any) => {
          if (p.value !== null && p.value !== undefined) {
            html += `${p.marker} ${p.seriesName}: ${p.value}<br/>`
          }
        })
        return html
      }},
      legend: { data: ['嘌呤净分', '风险分'], bottom: 0, textStyle: { fontSize: 11 } },
      grid: { top: 15, right: 15, bottom: 35, left: 40 },
      xAxis: {
        type: 'category',
        data: days.map(d => d.slice(5)), // MM-DD
        axisLabel: { fontSize: 10, rotate: 45 },
      },
      yAxis: {
        type: 'value',
        axisLabel: { fontSize: 10 },
        splitLine: { lineStyle: { color: '#f0f0f0' } },
      },
      series: [
        {
          name: '嘌呤净分',
          type: 'bar',
          data: dailyScores,
          itemStyle: {
            color: (params: any) => {
              const v = params.value
              if (v === null || v === undefined) return '#e0e0e0'
              if (v >= 5) return '#ef4444'
              if (v > 0) return '#f97316'
              return '#22c55e'
            },
            borderRadius: [4, 4, 0, 0],
          },
          emphasis: { itemStyle: { color: '#6366f1' } },
        },
        {
          name: '风险分',
          type: 'line',
          data: riskScores,
          lineStyle: { color: '#f59e0b', width: 2, type: 'dashed' },
          itemStyle: { color: '#f59e0b' },
          symbol: 'circle',
          symbolSize: 5,
        },
      ],
    })

    const handleResize = () => chart.resize()
    window.addEventListener('resize', handleResize)
    return () => {
      window.removeEventListener('resize', handleResize)
      chart.dispose()
    }
  }, [voiceLogs])

  return <div ref={chartRef} style={{ height: 280 }} />
}

// 月度周趋势图表
function MonthlyTrendChart({ voiceLogs }: { voiceLogs: { date: string; dietResult?: unknown }[] }) {
  const chartRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!chartRef.current) return
    // 取过去 8 周
    const now = new Date()
    const weeks: { iso: string; label: string; start: string; end: string }[] = []
    for (let i = 7; i >= 0; i--) {
      const d = new Date(now)
      d.setDate(d.getDate() - i * 7)
      const iso = getISOWeekLabel(d.toISOString().slice(0, 10))
      if (!weeks.find(w => w.iso === iso)) {
        weeks.push({ iso, label: shortWeekLabel(iso), start: '', end: '' })
      }
    }

    // 按周聚合
    const weeklyData = weeks.map(w => {
      const logsInWeek = voiceLogs.filter(l => {
        const lIso = getISOWeekLabel(l.date)
        return lIso === w.iso
      })
      const netScores = logsInWeek
        .map(l => (l.dietResult as any)?.net_score)
        .filter((s: unknown): s is number => s !== undefined && s !== null)
      const avgScore = netScores.length > 0
        ? Math.round(netScores.reduce((a: number, b: number) => a + b, 0) / netScores.length * 10) / 10
        : null
      const recordCount = logsInWeek.length
      return { label: w.label, avgScore, recordCount }
    })

    const chart = echarts.init(chartRef.current)
    chart.setOption({
      tooltip: {
        trigger: 'axis',
        formatter: (params: any) => {
          const label = params[0]?.axisValue || ''
          let html = `<strong>${label}</strong><br/>`
          params.forEach((p: any) => {
            if (p.value !== null && p.value !== undefined) {
              html += `${p.marker} ${p.seriesName}: ${p.value}<br/>`
            }
          })
          return html
        },
      },
      legend: { data: ['周均嘌呤净分', '记录条数'], bottom: 0, textStyle: { fontSize: 11 } },
      grid: { top: 15, right: 40, bottom: 35, left: 40 },
      xAxis: {
        type: 'category',
        data: weeklyData.map(d => d.label),
        axisLabel: { fontSize: 11 },
      },
      yAxis: [
        {
          type: 'value',
          name: '净分',
          nameTextStyle: { fontSize: 10 },
          axisLabel: { fontSize: 10 },
          splitLine: { lineStyle: { color: '#f0f0f0' } },
        },
        {
          type: 'value',
          name: '条数',
          nameTextStyle: { fontSize: 10 },
          axisLabel: { fontSize: 10 },
          splitLine: { show: false },
        },
      ],
      series: [
        {
          name: '周均嘌呤净分',
          type: 'line',
          data: weeklyData.map(d => d.avgScore),
          smooth: true,
          lineStyle: { color: '#6366f1', width: 3 },
          itemStyle: { color: '#6366f1' },
          symbol: 'circle',
          symbolSize: 8,
          areaStyle: {
            color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
              { offset: 0, color: 'rgba(99,102,241,0.25)' },
              { offset: 1, color: 'rgba(99,102,241,0.02)' },
            ]),
          },
          markLine: {
            silent: true,
            data: [
              { yAxis: 5, label: { formatter: '⚠️ 警戒', fontSize: 10, color: '#ef4444' }, lineStyle: { color: '#ef4444', type: 'dashed' } },
              { yAxis: 0, label: { formatter: '基线', fontSize: 10, color: '#9ca3af' }, lineStyle: { color: '#d1d5db', type: 'dashed' } },
            ],
          },
        },
        {
          name: '记录条数',
          type: 'bar',
          yAxisIndex: 1,
          data: weeklyData.map(d => d.recordCount),
          itemStyle: { color: '#93c5fd', borderRadius: [4, 4, 0, 0] },
          barMaxWidth: 20,
        },
      ],
    })

    const handleResize = () => chart.resize()
    window.addEventListener('resize', handleResize)
    return () => {
      window.removeEventListener('resize', handleResize)
      chart.dispose()
    }
  }, [voiceLogs])

  return <div ref={chartRef} style={{ height: 280 }} />
}

// 食物类别分布饼图
function CategoryPieChart({ voiceLogs }: { voiceLogs: { date: string; dietResult?: unknown }[] }) {
  const chartRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!chartRef.current) return

    // 统计所有饮食记录中的食物类别
    const categoryCount: Record<string, number> = {}
    voiceLogs.forEach(l => {
      const riskItems = (l.dietResult as any)?.risk_items || []
      const protectiveItems = (l.dietResult as any)?.protective_items || []
      ;[...riskItems, ...protectiveItems].forEach((item: any) => {
        const cat = item.category || '其他'
        categoryCount[cat] = (categoryCount[cat] || 0) + (item.count || 1)
      })
    })

    const data = Object.entries(categoryCount)
      .filter(([, count]) => count > 0)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([name, value]) => ({ name, value }))

    if (data.length === 0) return

    const chart = echarts.init(chartRef.current)
    chart.setOption({
      tooltip: { trigger: 'item', formatter: '{b}: {c} 次 ({d}%)' },
      legend: { orient: 'vertical', right: 5, top: 'center', textStyle: { fontSize: 10 }, itemWidth: 10, itemHeight: 10 },
      series: [{
        type: 'pie',
        radius: ['45%', '75%'],
        center: ['35%', '50%'],
        avoidLabelOverlap: false,
        itemStyle: { borderRadius: 4, borderColor: '#fff', borderWidth: 2 },
        label: { show: false },
        emphasis: { label: { show: true, fontWeight: 'bold' } },
        data,
      }],
    })

    const handleResize = () => chart.resize()
    window.addEventListener('resize', handleResize)
    return () => {
      window.removeEventListener('resize', handleResize)
      chart.dispose()
    }
  }, [voiceLogs])

  return <div ref={chartRef} style={{ height: 240 }} />
}

export default function Diet() {
  const { analysisResult, voiceLogs, removeVoiceLog } = useHealthStore()
  const r = analysisResult

  // 日期筛选状态
  const [filterMode, setFilterMode] = useState<'all' | 'day'>('all')
  const [selectedDate, setSelectedDate] = useState('')

  // 可用的日期列表（从 voiceLogs 中提取）
  const availableDates = useMemo(() => {
    const dates = new Set(voiceLogs.map(l => l.date))
    return [...dates].sort().reverse()
  }, [voiceLogs])

  // 过滤后的记录
  const filteredLogs = useMemo(() => {
    let logs = [...voiceLogs].reverse()
    if (filterMode === 'day' && selectedDate) {
      logs = logs.filter(l => l.date === selectedDate)
    }
    return logs
  }, [voiceLogs, filterMode, selectedDate])

  // 用于图表的记录（取过去30天）
  const chartLogs = useMemo(() => {
    const now = new Date()
    const cutoff = new Date(now)
    cutoff.setDate(cutoff.getDate() - 30)
    const cutoffStr = cutoff.toISOString().slice(0, 10)
    return voiceLogs.filter(l => l.date >= cutoffStr)
  }, [voiceLogs])

  if (!r) {
    return (
      <div className="text-center py-20 text-gray-400">
        <div className="text-5xl mb-4">🍖</div>
        <p className="text-lg">暂无饮食数据</p>
        <p className="text-sm mt-1">请先在「每日记录」中录入饮食，或在「仪表盘」运行分析</p>
      </div>
    )
  }

  const handleDelete = (id: string) => {
    if (confirm('确定删除该条饮食记录吗？此操作不可恢复。')) {
      removeVoiceLog(id)
    }
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      {/* 嘌呤分析 */}
      <div className="bg-white rounded-xl shadow p-6">
        <h2 className="text-xl font-bold mb-4">🍖 嘌呤摄入分析</h2>
        <div className="grid grid-cols-3 gap-3 mb-4">
          <div className="text-center p-3 bg-red-50 rounded-lg">
            <div className="text-2xl font-bold text-red-600">{r.diet.total_risk}</div>
            <div className="text-xs text-gray-500">风险分值</div>
          </div>
          <div className="text-center p-3 bg-green-50 rounded-lg">
            <div className="text-2xl font-bold text-green-600">{Math.abs(r.diet.total_protect)}</div>
            <div className="text-xs text-gray-500">保护分值</div>
          </div>
          <div className="text-center p-3 bg-blue-50 rounded-lg">
            <div className={`text-2xl font-bold ${r.diet.net_score > 5 ? 'text-red-600' : r.diet.net_score > 0 ? 'text-orange-600' : 'text-green-600'}`}>
              {r.diet.net_score}
            </div>
            <div className="text-xs text-gray-500">净得分</div>
          </div>
        </div>

        {/* 高风险食物 */}
        {r.diet.risk_items.length > 0 && (
          <div className="mb-4">
            <h3 className="font-semibold text-sm mb-2 text-red-700">⚠️ 高嘌呤 / 高风险食物</h3>
            <div className="space-y-2">
              {r.diet.risk_items.map((item, i) => (
                <div key={i} className="flex items-center justify-between bg-red-50 rounded-lg p-2 text-sm">
                  <div>
                    <span className="font-medium">{item.food}</span>
                    <span className="text-gray-500 ml-2 text-xs">({item.category})</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-xs text-gray-400">×{item.count}</span>
                    <span className="font-bold text-red-600">+{item.score}</span>
                    {item.or_gout && <span className="text-xs text-gray-400">OR {item.or_gout}</span>}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 保护性食物 */}
        {r.diet.protective_items.length > 0 && (
          <div>
            <h3 className="font-semibold text-sm mb-2 text-green-700">✅ 保护性食物</h3>
            <div className="space-y-2">
              {r.diet.protective_items.map((item, i) => (
                <div key={i} className="flex items-center justify-between bg-green-50 rounded-lg p-2 text-sm">
                  <div>
                    <span className="font-medium">{item.food}</span>
                    <span className="text-gray-500 ml-2 text-xs">({item.category})</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-xs text-gray-400">×{item.count}</span>
                    <span className="font-bold text-green-600">{item.score}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* 饮食模式分析 */}
      <div className="bg-white rounded-xl shadow p-6">
        <h2 className="text-xl font-bold mb-4">📊 饮食模式分析</h2>

        {/* 亚健康风险关联 */}
        <div className="space-y-3">
          <div className="p-3 bg-orange-50 rounded-lg border-l-4 border-orange-400">
            <div className="font-semibold text-sm">🧬 高尿酸/痛风风险</div>
            <div className="text-xs text-gray-600 mt-1">
              风险等级: <span className="font-bold text-orange-600">{r.uric_acid.risk_level}</span>
              {r.uric_acid.estimated_ua_range && <span> | 估计尿酸: {r.uric_acid.estimated_ua_range}</span>}
            </div>
          </div>

          <div className="p-3 bg-yellow-50 rounded-lg border-l-4 border-yellow-400">
            <div className="font-semibold text-sm">🩸 代谢综合征</div>
            <div className="text-xs text-gray-600 mt-1">
              风险等级: <span className="font-bold text-yellow-600">{r.metabolic.risk_level}</span>
              {r.metabolic.risk_items?.length ? ` | ${r.metabolic.risk_items.join(', ')}` : ''}
            </div>
          </div>

          <div className="p-3 bg-amber-50 rounded-lg border-l-4 border-amber-400">
            <div className="font-semibold text-sm">🫁 NAFLD 脂肪肝</div>
            <div className="text-xs text-gray-600 mt-1">
              风险等级: <span className="font-bold text-amber-600">{r.nafld.risk_level}</span>
              {r.nafld.risk_items?.length ? ` | ${r.nafld.risk_items.join(', ')}` : ''}
            </div>
          </div>
        </div>

        {/* 饮食建议 */}
        <div className="mt-4 p-3 bg-blue-50 rounded-lg">
          <h3 className="font-semibold text-sm mb-2">💡 饮食建议</h3>
          <ul className="text-xs text-gray-700 space-y-1 list-disc pl-4">
            {r.diet.net_score >= 5 && <li>⚠️ 嘌呤摄入偏高，建议减少红肉、海鲜、啤酒</li>}
            {(r.metabolic.risk_level === 'red' || r.metabolic.risk_level === 'orange') && <li>减少精制碳水和添加糖，增加膳食纤维</li>}
            {(r.nafld.risk_level === 'red' || r.nafld.risk_level === 'orange') && <li>减少果糖饮料（奶茶/汽水），控制热量摄入</li>}
            {r.diet.net_score <= 0 && <li>✅ 饮食模式良好，继续保持</li>}
            <li>多吃蔬菜和低脂奶制品有助于降低尿酸</li>
            <li>适量饮用咖啡可能降低痛风风险（OR 0.56）</li>
          </ul>
        </div>
      </div>

      {/* 趋势图表 —— 周趋势 */}
      {chartLogs.length > 0 && (
        <div className="bg-white rounded-xl shadow p-6 lg:col-span-2">
          <h2 className="text-xl font-bold mb-1">📈 每日嘌呤趋势（近14天）</h2>
          <p className="text-xs text-gray-400 mb-3">柱状图为嘌呤净分（红=高风险，绿=安全），虚线为风险分值</p>
          <WeeklyTrendChart voiceLogs={chartLogs} />
        </div>
      )}

      {/* 趋势图表 —— 月趋势 */}
      {chartLogs.length > 0 && (
        <div className="bg-white rounded-xl shadow p-6 lg:col-span-2">
          <h2 className="text-xl font-bold mb-1">📅 周均趋势（近8周）</h2>
          <p className="text-xs text-gray-400 mb-3">折线为每周平均嘌呤净分（含警戒线），浅色柱为每周记录条数</p>
          <MonthlyTrendChart voiceLogs={chartLogs} />
        </div>
      )}

      {/* 食物类别分布 */}
      {chartLogs.length > 0 && (
        <div className="bg-white rounded-xl shadow p-6">
          <h2 className="text-xl font-bold mb-1">🍱 食物类别分布</h2>
          <p className="text-xs text-gray-400 mb-3">近30天各食物类别出现频次</p>
          <CategoryPieChart voiceLogs={chartLogs} />
        </div>
      )}

      {/* 历史记录（带日期筛选和删除） */}
      <div className="bg-white rounded-xl shadow p-6 lg:col-span-2">
        <div className="flex items-center justify-between mb-4 flex-wrap gap-3">
          <h2 className="text-xl font-bold">📝 饮食记录</h2>

          {/* 日期筛选控件 */}
          <div className="flex items-center gap-2 flex-wrap">
            <button
              onClick={() => { setFilterMode('all'); setSelectedDate('') }}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition ${
                filterMode === 'all' ? 'bg-blue-600 text-white' : 'bg-gray-100 hover:bg-gray-200'
              }`}
            >
              全部
            </button>
            <button
              onClick={() => setFilterMode('day')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition ${
                filterMode === 'day' ? 'bg-blue-600 text-white' : 'bg-gray-100 hover:bg-gray-200'
              }`}
            >
              📅 按日期
            </button>

            {filterMode === 'day' && (
              <select
                value={selectedDate}
                onChange={e => setSelectedDate(e.target.value)}
                className="border rounded-lg px-3 py-1.5 text-xs bg-white"
              >
                <option value="">选择日期</option>
                {availableDates.map(d => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </select>
            )}

            <span className="text-xs text-gray-400">
              {filteredLogs.length} 条{filterMode === 'day' && selectedDate ? ` (${selectedDate})` : ''}
            </span>
          </div>
        </div>

        {filteredLogs.length === 0 ? (
          <div className="text-center py-10 text-gray-400">
            <div className="text-4xl mb-2">📭</div>
            <p className="text-sm">{filterMode === 'day' && selectedDate ? `${selectedDate} 暂无记录` : '暂无饮食记录'}</p>
            <p className="text-xs mt-1">在「每日记录」中录入饮食数据后会自动出现在这里</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-[500px] overflow-y-auto">
            {filteredLogs.map((log, i) => (
              <div key={log.id || i} className="border rounded-lg p-3 text-xs group hover:bg-gray-50 transition relative">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-gray-400">{log.date}</span>
                  <button
                    onClick={() => handleDelete(log.id)}
                    className="text-gray-300 hover:text-red-500 hover:bg-red-50 rounded px-1.5 py-0.5 transition opacity-0 group-hover:opacity-100"
                    title="删除该记录"
                  >
                    🗑️
                  </button>
                </div>
                <div className="text-gray-700 line-clamp-2">{log.text}</div>
                {(log.dietResult as any)?.net_score !== undefined && (
                  <div className="flex items-center gap-2 mt-1.5">
                    <span className={`inline-block px-1.5 py-0.5 rounded text-xs font-medium ${
                      (log.dietResult as any).net_score >= 5 ? 'bg-red-100 text-red-700' :
                      (log.dietResult as any).net_score > 0 ? 'bg-yellow-100 text-yellow-700' :
                      'bg-green-100 text-green-700'
                    }`}>
                      嘌呤: {(log.dietResult as any).net_score}
                    </span>
                    {(log.emotionResult as any)?.overall_score !== undefined && (
                      <span className="text-gray-400">
                        情绪: {(log.emotionResult as any).overall_score}
                      </span>
                    )}
                  </div>
                )}
                {/* 食物条目展示 */}
                {(log.dietResult as any)?.risk_items?.length > 0 && (
                  <div className="flex flex-wrap gap-1 mt-1.5">
                    {(log.dietResult as any).risk_items.slice(0, 4).map((item: any, idx: number) => (
                      <span key={idx} className="bg-red-50 text-red-600 px-1.5 py-0.5 rounded text-[10px]">
                        {item.food}
                      </span>
                    ))}
                    {(log.dietResult as any).risk_items.length > 4 && (
                      <span className="text-[10px] text-gray-400">+{(log.dietResult as any).risk_items.length - 4}</span>
                    )}
                  </div>
                )}
                {(log.dietResult as any)?.protective_items?.length > 0 && (
                  <div className="flex flex-wrap gap-1 mt-1">
                    {(log.dietResult as any).protective_items.slice(0, 3).map((item: any, idx: number) => (
                      <span key={idx} className="bg-green-50 text-green-600 px-1.5 py-0.5 rounded text-[10px]">
                        {item.food}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

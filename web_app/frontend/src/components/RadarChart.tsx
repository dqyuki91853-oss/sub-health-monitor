import { useEffect, useRef } from 'react'
import * as echarts from 'echarts'

interface Props { data: { name: string; score: number }[] }

export default function RadarChart({ data }: Props) {
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!ref.current || data.length === 0) return
    const chart = echarts.init(ref.current)
    const indicator = data.map(d => ({ name: d.name, max: 100 }))
    const values = data.map(d => d.score)

    chart.setOption({
      tooltip: {},
      radar: {
        indicator,
        center: ['50%', '52%'],
        radius: '75%',
        axisName: { fontSize: 11, color: '#555' },
      },
      series: [{
        type: 'radar',
        data: [
          { value: values, name: '风险评分', areaStyle: { color: 'rgba(231,76,60,0.25)' }, lineStyle: { color: '#e74c3c', width: 2 }, itemStyle: { color: '#e74c3c' } },
          { value: [30, 30, 20, 20, 20, 70, 25, 25, 20], name: '健康基线', areaStyle: { color: 'rgba(39,174,96,0.12)' }, lineStyle: { color: '#27ae60', width: 1, type: 'dashed' }, itemStyle: { color: '#27ae60' }, symbol: 'none' },
        ],
      }],
    })
    return () => chart.dispose()
  }, [data])

  return <div ref={ref} style={{ height: 420 }} />
}

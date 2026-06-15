import type { ThresholdResult, Reliability } from '../types/health'
import { RELIABILITY_LABEL } from '../utils/thresholds'

const REL_COLORS: Record<Reliability, string> = {
  green: 'bg-green-100 text-green-700 border-green-300',
  yellow: 'bg-yellow-100 text-yellow-700 border-yellow-300',
  red: 'bg-red-100 text-red-700 border-red-300',
}
const STATUS_COLORS: Record<string, string> = {
  green: 'border-l-green-500 bg-green-50',
  yellow: 'border-l-yellow-500 bg-yellow-50',
  orange: 'border-l-orange-500 bg-orange-50',
  red: 'border-l-red-500 bg-red-50',
  gray: 'border-l-gray-400 bg-gray-50',
}

export default function MetricCard({ r }: { r: ThresholdResult }) {
  return (
    <div className={`border-l-4 rounded-lg p-3 ${STATUS_COLORS[r.color] || STATUS_COLORS.gray}`}>
      <div className="flex items-center justify-between mb-1">
        <span className="font-semibold text-sm">{r.metric}</span>
        <span className={`text-xs px-1.5 py-0.5 rounded border ${REL_COLORS[r.reliability]}`}>
          {RELIABILITY_LABEL[r.reliability]?.split(' ')[0] || r.reliability}
        </span>
      </div>
      <div className="text-2xl font-bold">{r.value} <span className="text-sm font-normal text-gray-500">{r.unit}</span></div>
      <div className="text-xs text-gray-500 mt-1">{r.detail}</div>
      {r.risk && <div className="text-xs text-red-600 mt-0.5 font-medium">{r.risk}</div>}
      {r.evidence && <div className="text-xs text-gray-400 mt-0.5">{r.evidence}</div>}
      {r.aw_note && <div className="text-xs text-orange-500 mt-0.5 italic">⚠️ {r.aw_note}</div>}
    </div>
  )
}

import { useState } from 'react'
import { useHealthStore } from '../stores/healthStore'
import type { HealthRecord } from '../types/health'

export default function DataUpload() {
  const { setHealthRecords, setRecordTypes, healthRecords, recordTypes, setProfile, profile } = useHealthStore()
  const [uploading, setUploading] = useState(false)
  const [message, setMessage] = useState('')
  const [stats, setStats] = useState<{ record_count: number; type_counts: Record<string, number> } | null>(null)

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    setUploading(true)
    setMessage('解析中...')
    const fd = new FormData()
    fd.append('file', file)
    try {
      const res = await fetch('/api/parse-xml', { method: 'POST', body: fd })
      const json = await res.json()
      if (json.success) {
        const records = json.records as HealthRecord[]
        setHealthRecords(records)
        setRecordTypes(Object.keys(json.type_counts))
        setStats({ record_count: json.record_count, type_counts: json.type_counts })
        setMessage(`✅ 成功导入 ${json.record_count.toLocaleString()} 条记录${json.truncated ? '（已截断至前5万条）' : ''}`)
      } else {
        setMessage(`❌ ${json.error}`)
      }
    } catch (err) { setMessage(`❌ 请求失败: ${err}`) }
    setUploading(false)
  }

  // 加载预解析数据（从 public/health_data.json）
  const handleLoadPreparsed = async () => {
    setUploading(true)
    setMessage('加载预解析数据中...')
    try {
      const res = await fetch('/health_data.json')
      if (!res.ok) {
        setMessage('❌ 预解析数据文件不存在，请先将 XML 解析为 JSON')
        setUploading(false)
        return
      }
      const json = await res.json()
      const records: HealthRecord[] = (json.records as any[]).map((r: any) => {
        let val = typeof r.value === 'string' ? Number(r.value) || 0 : (r.value ?? 0)
        // 标准化 SpO₂：Apple Health 存储为 0.0-1.0，转换为 0-100
        if (r.type === 'HKQuantityTypeIdentifierOxygenSaturation' && val > 0 && val <= 1) {
          val = Math.round(val * 100 * 10) / 10
        }
        return {
          type: r.type,
          value: val,
          unit: r.type === 'HKQuantityTypeIdentifierOxygenSaturation' ? '%' : (r.unit || ''),
          startDate: r.startDate || r.date || '',
          endDate: r.endDate || r.startDate || r.date || '',
          date: r.date || (r.startDate ? r.startDate.slice(0, 10) : ''),
          sourceName: r.sourceName || 'Apple Watch',
        }
      })
      setHealthRecords(records)
      const typeCounts: Record<string, number> = {}
      records.forEach(r => {
        typeCounts[r.type] = (typeCounts[r.type] || 0) + 1
      })
      setRecordTypes(Object.keys(typeCounts))
      setStats({ record_count: records.length, type_counts: typeCounts })
      setMessage(`✅ 成功加载 ${records.length.toLocaleString()} 条记录（预解析数据）`)

      // 从导出元数据提取用户画像
      if (json.meta) {
        const meta = json.meta
        if (meta.dob) {
          const birthYear = parseInt(meta.dob.split('-')[0])
          if (birthYear) {
            const age = new Date().getFullYear() - birthYear
            setProfile({ age })
          }
        }
        if (meta.sex) {
          const sexMap: Record<string, 'male' | 'female'> = {
            'HKBiologicalSexMale': 'male',
            'HKBiologicalSexFemale': 'female',
          }
          const sex = sexMap[meta.sex]
          if (sex) setProfile({ sex })
        }
      }
    } catch (err) {
      setMessage(`❌ 加载失败: ${err}`)
    }
    setUploading(false)
  }

  const FIELD_NAMES: Record<string, string> = {
    'HKQuantityTypeIdentifierRestingHeartRate': '静息心率 🟢',
    'HKQuantityTypeIdentifierHeartRateVariabilitySDNN': 'HRV SDNN 🟡',
    'HKQuantityTypeIdentifierOxygenSaturation': '血氧 SpO₂ 🟡',
    'HKQuantityTypeIdentifierVO2Max': 'VO₂max 🟡',
    'HKQuantityTypeIdentifierStepCount': '步数 🟢',
    'HKQuantityTypeIdentifierHeartRate': '心率 🟢',
    'HKQuantityTypeIdentifierHeartRateRecoveryOneMinute': '心率恢复 🟢',
    'HKQuantityTypeIdentifierRespiratoryRate': '呼吸频率 🔴',
    'HKQuantityTypeIdentifierAppleSleepingWristTemperature': '手腕温度 🟡',
    'HKQuantityTypeIdentifierAppleExerciseTime': '运动时间 🟢',
    'HKQuantityTypeIdentifierEnvironmentalAudioExposure': '环境噪音 🔴',
    'HKQuantityTypeIdentifierTimeInDaylight': '日照时间 🟢',
    'HKQuantityTypeIdentifierWalkingHeartRateAverage': '步行心率 🟢',
    'HKQuantityTypeIdentifierActiveEnergyBurned': '活动能量 🟢',
    'HKQuantityTypeIdentifierDistanceWalkingRunning': '步行距离 🟢',
    'HKQuantityTypeIdentifierBasalEnergyBurned': '基础代谢 🟢',
    'HKQuantityTypeIdentifierWalkingSpeed': '步行速度 🟢',
    'HKQuantityTypeIdentifierFlightsClimbed': '爬楼层数 🟢',
    'HKQuantityTypeIdentifierAppleStandTime': '站立时间 🟢',
    'HKQuantityTypeIdentifierHeadphoneAudioExposure': '耳机音量 🔴',
    'HKQuantityTypeIdentifierAppleWalkingSteadiness': '步态稳定性 🟡',
    'HKQuantityTypeIdentifierSixMinuteWalkTestDistance': '6分钟步行 🟢',
    'HKQuantityTypeIdentifierBodyMass': '体重 🟢',
    'HKQuantityTypeIdentifierHeight': '身高 🟢',
    'HKCategoryTypeIdentifierSleepAnalysis': '睡眠分析 🟡',
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      <div className="bg-white rounded-xl shadow p-6">
        <h2 className="text-xl font-bold mb-4">📂 Apple Watch 数据导入</h2>

        <div className="border-2 border-dashed border-gray-300 rounded-xl p-8 text-center hover:border-blue-400 transition">
          <input type="file" accept=".xml,.zip,.csv" onChange={handleUpload} className="hidden" id="file-upload" />
          <label htmlFor="file-upload" className="cursor-pointer">
            <div className="text-4xl mb-3">📁</div>
            <div className="font-semibold text-lg">点击上传 Apple Health Export</div>
            <div className="text-sm text-gray-400 mt-1">支持 .xml（导出.xml）和 .zip 格式</div>
          </label>
        </div>

        {/* 预解析数据快捷加载 */}
        <div className="mt-3 p-3 bg-blue-50 rounded-lg border border-blue-200">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div>
              <div className="text-sm font-medium text-blue-800">📡 快捷加载预解析数据</div>
              <div className="text-xs text-blue-600 mt-0.5">
                已从导出.xml 预解析为 JSON，无需再次上传大文件
              </div>
            </div>
            <button
              onClick={handleLoadPreparsed}
              disabled={uploading}
              className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 disabled:opacity-50 transition"
            >
              {uploading ? '⏳ 加载中...' : '📥 加载数据'}
            </button>
          </div>
        </div>

        {uploading && <div className="text-center mt-3"><div className="animate-spin inline-block text-2xl">⏳</div><p>加载中...</p></div>}
        {message && <div className={`mt-3 p-3 rounded-lg text-sm ${message.startsWith('✅') ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-700'}`}>{message}</div>}

        {stats && (
          <div className="mt-4">
            <div className="font-semibold mb-2">📊 导入统计（共 {stats.record_count.toLocaleString()} 条）</div>
            <div className="grid grid-cols-2 gap-1 text-xs">
              {Object.entries(stats.type_counts).slice(0, 16).map(([type, count]) => (
                <div key={type} className="flex justify-between bg-gray-50 px-2 py-1 rounded">
                  <span>{FIELD_NAMES[type] || type.replace('HKQuantityTypeIdentifier', '').replace('HKCategoryTypeIdentifier', '')}</span>
                  <span className="font-mono">{count.toLocaleString()}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="bg-white rounded-xl shadow p-6">
        <h2 className="text-xl font-bold mb-4">📋 导入的数据预览</h2>
        {healthRecords.length === 0 ? (
          <p className="text-gray-400 text-sm">请先上传 Apple Health Export 文件</p>
        ) : (
          <div className="text-sm">
            <div className="mb-3">
              <strong>已导入指标类型:</strong>
              <div className="flex flex-wrap gap-1 mt-1">
                {recordTypes.slice(0, 16).map(t => (
                  <span key={t} className="bg-blue-50 text-blue-700 px-2 py-0.5 rounded text-xs">{FIELD_NAMES[t] || t.slice(0, 30)}</span>
                ))}
              </div>
            </div>
            <div className="max-h-96 overflow-y-auto">
              <table className="w-full text-xs">
                <thead><tr className="bg-gray-50"><th className="p-1 text-left">日期</th><th className="p-1 text-left">类型</th><th className="p-1 text-right">值</th><th className="p-1 text-left">单位</th></tr></thead>
                <tbody>
                  {healthRecords.slice(0, 50).map((r, i) => (
                    <tr key={i} className="border-t">
                      <td className="p-1">{r.startDate?.slice(0, 16) || ''}</td>
                      <td className="p-1">{FIELD_NAMES[r.type] || r.type.slice(0, 25)}</td>
                      <td className="p-1 text-right font-mono">{r.value}</td>
                      <td className="p-1">{r.unit}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {healthRecords.length > 50 && <p className="text-gray-400 mt-2">仅显示前 50 条，共 {healthRecords.length.toLocaleString()} 条</p>}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

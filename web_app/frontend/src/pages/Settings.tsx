import { useHealthStore } from '../stores/healthStore'

export default function Settings() {
  const { profile, setProfile, clearAlerts } = useHealthStore()

  return (
    <div className="max-w-2xl mx-auto">
      <div className="bg-white rounded-xl shadow p-6 mb-4">
        <h2 className="text-xl font-bold mb-4">⚙️ 个人设置</h2>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-sm text-gray-500 mb-1">年龄</label>
            <input type="number" className="w-full border rounded-lg px-3 py-2" value={profile.age}
              onChange={e => setProfile({ age: Number(e.target.value) })} />
          </div>
          <div>
            <label className="block text-sm text-gray-500 mb-1">性别</label>
            <select className="w-full border rounded-lg px-3 py-2" value={profile.sex}
              onChange={e => setProfile({ sex: e.target.value as 'male' | 'female' })}>
              <option value="male">男性</option><option value="female">女性</option>
            </select>
          </div>
          <div>
            <label className="block text-sm text-gray-500 mb-1">身高 (cm)</label>
            <input type="number" className="w-full border rounded-lg px-3 py-2" value={profile.heightCm}
              onChange={e => setProfile({ heightCm: Number(e.target.value) })} />
          </div>
          <div>
            <label className="block text-sm text-gray-500 mb-1">体重 (kg)</label>
            <input type="number" className="w-full border rounded-lg px-3 py-2" value={profile.weightKg}
              onChange={e => setProfile({ weightKg: Number(e.target.value) })} />
          </div>
        </div>
      </div>

      <div className="bg-white rounded-xl shadow p-6 mb-4">
        <h2 className="text-xl font-bold mb-4">📐 Apple Watch 精度局限说明</h2>
        <div className="space-y-3 text-sm text-gray-600">
          <div className="p-3 bg-yellow-50 rounded-lg border-l-4 border-yellow-400">
            <strong>🟡 HRV (SDNN)</strong>：AW 存储的是短时程 PRV（非真正 24h HRV），推荐看趋势不看绝对值
          </div>
          <div className="p-3 bg-yellow-50 rounded-lg border-l-4 border-yellow-400">
            <strong>🟡 VO₂max</strong>：AW 系统性低估 4-8.5 mL/kg/min（ICC 0.47，MAPE 13-16%），仅14%的正确等级分类率
          </div>
          <div className="p-3 bg-red-50 rounded-lg border-l-4 border-red-400">
            <strong>🔴 SpO₂（低氧区）</strong>：在 &lt;90% 区间 AW 偏差约 5%，离群值可达 15%。建议触发警报时使用临床级脉搏血氧计核对
          </div>
          <div className="p-3 bg-red-50 rounded-lg border-l-4 border-red-400">
            <strong>🔴 睡眠深睡</strong>：AW 深睡平均低估约 43 分钟，浅睡高估约 45 分钟
          </div>
          <div className="p-3 bg-red-50 rounded-lg border-l-4 border-red-400">
            <strong>🔴 PPG 被动心律通知</strong>：房颤检测灵敏度仅 21.4%，不应用作筛查工具
          </div>
          <div className="p-3 bg-red-50 rounded-lg border-l-4 border-red-400">
            <strong>🔴 连续呼吸频率</strong>：3 项 2024 独立研究无可用连续 RR 数据
          </div>
        </div>
      </div>

      <div className="bg-white rounded-xl shadow p-6">
        <h2 className="text-xl font-bold mb-4">🗑️ 数据管理</h2>
        <button onClick={clearAlerts} className="bg-red-100 text-red-700 px-4 py-2 rounded-lg hover:bg-red-200 text-sm">清空预警记录</button>
        <p className="text-xs text-gray-400 mt-2">所有数据仅存储在浏览器本地，不会上传到服务器</p>
      </div>
    </div>
  )
}

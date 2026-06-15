import { Routes, Route, NavLink } from 'react-router-dom'
import Dashboard from './pages/Dashboard'
import DataUpload from './pages/DataUpload'
import VoiceLog from './pages/VoiceLog'
import Alerts from './pages/Alerts'
import Settings from './pages/Settings'
import Diet from './pages/Diet'
import Sleep from './pages/Sleep'
import Heart from './pages/Heart'
import Mental from './pages/Mental'

const NAV = [
  { to: '/', label: '📊 仪表盘' },
  { to: '/upload', label: '📂 数据导入' },
  { to: '/voice-log', label: '🎙️ 每日记录' },
  { to: '/diet', label: '🍖 饮食' },
  { to: '/sleep', label: '😴 睡眠' },
  { to: '/heart', label: '🫀 心脏' },
  { to: '/mental', label: '🧠 心理' },
  { to: '/alerts', label: '🚨 预警' },
  { to: '/settings', label: '⚙️ 设置' },
]

export default function App() {
  return (
    <div className="min-h-screen bg-gray-50">
      <nav className="bg-gradient-to-r from-slate-800 to-blue-700 text-white shadow-lg sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 py-3 flex items-center gap-2 flex-wrap">
          <span className="text-xl font-bold mr-2">🏥 亚健康监测与预警</span>
          {NAV.map(n => (
            <NavLink key={n.to} to={n.to} end={n.to === '/'}
              className={({ isActive }) =>
                `px-3 py-1.5 rounded-lg text-sm font-medium transition ${isActive ? 'bg-white/20' : 'hover:bg-white/10'}`
              }>
              {n.label}
            </NavLink>
          ))}
        </div>
      </nav>
      <main className="max-w-7xl mx-auto p-4">
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/upload" element={<DataUpload />} />
          <Route path="/voice-log" element={<VoiceLog />} />
          <Route path="/diet" element={<Diet />} />
          <Route path="/sleep" element={<Sleep />} />
          <Route path="/heart" element={<Heart />} />
          <Route path="/mental" element={<Mental />} />
          <Route path="/alerts" element={<Alerts />} />
          <Route path="/settings" element={<Settings />} />
        </Routes>
      </main>
    </div>
  )
}

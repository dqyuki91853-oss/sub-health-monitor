import { useState, useCallback } from 'react'
import { useHealthStore } from '../stores/healthStore'
import FollowUpCard from '../components/FollowUpCard'
import type { FollowUpQuestion, DetectResult } from '../types/health'

const SKIP_COOLDOWN_MINUTES = 60

export default function VoiceLog() {
  const { addVoiceLog, voiceLogs, removeVoiceLog } = useHealthStore()

  const [text, setText] = useState('')
  const [recording, setRecording] = useState(false)
  const [recognition, setRecognition] = useState<SpeechRecognition | null>(null)

  // 智能追问状态
  const [questions, setQuestions] = useState<FollowUpQuestion[]>([])
  const [extractResult, setExtractResult] = useState<unknown>(null)
  const [followupBudget, setFollowupBudget] = useState(3) // 每日追问预算
  const [skipStreak, setSkipStreak] = useState(0) // 连续跳过次数
  const [lastSkipTime, setLastSkipTime] = useState<number>(0)
  const [showFollowUp, setShowFollowUp] = useState(false)

  // 语音识别
  const startRecording = () => {
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
    if (!SpeechRecognition) {
      alert('浏览器不支持语音识别，请使用 Chrome 浏览器')
      return
    }
    const rec = new SpeechRecognition()
    rec.lang = 'zh-CN'
    rec.interimResults = false
    rec.continuous = true
    rec.onresult = (e: SpeechRecognitionEvent) => {
      const transcript = Array.from(e.results).map(r => r[0].transcript).join('')
      setText(t => t + transcript)
    }
    rec.onerror = () => setRecording(false)
    rec.onend = () => setRecording(false)
    rec.start()
    setRecognition(rec)
    setRecording(true)
  }

  const stopRecording = () => {
    recognition?.stop()
    setRecording(false)
  }

  // 核心：提取分析并检测是否需要追问
  const analyzeAndDetect = async () => {
    if (!text.trim()) return

    // 检查是否可以追问
    if (skipStreak >= 3) {
      // 当天已关闭追问，直接提取
      await extractFood()
      return
    }

    if (followupBudget <= 0) {
      await extractFood()
      return
    }

    try {
      // 先做食物提取
      const extractRes = await fetch('/api/llm/extract', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text }),
      })
      const extractJson = await extractRes.json()
      if (extractJson.success) {
        setExtractResult(extractJson)
      }

      // 再做模糊检测
      const detectRes = await fetch('/api/followup/detect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text }),
      })
      const detectJson: DetectResult = await detectRes.json()

      if (detectJson.success && detectJson.questions && detectJson.questions.length > 0) {
        setQuestions(detectJson.questions)
        setShowFollowUp(true)
        setFollowupBudget(b => b - 1)

        // 保存当前文本，后续合并
        addVoiceLog({
          date: new Date().toISOString().slice(0, 10),
          text,
          dietResult: extractJson.diet,
          emotionResult: extractJson.emotion,
        })
      } else {
        // 无需追问，直接完成
        finalizeLog(text, extractJson)
      }
    } catch (e) {
      console.error('分析失败:', e)
      // 降级：直接提取
      await extractFood()
    }
  }

  // 纯提取（不追问）
  const extractFood = async () => {
    if (!text.trim()) return
    try {
      const res = await fetch('/api/llm/extract', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text }),
      })
      const json = await res.json()
      if (json.success) {
        setExtractResult(json)
        finalizeLog(text, json)
      }
    } catch (e) {
      console.error(e)
    }
  }

  // 完成记录
  const finalizeLog = (logText: string, result: unknown) => {
    setShowFollowUp(false)
    setQuestions([])
    addVoiceLog({
      date: new Date().toISOString().slice(0, 10),
      text: logText,
      dietResult: (result as any)?.diet,
      emotionResult: (result as any)?.emotion,
    })
  }

  // 处理追问回答
  const handleFollowUpAnswer = useCallback(async (questionId: string, value: string) => {
    // 更新对应问题的状态
    setQuestions(prev => prev.map(q =>
      q.id === questionId ? { ...q, answered: value } : q
    ))

    // 合并答案到原始文本
    const answers: Record<string, string> = {}
    answers[questionId] = value

    try {
      const res = await fetch('/api/followup/merge', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ original_text: text, answers }),
      })
      const json = await res.json()
      if (json.success) {
        // 更新文本为增强版
        setText(json.merged.enhanced_text)
      }
    } catch (e) {
      console.error('合并失败:', e)
    }

    // 检查是否所有必答问题都已回答
    setQuestions(prev => {
      const remaining = prev.filter(q => q.id !== questionId)
      if (remaining.length === 0) {
        // 全部回答完毕
        setTimeout(() => {
          setShowFollowUp(false)
          // 重新提取增强后的文本
          reExtractAfterMerge()
        }, 500)
      }
      return remaining
    })
  }, [text])

  // 追问回答完毕后重新提取
  const reExtractAfterMerge = async () => {
    try {
      const res = await fetch('/api/llm/extract', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text }),
      })
      const json = await res.json()
      if (json.success) {
        setExtractResult(json)
        addVoiceLog({
          date: new Date().toISOString().slice(0, 10),
          text,
          dietResult: json.diet,
          emotionResult: json.emotion,
        })
      }
    } catch (e) {
      console.error(e)
    }
  }

  // 跳过单个问题
  const handleSkipQuestion = useCallback((questionId: string) => {
    setQuestions(prev => prev.filter(q => q.id !== questionId))
  }, [])

  // 跳过全部
  const handleSkipAll = useCallback(() => {
    const newStreak = skipStreak + 1
    setSkipStreak(newStreak)
    setLastSkipTime(Date.now())
    setShowFollowUp(false)
    setQuestions([])

    // 冷却检查
    if (newStreak >= 3) {
      // 当天不再追问
    }
  }, [skipStreak])

  // 已有追问时的追问按钮
  const handleFollowUpClick = async () => {
    if (!text.trim()) return

    // 冷却检查
    if (Date.now() - lastSkipTime < SKIP_COOLDOWN_MINUTES * 60 * 1000) {
      // 还在冷却中，直接提取
      await extractFood()
      return
    }

    await analyzeAndDetect()
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      {/* 左侧：录入区域 */}
      <div className="space-y-4">
        <div className="bg-white rounded-xl shadow p-6">
          <h2 className="text-xl font-bold mb-4">🎙️ 每日健康记录</h2>
          <p className="text-sm text-gray-500 mb-3">
            口述饮食、情绪、症状。系统会自动识别模糊信息并追问补充
          </p>

          {/* 录音按钮 */}
          <div className="flex gap-3 items-center mb-4">
            <button
              onClick={recording ? stopRecording : startRecording}
              className={`w-20 h-20 rounded-full text-2xl font-bold flex items-center justify-center transition-all shadow-lg ${
                recording
                  ? 'bg-red-500 text-white animate-pulse scale-110'
                  : 'bg-blue-500 text-white hover:bg-blue-600 hover:scale-105'
              }`}
            >
              {recording ? '⏹️' : '🎤'}
            </button>
            <div className="text-sm text-gray-500">
              {recording ? (
                <span className="text-red-500 font-medium animate-pulse">🔴 录音中...点击停止</span>
              ) : (
                <span>点击开始口述<br /><span className="text-xs">或直接在下方输入文字</span></span>
              )}
            </div>
          </div>

          {/* 文字输入 */}
          <textarea
            className="w-full border rounded-lg p-3 text-sm focus:ring-2 focus:ring-blue-300 focus:border-blue-400 outline-none"
            rows={6}
            value={text}
            onChange={e => setText(e.target.value)}
            placeholder={
              '示例：\n早餐吃了两个猪肉包子，一杯豆浆\n午餐红烧牛肉面，一罐可乐\n晚餐海鲜大餐，虾蟹，三瓶啤酒\n情绪焦虑，膝盖有点酸'
            }
          />

          {/* 操作按钮 */}
          <div className="flex gap-2 mt-3">
            <button
              onClick={analyzeAndDetect}
              className="flex-1 bg-blue-600 text-white px-4 py-2.5 rounded-lg hover:bg-blue-700 font-medium text-sm transition"
            >
              🔍 智能分析
            </button>
            <button
              onClick={handleFollowUpClick}
              className="flex-1 bg-amber-500 text-white px-4 py-2.5 rounded-lg hover:bg-amber-600 font-medium text-sm transition"
            >
              📝 补充追问
            </button>
            <button
              onClick={() => { setText(''); setExtractResult(null); setShowFollowUp(false); setQuestions([]) }}
              className="bg-gray-200 px-4 py-2.5 rounded-lg hover:bg-gray-300 text-sm"
            >
              清空
            </button>
          </div>

          {/* 追问预算指示 */}
          {followupBudget < 3 && (
            <div className="mt-2 text-xs text-gray-400 text-right">
              今日追问剩余：{'🔋'.repeat(followupBudget)}{'⚡'.repeat(Math.max(0, 3 - followupBudget))}
              {skipStreak >= 2 && ' | 再跳过一次将关闭今天追问'}
            </div>
          )}
        </div>

        {/* 追问卡片 */}
        {showFollowUp && questions.length > 0 && (
          <FollowUpCard
            questions={questions}
            onAnswer={handleFollowUpAnswer}
            onSkip={handleSkipQuestion}
            onSkipAll={handleSkipAll}
            skipCount={skipStreak}
          />
        )}

        {/* 提取结果 */}
        {extractResult && !showFollowUp && (
          <div className="bg-white rounded-xl shadow p-6">
            <div className="font-semibold text-green-700 mb-3 text-lg">✅ 提取结果</div>

            {/* 饮食 */}
            {(extractResult as any)?.diet && (
              <div className="mb-4">
                <strong className="text-sm">🍖 饮食分析</strong>
                <div className="text-xs text-gray-500 mt-1">
                  嘌呤风险分: {(extractResult as any).diet.total_risk} |
                  保护分: {(extractResult as any).diet.total_protect} |
                  净得分: {(extractResult as any).diet.net_score}
                </div>
                {(extractResult as any).diet.risk_items?.length > 0 && (
                  <div className="flex flex-wrap gap-1 mt-2">
                    {(extractResult as any).diet.risk_items.map((i: any, idx: number) => (
                      <span key={idx} className="bg-red-100 text-red-700 px-2 py-0.5 rounded text-xs">
                        {i.food}({i.category}) ×{i.count} +{i.score}
                      </span>
                    ))}
                  </div>
                )}
                {(extractResult as any).diet.protective_items?.length > 0 && (
                  <div className="flex flex-wrap gap-1 mt-1">
                    {(extractResult as any).diet.protective_items.map((i: any, idx: number) => (
                      <span key={idx} className="bg-green-100 text-green-700 px-2 py-0.5 rounded text-xs">
                        {i.food}({i.category}) {i.score}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* 情绪 */}
            {(extractResult as any)?.emotion && (
              <div>
                <strong className="text-sm">😊 情绪分析</strong>
                <div className="text-xs text-gray-500 mt-1">
                  综合得分: {(extractResult as any).emotion.overall_score}
                </div>
                {(extractResult as any).emotion.emotions?.length > 0 && (
                  <div className="flex flex-wrap gap-1 mt-2">
                    {(extractResult as any).emotion.emotions.map((e: any, idx: number) => (
                      <span key={idx} className={`px-2 py-0.5 rounded text-xs ${
                        e.score < 0 ? 'bg-red-100 text-red-700' : 'bg-green-100 text-green-700'
                      }`}>
                        {e.type}: {e.score}
                      </span>
                    ))}
                  </div>
                )}
                {(extractResult as any).emotion.signals?.length > 0 && (
                  <div className="text-xs text-blue-600 mt-2">
                    🔔 {(extractResult as any).emotion.signals.join(' | ')}
                  </div>
                )}
              </div>
            )}

            {/* LLM 提取提示 */}
            {(extractResult as any)?.method === 'rule_engine' && (
              <div className="mt-3 pt-3 border-t text-xs text-gray-400">
                ℹ️ 当前使用规则引擎提取。未来接入 LLM 后可实现：
                复合菜品拆解、分量估算、烹饪方式识别
              </div>
            )}
          </div>
        )}
      </div>

      {/* 右侧：历史记录 */}
      <div className="bg-white rounded-xl shadow p-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-xl font-bold">📝 历史记录</h2>
          <span className="text-xs text-gray-400">{voiceLogs.length} 条</span>
        </div>

        {voiceLogs.length === 0 ? (
          <div className="text-center py-12 text-gray-400">
            <div className="text-4xl mb-3">📭</div>
            <p>暂无记录</p>
            <p className="text-xs mt-1">开始录音或输入文字吧</p>
          </div>
        ) : (
          <div className="space-y-3 max-h-[650px] overflow-y-auto">
            {[...voiceLogs].reverse().map((log, i) => (
              <div key={log.id || i} className="border rounded-lg p-3 text-sm hover:bg-gray-50 transition group relative">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-xs text-gray-400">{log.date}</span>
                  <div className="flex items-center gap-2">
                    {(log.dietResult as any)?.risk_level && (
                      <span className={`text-xs px-1.5 py-0.5 rounded ${
                        (log.dietResult as any).risk_level === 'red' ? 'bg-red-100 text-red-700' :
                        (log.dietResult as any).risk_level === 'orange' ? 'bg-orange-100 text-orange-700' :
                        (log.dietResult as any).risk_level === 'yellow' ? 'bg-yellow-100 text-yellow-700' :
                        'bg-green-100 text-green-700'
                      }`}>
                        {(log.dietResult as any).risk_level}
                      </span>
                    )}
                    <button
                      onClick={() => {
                        if (confirm('确定删除该条记录吗？')) removeVoiceLog(log.id)
                      }}
                      className="text-gray-300 hover:text-red-500 hover:bg-red-50 rounded px-1 py-0.5 transition opacity-0 group-hover:opacity-100"
                      title="删除记录"
                    >
                      🗑️
                    </button>
                  </div>
                </div>
                <div className="text-gray-700 whitespace-pre-wrap break-words">
                  {log.text.slice(0, 150)}
                  {log.text.length > 150 && '...'}
                </div>
                {(log.dietResult as any)?.net_score !== undefined && (
                  <div className="text-xs text-gray-400 mt-1">
                    嘌呤净分: {(log.dietResult as any).net_score} |
                    情绪: {(log.emotionResult as any)?.overall_score}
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

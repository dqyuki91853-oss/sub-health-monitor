import type { FollowUpQuestion } from '../types/health'

interface Props {
  questions: FollowUpQuestion[]
  onAnswer: (questionId: string, value: string) => void
  onSkip: (questionId: string) => void
  onSkipAll: () => void
  skipCount: number
}

const PRIORITY_COLORS: Record<string, string> = {
  P0: 'border-red-400 bg-red-50',
  P1: 'border-orange-400 bg-orange-50',
  P2: 'border-blue-400 bg-blue-50',
  P3: 'border-gray-300 bg-gray-50',
}

export default function FollowUpCard({ questions, onAnswer, onSkip, onSkipAll, skipCount }: Props) {
  if (!questions.length) return null

  const skipLabel = skipCount === 0 ? '跳过' : skipCount === 1 ? '跳过，下次再问' : '跳过，今天不再问'

  return (
    <div className="bg-amber-50 border-2 border-amber-300 rounded-xl p-4 animate-[slideDown_0.3s_ease-out]">
      <div className="flex items-center justify-between mb-3">
        <div>
          <span className="font-bold text-amber-800 text-lg">📝 帮你完善这顿饭的记录</span>
          {questions.length > 1 && (
            <span className="text-xs text-amber-600 ml-2">
              ({questions.length} 项)
            </span>
          )}
        </div>
        <button
          onClick={onSkipAll}
          className="text-xs text-gray-400 hover:text-red-500 transition"
        >
          {skipLabel}
        </button>
      </div>

      <div className="space-y-3">
        {questions.map((q) => (
          <div
            key={q.id}
            className={`border-l-4 rounded-lg p-3 ${PRIORITY_COLORS[q.priority] || PRIORITY_COLORS.P3}`}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex-1">
                <p className="text-sm font-medium text-gray-800 mb-2">
                  {q.questionText}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {q.options.map((opt) => (
                    <button
                      key={opt.value}
                      onClick={() => onAnswer(q.id, opt.value)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs
                        bg-white border border-gray-300 hover:bg-blue-50 hover:border-blue-400
                        hover:text-blue-700 transition-all active:scale-95"
                    >
                      {opt.icon && <span>{opt.icon}</span>}
                      {opt.label}
                      {opt.estimatedGrams && (
                        <span className="text-gray-400 ml-0.5">~{opt.estimatedGrams}g</span>
                      )}
                    </button>
                  ))}
                </div>
              </div>
              <button
                onClick={() => onSkip(q.id)}
                className="text-xs text-gray-400 hover:text-gray-600 shrink-0 mt-1"
                title="跳过此项"
              >
                跳过
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

import { ChevronUp, ChevronDown, Sparkles } from 'lucide-react'
import type { AnswerWithVotes } from '@/lib/types'
import { cn } from '@/lib/utils'

interface Props {
  answer: AnswerWithVotes
  onVote?: (value: 1 | -1) => void
  canVote?: boolean
  showAuthor?: boolean
  className?: string
}

export function AnswerCard({ answer, onVote, canVote = false, showAuthor = false, className }: Props) {
  return (
    <div className={cn('flex items-stretch gap-3 rounded-xl border border-surface-600 bg-surface-800 p-3', className)}>
      <div className="flex flex-col items-center justify-center gap-0.5 select-none">
        <button
          type="button"
          disabled={!canVote}
          onClick={() => onVote?.(1)}
          className={cn(
            'p-0.5 rounded transition-colors disabled:cursor-default disabled:opacity-40',
            canVote && 'hover:text-sweet-300',
            answer.my_vote === 1 ? 'text-sweet-400' : 'text-surface-500'
          )}
          aria-label="Upvote"
        >
          <ChevronUp className="h-5 w-5" />
        </button>
        <span
          className={cn(
            'text-sm font-bold tabular-nums',
            answer.score > 0 ? 'text-sweet-300' : answer.score < 0 ? 'text-danger' : 'text-surface-400'
          )}
        >
          {answer.score}
        </span>
        <button
          type="button"
          disabled={!canVote}
          onClick={() => onVote?.(-1)}
          className={cn(
            'p-0.5 rounded transition-colors disabled:cursor-default disabled:opacity-40',
            canVote && 'hover:text-danger',
            answer.my_vote === -1 ? 'text-danger' : 'text-surface-500'
          )}
          aria-label="Downvote"
        >
          <ChevronDown className="h-5 w-5" />
        </button>
      </div>

      <div className="flex-1 min-w-0 flex flex-col justify-center">
        <p className="text-sm text-sweet-100 whitespace-pre-wrap break-words">{answer.text}</p>
        {showAuthor && answer.author_name && (
          <p className="text-xs text-surface-500 mt-1">— {answer.author_name}</p>
        )}
      </div>

      {answer.is_unique && (
        <div className="self-start" title="Unique perspective">
          <Sparkles className="h-4 w-4 text-accent" />
        </div>
      )}
    </div>
  )
}

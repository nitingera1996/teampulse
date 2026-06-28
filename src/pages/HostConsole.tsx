import { useEffect, useMemo, useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import { toast } from 'sonner'
import {
  Copy, Users, ArrowLeft, ArrowRight, RotateCcw, Rocket, Sparkles, Eraser, ListChecks, Loader2,
} from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { AnswerCard } from '@/components/AnswerCard'
import { TriageBoard } from '@/components/TriageBoard'
import { SessionResults } from '@/components/SessionResults'
import { useSessionData } from '@/hooks/useSessionData'
import { useSessionHost } from '@/hooks/useSessionHost'
import { useTriage } from '@/hooks/useTriage'
import { tallyAnswers } from '@/lib/votes'
import { cn } from '@/lib/utils'
import type { SessionQuestion, AnswerWithVotes } from '@/lib/types'

export default function HostConsole() {
  const { code } = useParams()
  const sessionCode = (code ?? '').toUpperCase()
  const navigate = useNavigate()
  const { session, questions, answers, votes, clusters, participants, loading, refetch } = useSessionData(sessionCode)
  const host = useSessionHost(session?.id ?? '')
  const triage = useTriage(session?.id ?? '')

  const [selectedQ, setSelectedQ] = useState<string | null>(null)
  const [aiBusy, setAiBusy] = useState(false)

  useEffect(() => {
    if (!selectedQ && questions.length > 0) setSelectedQ(questions[0].id)
  }, [questions, selectedQ])

  const tallied = useMemo(
    () => tallyAnswers(answers, votes, null, participants),
    [answers, votes, participants]
  )
  const answersByQuestion = (qid: string) => tallied.filter((a) => a.question_id === qid)

  if (loading || !session) {
    return (
      <div className="flex flex-1 items-center justify-center">
        <div className="animate-pulse text-sweet-400 text-lg">Loading...</div>
      </div>
    )
  }

  const copyLink = () => {
    navigator.clipboard.writeText(`${window.location.origin}/s/${session.code}`)
    toast.success('Join link copied')
  }

  // Triage every question in the session with a single Gemini call (free-tier friendly).
  const runAi = async () => {
    setAiBusy(true)
    try {
      const result = await triage.runAiTriage()
      refetch()
      const r = result as { clusters?: number; unique?: number; message?: string } | null
      toast.success(r?.message ?? `AI triage complete · ${r?.clusters ?? 0} groups, ${r?.unique ?? 0} unique`)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'AI triage failed')
    } finally {
      setAiBusy(false)
    }
  }

  const currentQuestion = questions.find((q) => q.id === selectedQ) ?? null

  return (
    <div className="flex flex-1 flex-col">
      {/* Control bar */}
      <div className="sticky top-0 z-50 border-b border-surface-700 bg-surface-900/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-6 py-3">
          <div className="flex items-center gap-3 min-w-0">
            <Button size="sm" variant="ghost" onClick={() => navigate('/dashboard')}>
              <ArrowLeft className="h-4 w-4" />
            </Button>
            <span className="text-xs font-bold uppercase tracking-wider text-sweet-500">Host</span>
            <span className="text-sm text-sweet-100 font-semibold truncate">{session.name}</span>
            <span className="text-xs px-2 py-0.5 rounded-full bg-surface-700 text-surface-300">{session.status}</span>
            <button onClick={copyLink} className="flex items-center gap-1 text-xs text-surface-500 hover:text-sweet-400 font-mono">
              {session.code} <Copy className="h-3 w-3" />
            </button>
            <span className="flex items-center gap-1 text-xs text-surface-500">
              <Users className="h-3.5 w-3.5" /> {participants.length}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {session.status === 'collecting' && (
              <Button size="sm" onClick={async () => { await host.setStatus('triaging'); refetch() }}>
                <ListChecks className="mr-1 h-4 w-4" /> Close intake & triage
              </Button>
            )}
            {session.status === 'triaging' && (
              <Button size="sm" onClick={async () => { await host.setStatus('published'); refetch() }}>
                <Rocket className="mr-1 h-4 w-4" /> Publish results
              </Button>
            )}
            {(session.status === 'published' || session.status === 'closed') && (
              <Button size="sm" variant="secondary" onClick={async () => { await host.setStatus('triaging'); refetch() }}>
                Reopen triage
              </Button>
            )}
            {session.status !== 'closed' && (
              <Button
                size="sm"
                variant="danger"
                onClick={() => {
                  if (confirm('Reset wipes all participants, answers, votes and groups. Continue?')) {
                    host.resetSession().then(() => { refetch(); toast.success('Session reset') })
                  }
                }}
              >
                <RotateCcw className="mr-1 h-4 w-4" /> Reset
              </Button>
            )}
          </div>
        </div>
      </div>

      <div className="mx-auto w-full max-w-6xl flex-1 px-6 py-6">
        {/* COLLECTING — live intake */}
        {session.status === 'collecting' && (
          <IntakeView
            questions={questions}
            answersByQuestion={answersByQuestion}
            liveMode={session.mode === 'live'}
            currentIndex={session.current_question_index}
            onPrev={async () => {
              await host.setCurrentQuestion(Math.max(0, session.current_question_index - 1))
              refetch()
            }}
            onNext={async () => {
              await host.setCurrentQuestion(Math.min(questions.length - 1, session.current_question_index + 1))
              refetch()
            }}
          />
        )}

        {/* TRIAGING — manual board / AI */}
        {session.status === 'triaging' && (
          <div className="space-y-4">
            {/* Question tabs */}
            <div className="flex gap-2 overflow-x-auto pb-1">
              {questions.map((q, i) => {
                const count = answersByQuestion(q.id).length
                return (
                  <button
                    key={q.id}
                    onClick={() => setSelectedQ(q.id)}
                    className={cn(
                      'shrink-0 rounded-lg px-3 py-1.5 text-sm border transition-colors',
                      selectedQ === q.id
                        ? 'border-sweet-500 bg-sweet-500/10 text-sweet-200'
                        : 'border-surface-600 bg-surface-800 text-surface-400 hover:border-surface-500'
                    )}
                  >
                    Q{i + 1} <span className="text-xs text-surface-500">({count})</span>
                  </button>
                )
              })}
            </div>

            {currentQuestion && (
              <>
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <h2 className="text-xl font-bold text-sweet-100">{currentQuestion.text}</h2>
                    {currentQuestion.description && (
                      <p className="text-sm text-surface-500">{currentQuestion.description}</p>
                    )}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {session.triage_mode === 'ai' && (
                      <Button size="sm" disabled={aiBusy} onClick={runAi}>
                        {aiBusy
                          ? <><Loader2 className="mr-1 h-4 w-4 animate-spin" /> Thinking...</>
                          : <><Sparkles className="mr-1 h-4 w-4" /> Run AI triage · all questions</>}
                      </Button>
                    )}
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        if (confirm('Clear all groups for this question?')) {
                          triage.clearTriage(currentQuestion.id)
                        }
                      }}
                    >
                      <Eraser className="mr-1 h-4 w-4" /> Clear
                    </Button>
                  </div>
                </div>

                {session.triage_mode === 'ai' && (
                  <p className="text-xs text-surface-500">
                    One run triages every question in this session (a single AI call). It groups similar
                    answers and flags unique perspectives — you can still drag cards to fine-tune.
                  </p>
                )}

                <TriageBoard
                  question={currentQuestion}
                  answers={answersByQuestion(currentQuestion.id)}
                  clusters={clusters}
                  sessionId={session.id}
                />
              </>
            )}
          </div>
        )}

        {/* PUBLISHED — read-only results */}
        {(session.status === 'published' || session.status === 'closed') && (
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <h2 className="text-2xl font-bold text-sweet-100">Results</h2>
              {session.status === 'published' && (
                <Button size="sm" variant="ghost" onClick={async () => { await host.setStatus('closed'); refetch() }}>
                  Close session
                </Button>
              )}
            </div>
            <SessionResults questions={questions} clusters={clusters} answersByQuestion={answersByQuestion} />
          </div>
        )}
      </div>
    </div>
  )
}

function IntakeView({
  questions, answersByQuestion, liveMode, currentIndex, onPrev, onNext,
}: {
  questions: SessionQuestion[]
  answersByQuestion: (qid: string) => AnswerWithVotes[]
  liveMode: boolean
  currentIndex: number
  onPrev: () => void
  onNext: () => void
}) {
  const visible = liveMode ? questions.filter((q) => q.sort_order === currentIndex) : questions

  return (
    <div className="space-y-6">
      {liveMode && (
        <div className="flex items-center justify-between rounded-xl border border-surface-700 bg-surface-800/50 px-4 py-3">
          <span className="text-sm text-surface-400">Live mode · Question {currentIndex + 1} of {questions.length}</span>
          <div className="flex gap-2">
            <Button size="sm" variant="secondary" disabled={currentIndex === 0} onClick={onPrev}>
              <ArrowLeft className="h-4 w-4" />
            </Button>
            <Button size="sm" variant="secondary" disabled={currentIndex >= questions.length - 1} onClick={onNext}>
              <ArrowRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}

      {visible.map((q, i) => {
        const list = answersByQuestion(q.id)
        return (
          <motion.div key={q.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="space-y-3">
            <div className="flex items-baseline justify-between">
              <div>
                <p className="text-xs font-semibold text-sweet-500">Question {liveMode ? currentIndex + 1 : i + 1}</p>
                <h3 className="text-lg font-bold text-sweet-100">{q.text}</h3>
              </div>
              <span className="text-sm text-surface-500">{list.length} responses</span>
            </div>
            {list.length === 0 ? (
              <p className="text-sm text-surface-600">Waiting for responses...</p>
            ) : (
              <div className="grid gap-2 md:grid-cols-2">
                {list.map((a) => <AnswerCard key={a.id} answer={a} showAuthor />)}
              </div>
            )}
          </motion.div>
        )
      })}
    </div>
  )
}

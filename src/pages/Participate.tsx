import { useEffect, useMemo, useState } from 'react'
import { useParams } from 'react-router-dom'
import { motion } from 'framer-motion'
import { toast } from 'sonner'
import { Send, LogOut, Trash2, Clock, Pencil, Check, X } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { AnswerCard } from '@/components/AnswerCard'
import { SessionResults } from '@/components/SessionResults'
import { useParticipant } from '@/hooks/useParticipant'
import { useSessionData } from '@/hooks/useSessionData'
import { tallyAnswers } from '@/lib/votes'
import type { AnswerWithVotes, SessionQuestion } from '@/lib/types'

export default function Participate() {
  const { code } = useParams()
  const sessionCode = (code ?? '').toUpperCase()
  const { participant, join, postAnswer, editAnswer, deleteAnswer, vote, logout } = useParticipant(sessionCode)
  const { session, questions, answers, votes, clusters, participants, loading, refetch } = useSessionData(sessionCode)

  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)

  const tallied = useMemo(
    () => tallyAnswers(answers, votes, participant?.id ?? null, participants),
    [answers, votes, participant?.id, participants]
  )
  const answersByQuestion = (qid: string) => tallied.filter((a) => a.question_id === qid)

  const handleVote = async (a: AnswerWithVotes, value: 1 | -1) => {
    try {
      await vote(a.id, value, a.my_vote)
      refetch()
    } catch {
      toast.error('Could not register vote')
    }
  }

  if (loading) {
    return <Centered><div className="animate-pulse text-sweet-400 text-lg">Loading...</div></Centered>
  }

  if (!session) {
    return (
      <Centered>
        <div className="text-center space-y-2">
          <div className="text-5xl">🤔</div>
          <p className="text-sweet-100 font-semibold">Session not found</p>
          <p className="text-surface-500 text-sm">Check the code <span className="font-mono">{sessionCode}</span> and try again.</p>
        </div>
      </Centered>
    )
  }

  if (session.status === 'draft') {
    return (
      <Centered>
        <div className="text-center space-y-2">
          <Clock className="h-10 w-10 text-sweet-400 mx-auto" />
          <p className="text-sweet-100 font-semibold">{session.name}</p>
          <p className="text-surface-500 text-sm">This session hasn't opened yet. Check back soon.</p>
        </div>
      </Centered>
    )
  }

  // Join screen
  if (!participant) {
    const handleJoin = async () => {
      if (!name.trim()) return
      setBusy(true)
      try {
        await join(name)
        refetch()
      } catch {
        toast.error('Could not join session')
      } finally {
        setBusy(false)
      }
    }
    return (
      <Centered>
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="w-full max-w-sm space-y-6 text-center">
          <div className="space-y-1">
            <div className="text-5xl">📡</div>
            <h1 className="text-2xl font-bold text-sweet-100">{session.name}</h1>
            {session.description && <p className="text-surface-500 text-sm">{session.description}</p>}
          </div>
          <div className="space-y-3">
            <Input
              placeholder="Your name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleJoin()}
              autoFocus
            />
            <Button size="lg" className="w-full" disabled={!name.trim() || busy} onClick={handleJoin}>
              {busy ? 'Joining...' : 'Join'}
            </Button>
          </div>
        </motion.div>
      </Centered>
    )
  }

  const published = session.status === 'published' || session.status === 'closed'
  const canAnswer = session.status === 'collecting'
  const canVote = session.status === 'collecting' || session.status === 'triaging'

  // In live mode only the current question is active; everything else waits.
  const visibleQuestions: SessionQuestion[] =
    session.mode === 'live' && !published
      ? questions.filter((q) => q.sort_order === session.current_question_index)
      : questions

  return (
    <div className="flex flex-1 flex-col">
      <Header
        title={session.name}
        subtitle={
          published ? 'Results' :
          session.status === 'triaging' ? 'Responses are being organized' :
          session.mode === 'live' ? `Live · Question ${session.current_question_index + 1}` :
          'Share your feedback'
        }
        name={participant.name}
        onLeave={logout}
      />

      <div className="mx-auto w-full max-w-2xl px-6 py-6 space-y-6">
        {published ? (
          <SessionResults questions={questions} clusters={clusters} answersByQuestion={answersByQuestion} />
        ) : session.mode === 'live' && visibleQuestions.length === 0 ? (
          <Waiting text="Waiting for the host to start the next question..." />
        ) : (
          visibleQuestions.map((q, idx) => (
            <QuestionBlock
              key={q.id}
              q={q}
              index={session.mode === 'live' ? session.current_question_index : idx}
              answers={answersByQuestion(q.id)}
              myId={participant.id}
              canAnswer={canAnswer}
              canVote={canVote}
              onSubmit={async (text) => {
                try {
                  await postAnswer(q.id, text)
                  refetch()
                } catch {
                  toast.error('Could not submit')
                  throw new Error('failed')
                }
              }}
              onEdit={async (id, text) => {
                try {
                  await editAnswer(id, text)
                  refetch()
                } catch {
                  toast.error('Could not save changes')
                  throw new Error('failed')
                }
              }}
              onDelete={async (id) => {
                await deleteAnswer(id)
                refetch()
              }}
              onVote={handleVote}
            />
          ))
        )}

        {session.status === 'triaging' && session.mode !== 'live' && (
          <Waiting text="Thanks! The host is now grouping responses. You can still vote above." />
        )}
      </div>
    </div>
  )
}

function QuestionBlock({
  q, index, answers, myId, canAnswer, canVote, onSubmit, onEdit, onDelete, onVote,
}: {
  q: SessionQuestion
  index: number
  answers: AnswerWithVotes[]
  myId: string
  canAnswer: boolean
  canVote: boolean
  onSubmit: (text: string) => Promise<void>
  onEdit: (id: string, text: string) => Promise<void>
  onDelete: (id: string) => void
  onVote: (a: AnswerWithVotes, value: 1 | -1) => void
}) {
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const mine = answers.filter((a) => a.participant_id === myId)
  const others = answers.filter((a) => a.participant_id !== myId)

  const submit = async () => {
    if (!text.trim()) return
    setBusy(true)
    try {
      await onSubmit(text)
      setText('')
    } catch {
      /* toast handled upstream */
    } finally {
      setBusy(false)
    }
  }

  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-3">
      <div>
        <p className="text-xs font-semibold text-sweet-500">Question {index + 1}</p>
        <h3 className="text-lg font-bold text-sweet-100">{q.text}</h3>
        {q.description && <p className="text-sm text-surface-500">{q.description}</p>}
      </div>

      {canAnswer && (
        <div className="flex gap-2 items-end">
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) submit()
            }}
            placeholder="Type your answer... (⌘/Ctrl + Enter to send)"
            rows={2}
            className="flex-1 rounded-xl border border-surface-600 bg-surface-800 px-4 py-3 text-sm text-sweet-100 placeholder:text-surface-500 focus:border-sweet-500 focus:outline-none resize-none"
          />
          <Button disabled={!text.trim() || busy} onClick={submit} className="h-12">
            <Send className="h-4 w-4" />
          </Button>
        </div>
      )}

      {mine.length > 0 && (
        <div className="space-y-2">
          <p className="text-xs text-surface-500">Your answers</p>
          {mine.map((a) => (
            <MyAnswerRow key={a.id} answer={a} canEdit={canAnswer} onEdit={onEdit} onDelete={onDelete} />
          ))}
        </div>
      )}

      {others.length > 0 && (
        <div className="space-y-2">
          <p className="text-xs text-surface-500">From the team</p>
          {others.map((a) => (
            <AnswerCard key={a.id} answer={a} canVote={canVote} onVote={(v) => onVote(a, v)} />
          ))}
        </div>
      )}
    </motion.div>
  )
}

function MyAnswerRow({
  answer, canEdit, onEdit, onDelete,
}: {
  answer: AnswerWithVotes
  canEdit: boolean
  onEdit: (id: string, text: string) => Promise<void>
  onDelete: (id: string) => void
}) {
  const [editing, setEditing] = useState(false)
  const [text, setText] = useState(answer.text)
  const [busy, setBusy] = useState(false)

  // Keep the draft in sync with the latest server value while not editing.
  useEffect(() => {
    if (!editing) setText(answer.text)
  }, [answer.text, editing])

  const save = async () => {
    const next = text.trim()
    if (!next || next === answer.text) {
      setEditing(false)
      return
    }
    setBusy(true)
    try {
      await onEdit(answer.id, next)
      setEditing(false)
    } catch {
      /* toast handled upstream */
    } finally {
      setBusy(false)
    }
  }

  if (editing) {
    return (
      <div className="flex items-end gap-2">
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) save()
            if (e.key === 'Escape') {
              setText(answer.text)
              setEditing(false)
            }
          }}
          rows={2}
          autoFocus
          className="flex-1 rounded-xl border border-sweet-500 bg-surface-800 px-4 py-3 text-sm text-sweet-100 placeholder:text-surface-500 focus:outline-none resize-none"
        />
        <Button disabled={!text.trim() || busy} onClick={save} className="h-12">
          <Check className="h-4 w-4" />
        </Button>
        <button
          onClick={() => { setText(answer.text); setEditing(false) }}
          className="text-surface-500 hover:text-sweet-400 shrink-0 self-stretch px-1"
          title="Cancel"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    )
  }

  return (
    <div className="flex items-center gap-2">
      <div className="flex-1">
        <AnswerCard answer={answer} canVote={false} />
      </div>
      {canEdit && (
        <>
          <button onClick={() => setEditing(true)} className="text-surface-500 hover:text-sweet-400 shrink-0" title="Edit">
            <Pencil className="h-4 w-4" />
          </button>
          <button onClick={() => onDelete(answer.id)} className="text-surface-500 hover:text-danger shrink-0" title="Delete">
            <Trash2 className="h-4 w-4" />
          </button>
        </>
      )}
    </div>
  )
}

function Header({ title, subtitle, name, onLeave }: { title: string; subtitle: string; name: string; onLeave: () => void }) {
  return (
    <div className="sticky top-0 z-50 border-b border-surface-700 bg-surface-900/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-2xl items-center justify-between px-6 py-3">
        <div className="min-w-0">
          <p className="font-bold text-sweet-100 truncate">{title}</p>
          <p className="text-xs text-surface-500">{subtitle}</p>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <span className="text-sm text-surface-400">{name}</span>
          <button onClick={onLeave} className="text-surface-500 hover:text-sweet-400" title="Leave">
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  )
}

function Waiting({ text }: { text: string }) {
  return (
    <div className="rounded-2xl border border-surface-700 bg-surface-800/50 px-6 py-10 text-center">
      <Clock className="h-8 w-8 text-sweet-400 mx-auto mb-3" />
      <p className="text-surface-400 text-sm">{text}</p>
    </div>
  )
}

function Centered({ children }: { children: React.ReactNode }) {
  return <div className="flex flex-1 items-center justify-center px-6 py-12">{children}</div>
}

import { useEffect, useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import {
  DndContext, closestCenter, KeyboardSensor, PointerSensor, useSensor, useSensors,
  type DragEndEvent,
} from '@dnd-kit/core'
import {
  SortableContext, sortableKeyboardCoordinates, verticalListSortingStrategy,
  useSortable, arrayMove,
} from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { GripVertical, Trash2, Plus, Save, Rocket, ArrowLeft, Copy, Sparkles, SlidersHorizontal } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { supabase } from '@/lib/supabase'
import type { Session, SessionMode, TriageMode } from '@/lib/types'
import { cn } from '@/lib/utils'

interface EditorQuestion {
  id: string
  text: string
  description: string
}

const STARTER_QUESTIONS = [
  'What is working well with the service today?',
  'What is the most painful part of the service right now?',
  'What should we prioritize in the next quarter?',
  'Where do you think the service should be in a year?',
  'What is one thing you would change if you could?',
]

function SortableQuestion({
  q, index, onUpdate, onRemove,
}: {
  q: EditorQuestion
  index: number
  onUpdate: (id: string, updates: Partial<EditorQuestion>) => void
  onRemove: (id: string) => void
}) {
  const { attributes, listeners, setNodeRef, transform, transition } = useSortable({ id: q.id })
  const style = { transform: CSS.Transform.toString(transform), transition }

  return (
    <div ref={setNodeRef} style={style} className="rounded-xl border border-surface-600 bg-surface-800 overflow-hidden">
      <div className="flex items-start gap-3 px-4 py-3">
        <button {...attributes} {...listeners} className="cursor-grab text-surface-500 hover:text-sweet-400 shrink-0 pt-1">
          <GripVertical className="h-5 w-5" />
        </button>
        <span className="text-sm font-bold text-sweet-500 shrink-0 w-6 pt-1">{index + 1}.</span>
        <div className="flex-1 space-y-2">
          <input
            value={q.text}
            onChange={(e) => onUpdate(q.id, { text: e.target.value })}
            placeholder="Question prompt..."
            className="w-full bg-transparent text-sweet-100 font-medium text-sm focus:outline-none placeholder:text-surface-500"
          />
          <input
            value={q.description}
            onChange={(e) => onUpdate(q.id, { description: e.target.value })}
            placeholder="Optional helper text (context for the team)"
            className="w-full bg-transparent text-surface-400 text-xs focus:outline-none placeholder:text-surface-600"
          />
        </div>
        <button onClick={() => onRemove(q.id)} className="text-surface-500 hover:text-danger shrink-0 pt-1">
          <Trash2 className="h-4 w-4" />
        </button>
      </div>
    </div>
  )
}

export default function SessionEditor() {
  const { sessionId } = useParams()
  const navigate = useNavigate()
  const [session, setSession] = useState<Session | null>(null)
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [mode, setMode] = useState<SessionMode>('async')
  const [triageMode, setTriageMode] = useState<TriageMode>('manual')
  const [questions, setQuestions] = useState<EditorQuestion[]>([])
  const [saving, setSaving] = useState(false)
  const [loading, setLoading] = useState(true)

  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  )

  useEffect(() => {
    if (!sessionId) return
    const load = async () => {
      const { data: s } = await supabase.from('sessions').select('*').eq('id', sessionId).single()
      if (!s) { navigate('/dashboard'); return }
      setSession(s as Session)
      setName(s.name)
      setDescription(s.description ?? '')
      setMode(s.mode as SessionMode)
      setTriageMode(s.triage_mode as TriageMode)

      const { data: qs } = await supabase
        .from('session_questions')
        .select('*')
        .eq('session_id', sessionId)
        .order('sort_order')

      if (qs) {
        setQuestions(qs.map((q: Record<string, unknown>) => ({
          id: q.id as string,
          text: q.text as string,
          description: (q.description as string) ?? '',
        })))
      }
      setLoading(false)
    }
    load()
  }, [sessionId, navigate])

  const addQuestion = (text = '') => {
    setQuestions((prev) => [...prev, { id: `new-${Date.now()}-${Math.random()}`, text, description: '' }])
  }
  const addStarters = () => STARTER_QUESTIONS.forEach((t) => addQuestion(t))

  const updateQuestion = (id: string, updates: Partial<EditorQuestion>) => {
    setQuestions((prev) => prev.map((q) => (q.id === id ? { ...q, ...updates } : q)))
  }
  const removeQuestion = (id: string) => setQuestions((prev) => prev.filter((q) => q.id !== id))

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event
    if (!over || active.id === over.id) return
    setQuestions((items) => {
      const oldIndex = items.findIndex((i) => i.id === active.id)
      const newIndex = items.findIndex((i) => i.id === over.id)
      return arrayMove(items, oldIndex, newIndex)
    })
  }

  const persist = async () => {
    if (!sessionId) return
    await supabase.from('sessions').update({
      name, description, mode, triage_mode: triageMode, updated_at: new Date().toISOString(),
    }).eq('id', sessionId)

    await supabase.from('session_questions').delete().eq('session_id', sessionId)

    const rows = questions
      .filter((q) => q.text.trim())
      .map((q, i) => ({ session_id: sessionId, sort_order: i, text: q.text.trim(), description: q.description.trim() }))

    if (rows.length > 0) await supabase.from('session_questions').insert(rows)

    const { data: saved } = await supabase
      .from('session_questions')
      .select('*')
      .eq('session_id', sessionId)
      .order('sort_order')

    if (saved) {
      setQuestions(saved.map((q: Record<string, unknown>) => ({
        id: q.id as string,
        text: q.text as string,
        description: (q.description as string) ?? '',
      })))
    }
  }

  const save = async () => {
    setSaving(true)
    await persist()
    setSaving(false)
  }

  const publish = async () => {
    setSaving(true)
    await persist()
    await supabase.from('sessions').update({ status: 'collecting' }).eq('id', sessionId)
    setSaving(false)
    if (session) navigate(`/s/${session.code}/host`)
  }

  if (loading) {
    return (
      <div className="flex flex-1 items-center justify-center">
        <div className="animate-pulse text-sweet-400 text-lg">Loading...</div>
      </div>
    )
  }

  return (
    <div className="flex flex-1 flex-col">
      <div className="sticky top-0 z-50 border-b border-surface-700 bg-surface-900/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-4 px-6 py-3">
          <div className="flex items-center gap-3 min-w-0">
            <Button size="sm" variant="ghost" onClick={() => navigate('/dashboard')}>
              <ArrowLeft className="h-4 w-4" />
            </Button>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="text-lg font-bold bg-transparent text-sweet-100 focus:outline-none border-b border-transparent focus:border-sweet-500 transition-colors min-w-0"
              placeholder="Session name"
            />
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {session && (
              <button
                onClick={() => navigator.clipboard.writeText(`${window.location.origin}/s/${session.code}`)}
                className="flex items-center gap-1 text-xs text-surface-500 hover:text-sweet-400 font-mono"
              >
                {session.code} <Copy className="h-3 w-3" />
              </button>
            )}
            <Button size="sm" variant="secondary" disabled={saving} onClick={save}>
              <Save className="mr-1 h-4 w-4" /> {saving ? 'Saving...' : 'Save'}
            </Button>
            <Button size="sm" disabled={questions.length === 0 || saving} onClick={publish}>
              <Rocket className="mr-1 h-4 w-4" /> Publish
            </Button>
          </div>
        </div>
      </div>

      <div className="mx-auto w-full max-w-3xl px-6 py-6 space-y-5">
        <textarea
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Describe this feedback round for your team (optional)..."
          rows={2}
          className="w-full rounded-xl border border-surface-600 bg-surface-800 px-4 py-3 text-sm text-sweet-100 placeholder:text-surface-500 focus:border-sweet-500 focus:outline-none resize-none"
        />

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-2">
            <label className="text-xs text-surface-400">Participation</label>
            <div className="flex gap-2">
              <PillToggle active={mode === 'async'} onClick={() => setMode('async')}>Async</PillToggle>
              <PillToggle active={mode === 'live'} onClick={() => setMode('live')}>Live</PillToggle>
            </div>
          </div>
          <div className="space-y-2">
            <label className="text-xs text-surface-400">Triage method</label>
            <div className="flex gap-2">
              <PillToggle active={triageMode === 'manual'} onClick={() => setTriageMode('manual')}>
                <SlidersHorizontal className="h-3.5 w-3.5" /> Manual
              </PillToggle>
              <PillToggle active={triageMode === 'ai'} onClick={() => setTriageMode('ai')}>
                <Sparkles className="h-3.5 w-3.5" /> AI
              </PillToggle>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between pt-2">
          <h3 className="text-lg font-bold text-sweet-300">Questions ({questions.length})</h3>
          <div className="flex items-center gap-2">
            {questions.length === 0 && (
              <Button size="sm" variant="ghost" onClick={addStarters}>Use starter set</Button>
            )}
            <Button size="sm" variant="secondary" onClick={() => addQuestion()}>
              <Plus className="mr-1 h-4 w-4" /> Add
            </Button>
          </div>
        </div>

        {questions.length === 0 ? (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="text-center py-12 space-y-2">
            <p className="text-surface-500">No questions yet.</p>
            <p className="text-surface-500 text-sm">Add your own, or load a starter set of service-feedback prompts.</p>
          </motion.div>
        ) : (
          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
            <SortableContext items={questions.map((q) => q.id)} strategy={verticalListSortingStrategy}>
              <div className="space-y-2">
                {questions.map((q, i) => (
                  <SortableQuestion key={q.id} q={q} index={i} onUpdate={updateQuestion} onRemove={removeQuestion} />
                ))}
              </div>
            </SortableContext>
          </DndContext>
        )}
      </div>
    </div>
  )
}

function PillToggle({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium border transition-all',
        active
          ? 'border-sweet-500 bg-sweet-500/10 text-sweet-200'
          : 'border-surface-600 bg-surface-700/40 text-surface-400 hover:border-surface-500'
      )}
    >
      {children}
    </button>
  )
}

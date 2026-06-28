import { useEffect, useState } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import { Plus, Settings, Trash2, Copy, LogOut, SlidersHorizontal, Sparkles, X } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/hooks/useAuth'
import type { Session, SessionMode, TriageMode } from '@/lib/types'
import { cn } from '@/lib/utils'

const STATUS_COLORS: Record<string, string> = {
  draft: 'bg-surface-600 text-surface-300',
  collecting: 'bg-sweet-500/20 text-sweet-300',
  triaging: 'bg-amber-500/20 text-amber-300',
  published: 'bg-success/20 text-success',
  closed: 'bg-surface-700 text-surface-500',
}

export default function Dashboard() {
  const { user, signOut } = useAuth()
  const navigate = useNavigate()
  const [sessions, setSessions] = useState<Session[]>([])
  const [loading, setLoading] = useState(true)
  const [showCreate, setShowCreate] = useState(false)
  const [creating, setCreating] = useState(false)

  const [name, setName] = useState('')
  const [mode, setMode] = useState<SessionMode>('async')
  const [triageMode, setTriageMode] = useState<TriageMode>('manual')

  useEffect(() => {
    if (!user) return
    supabase
      .from('sessions')
      .select('*')
      .eq('organizer_id', user.id)
      .order('created_at', { ascending: false })
      .then(({ data }) => {
        if (data) setSessions(data as Session[])
        setLoading(false)
      })
  }, [user])

  const createSession = async () => {
    if (!user || !name.trim()) return
    setCreating(true)
    const { data: code } = await supabase.rpc('generate_session_code')
    const { data, error } = await supabase
      .from('sessions')
      .insert({
        organizer_id: user.id,
        code: code as string,
        name: name.trim(),
        status: 'draft',
        mode,
        triage_mode: triageMode,
      })
      .select()
      .single()
    setCreating(false)
    if (error) {
      console.error(error)
      return
    }
    navigate(`/dashboard/${data.id}/edit`)
  }

  const deleteSession = async (id: string) => {
    if (!confirm('Delete this session and all its data?')) return
    await supabase.from('sessions').delete().eq('id', id)
    setSessions((s) => s.filter((x) => x.id !== id))
  }

  const copyLink = (code: string) => {
    navigator.clipboard.writeText(`${window.location.origin}/s/${code}`)
  }

  return (
    <div className="flex flex-1 flex-col">
      <div className="sticky top-0 z-50 border-b border-surface-700 bg-surface-900/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-6 py-3">
          <Link to="/" className="text-lg font-bold text-sweet-400">TeamPulse</Link>
          <div className="flex items-center gap-3">
            <span className="text-sm text-surface-500">{user?.email}</span>
            <Button size="sm" variant="ghost" onClick={() => signOut().then(() => navigate('/'))}>
              <LogOut className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </div>

      <div className="mx-auto w-full max-w-3xl px-6 py-8 space-y-6">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-bold text-sweet-100">My Sessions</h1>
          <Button onClick={() => setShowCreate(true)}>
            <Plus className="mr-2 h-4 w-4" /> New Session
          </Button>
        </div>

        {loading ? (
          <div className="animate-pulse text-sweet-400 text-center py-12">Loading...</div>
        ) : sessions.length === 0 ? (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="text-center py-16 space-y-4"
          >
            <div className="text-6xl">📡</div>
            <p className="text-surface-500">No sessions yet. Create your first feedback round!</p>
          </motion.div>
        ) : (
          <div className="space-y-3">
            {sessions.map((s) => (
              <motion.div
                key={s.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="flex items-center justify-between rounded-xl border border-surface-600 bg-surface-800 px-5 py-4"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-3">
                    <span className="font-semibold text-sweet-100">{s.name}</span>
                    <span className={cn('text-xs font-medium px-2 py-0.5 rounded-full', STATUS_COLORS[s.status] ?? STATUS_COLORS.draft)}>
                      {s.status}
                    </span>
                  </div>
                  <div className="flex items-center gap-3 text-sm text-surface-500">
                    <span className="font-mono">{s.code}</span>
                    <button onClick={() => copyLink(s.code)} className="hover:text-sweet-400 transition-colors">
                      <Copy className="h-3.5 w-3.5" />
                    </button>
                    <span className="flex items-center gap-1">
                      {s.triage_mode === 'ai'
                        ? <><Sparkles className="h-3 w-3" /> AI triage</>
                        : <><SlidersHorizontal className="h-3 w-3" /> Manual triage</>}
                    </span>
                    <span className="uppercase text-[10px] tracking-wide">{s.mode}</span>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Button size="sm" variant="secondary" onClick={() => navigate(`/dashboard/${s.id}/edit`)}>
                    <Settings className="mr-1 h-4 w-4" /> Edit
                  </Button>
                  {s.status !== 'draft' && (
                    <Button size="sm" onClick={() => navigate(`/s/${s.code}/host`)}>
                      Console
                    </Button>
                  )}
                  {s.status === 'draft' && (
                    <Button size="sm" variant="danger" onClick={() => deleteSession(s.id)}>
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  )}
                </div>
              </motion.div>
            ))}
          </div>
        )}
      </div>

      <AnimatePresence>
        {showCreate && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-surface-900/80 backdrop-blur-sm px-6"
            onClick={() => setShowCreate(false)}
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md space-y-5 rounded-2xl border border-surface-600 bg-surface-800 p-6"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-xl font-bold text-sweet-100">New feedback session</h2>
                <button onClick={() => setShowCreate(false)} className="text-surface-500 hover:text-sweet-300">
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="space-y-2">
                <label className="text-xs text-surface-400">Session name</label>
                <Input
                  placeholder="e.g. Q3 Service Health Check"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  autoFocus
                  onKeyDown={(e) => e.key === 'Enter' && createSession()}
                />
              </div>

              <div className="space-y-2">
                <label className="text-xs text-surface-400">How will the team answer?</label>
                <div className="grid grid-cols-2 gap-2">
                  <ChoiceCard
                    active={mode === 'async'}
                    title="Async"
                    desc="Answer anytime via link"
                    onClick={() => setMode('async')}
                  />
                  <ChoiceCard
                    active={mode === 'live'}
                    title="Live"
                    desc="Question-by-question, host-driven"
                    onClick={() => setMode('live')}
                  />
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-xs text-surface-400">How will you triage answers?</label>
                <div className="grid grid-cols-2 gap-2">
                  <ChoiceCard
                    active={triageMode === 'manual'}
                    title="Manual"
                    desc="Drag-drop merge + voting"
                    onClick={() => setTriageMode('manual')}
                  />
                  <ChoiceCard
                    active={triageMode === 'ai'}
                    title="AI"
                    desc="LLM groups + finds unique takes"
                    onClick={() => setTriageMode('ai')}
                  />
                </div>
              </div>

              <Button className="w-full" disabled={!name.trim() || creating} onClick={createSession}>
                {creating ? 'Creating...' : 'Create & add questions'}
              </Button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

function ChoiceCard({ active, title, desc, onClick }: { active: boolean; title: string; desc: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'rounded-xl border px-4 py-3 text-left transition-all',
        active
          ? 'border-sweet-500 bg-sweet-500/10'
          : 'border-surface-600 bg-surface-700/40 hover:border-surface-500'
      )}
    >
      <div className="text-sm font-semibold text-sweet-100">{title}</div>
      <div className="text-xs text-surface-400">{desc}</div>
    </button>
  )
}

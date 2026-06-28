import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from '@/lib/supabase'
import type {
  Session, SessionQuestion, Answer, Vote, Cluster, Participant,
} from '@/lib/types'

export interface SessionData {
  session: Session | null
  questions: SessionQuestion[]
  answers: Answer[]
  votes: Vote[]
  clusters: Cluster[]
  participants: Participant[]
}

const empty: SessionData = {
  session: null, questions: [], answers: [], votes: [], clusters: [], participants: [],
}

// Loads a full session (by code) and keeps answers/votes/clusters/participants
// live via Postgres change subscriptions. Used by both the host console and the
// participant view.
export function useSessionData(code: string) {
  const [data, setData] = useState<SessionData>(empty)
  const [loading, setLoading] = useState(true)
  const sessionIdRef = useRef<string | null>(null)

  const refetch = useCallback(async () => {
    const { data: session } = await supabase
      .from('sessions')
      .select('*')
      .eq('code', code)
      .single()

    if (!session) {
      sessionIdRef.current = null
      setData(empty)
      setLoading(false)
      return
    }
    const sid = session.id as string
    sessionIdRef.current = sid

    const [q, a, v, c, p] = await Promise.all([
      supabase.from('session_questions').select('*').eq('session_id', sid).order('sort_order'),
      supabase.from('answers').select('*').eq('session_id', sid).order('created_at'),
      supabase.from('votes').select('*').eq('session_id', sid),
      supabase.from('clusters').select('*').eq('session_id', sid).order('sort_order'),
      supabase.from('participants').select('*').eq('session_id', sid).order('created_at'),
    ])

    setData({
      session: session as Session,
      questions: (q.data as SessionQuestion[]) ?? [],
      answers: (a.data as Answer[]) ?? [],
      votes: (v.data as Vote[]) ?? [],
      clusters: (c.data as Cluster[]) ?? [],
      participants: (p.data as Participant[]) ?? [],
    })
    setLoading(false)
  }, [code])

  useEffect(() => {
    refetch()

    // A single channel listening to every table scoped to this session code.
    // We refetch on any change — simple and robust for the modest data volumes here.
    const channel = supabase
      .channel(`session-data-${code}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'answers' }, () => maybeRefetch())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'votes' }, () => maybeRefetch())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'clusters' }, () => maybeRefetch())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'participants' }, () => maybeRefetch())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'sessions' }, () => maybeRefetch())
      .subscribe()

    let timer: ReturnType<typeof setTimeout> | null = null
    function maybeRefetch() {
      // Debounce bursts of changes into a single refetch.
      if (timer) clearTimeout(timer)
      timer = setTimeout(() => { refetch() }, 250)
    }

    // Polling fallback: realtime can be unavailable (publication not configured,
    // realtime disabled, dropped socket). Periodically refetch so the host always
    // sees new responses, participants see their own posts, and live-mode question
    // navigation reflects on every client even when no realtime event arrives.
    const poll = setInterval(() => { refetch() }, 4000)

    return () => {
      if (timer) clearTimeout(timer)
      clearInterval(poll)
      supabase.removeChannel(channel)
    }
  }, [code, refetch])

  return { ...data, loading, refetch }
}

import { useCallback } from 'react'
import { supabase } from '@/lib/supabase'
import type { SessionStatus } from '@/lib/types'

// Owner-side controls for driving a session's lifecycle. Status changes
// propagate to every client through the sessions Postgres-changes subscription
// in useSessionData.
export function useSessionHost(sessionId: string) {
  const setStatus = useCallback(async (status: SessionStatus) => {
    await supabase
      .from('sessions')
      .update({ status, updated_at: new Date().toISOString() })
      .eq('id', sessionId)
  }, [sessionId])

  const setCurrentQuestion = useCallback(async (index: number) => {
    await supabase
      .from('sessions')
      .update({ current_question_index: index, updated_at: new Date().toISOString() })
      .eq('id', sessionId)
  }, [sessionId])

  const resetSession = useCallback(async () => {
    await supabase.from('votes').delete().eq('session_id', sessionId)
    await supabase.from('answers').delete().eq('session_id', sessionId)
    await supabase.from('clusters').delete().eq('session_id', sessionId)
    await supabase.from('participants').delete().eq('session_id', sessionId)
    await supabase
      .from('sessions')
      .update({ status: 'collecting', current_question_index: 0, updated_at: new Date().toISOString() })
      .eq('id', sessionId)
  }, [sessionId])

  return { setStatus, setCurrentQuestion, resetSession }
}

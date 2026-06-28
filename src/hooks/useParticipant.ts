import { useCallback, useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import type { Participant } from '@/lib/types'

function storageKey(code: string) {
  return `tp_participant_${code}`
}

// Manages an anonymous team-member identity (persisted in localStorage), and the
// actions a participant can take: join, post answers, and vote.
export function useParticipant(code: string) {
  const [participant, setParticipant] = useState<Participant | null>(() => {
    const stored = localStorage.getItem(storageKey(code))
    return stored ? (JSON.parse(stored) as Participant) : null
  })
  const [sessionId, setSessionId] = useState<string | null>(null)

  useEffect(() => {
    supabase
      .from('sessions')
      .select('id')
      .eq('code', code)
      .single()
      .then(({ data }) => {
        if (data) setSessionId(data.id as string)
      })
  }, [code])

  // Drop a cached identity if it no longer exists (e.g. session was reset).
  useEffect(() => {
    if (!participant) return
    supabase
      .from('participants')
      .select('id')
      .eq('id', participant.id)
      .maybeSingle()
      .then(({ data }) => {
        if (!data) {
          localStorage.removeItem(storageKey(code))
          setParticipant(null)
        }
      })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [participant?.id, code])

  const join = useCallback(async (name: string) => {
    if (!sessionId) throw new Error('Session not found')
    const { data, error } = await supabase
      .from('participants')
      .insert({ session_id: sessionId, name: name.trim() })
      .select()
      .single()
    if (error) throw error
    const p = data as Participant
    localStorage.setItem(storageKey(code), JSON.stringify(p))
    setParticipant(p)
    return p
  }, [code, sessionId])

  const postAnswer = useCallback(async (questionId: string, text: string) => {
    if (!participant || !sessionId) throw new Error('Not joined')
    const { error } = await supabase.from('answers').insert({
      session_id: sessionId,
      question_id: questionId,
      participant_id: participant.id,
      text: text.trim(),
    })
    if (error) throw error
    await supabase
      .from('participants')
      .update({ last_active_at: new Date().toISOString() })
      .eq('id', participant.id)
  }, [participant, sessionId])

  const editAnswer = useCallback(async (answerId: string, text: string) => {
    if (!participant) throw new Error('Not joined')
    const { error } = await supabase
      .from('answers')
      .update({ text: text.trim() })
      .eq('id', answerId)
      .eq('participant_id', participant.id)
    if (error) throw error
  }, [participant])

  const deleteAnswer = useCallback(async (answerId: string) => {
    if (!participant) return
    await supabase.from('answers').delete().eq('id', answerId).eq('participant_id', participant.id)
  }, [participant])

  // Toggle a vote: clicking the same direction again clears it.
  const vote = useCallback(async (answerId: string, value: 1 | -1, currentVote: 1 | -1 | 0) => {
    if (!participant || !sessionId) throw new Error('Not joined')
    if (currentVote === value) {
      await supabase
        .from('votes')
        .delete()
        .eq('answer_id', answerId)
        .eq('participant_id', participant.id)
      return
    }
    await supabase.from('votes').upsert(
      { session_id: sessionId, answer_id: answerId, participant_id: participant.id, value },
      { onConflict: 'answer_id,participant_id' }
    )
  }, [participant, sessionId])

  const logout = useCallback(() => {
    localStorage.removeItem(storageKey(code))
    setParticipant(null)
  }, [code])

  return { participant, sessionId, join, postAnswer, editAnswer, deleteAnswer, vote, logout }
}

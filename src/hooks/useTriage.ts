import { useCallback } from 'react'
import { supabase } from '@/lib/supabase'
import type { Cluster } from '@/lib/types'

// Triage actions shared by the manual board and the AI flow. Manual grouping
// just mutates clusters + answers.cluster_id; the AI flow defers to an Edge
// Function and then the same data lands back through realtime.
export function useTriage(sessionId: string) {
  const createCluster = useCallback(
    async (questionId: string, label = 'New group', sortOrder = 0): Promise<Cluster | null> => {
      const { data } = await supabase
        .from('clusters')
        .insert({ session_id: sessionId, question_id: questionId, label, source: 'manual', sort_order: sortOrder })
        .select()
        .single()
      return (data as Cluster) ?? null
    },
    [sessionId]
  )

  const renameCluster = useCallback(async (clusterId: string, label: string) => {
    await supabase.from('clusters').update({ label }).eq('id', clusterId)
  }, [])

  const updateClusterSummary = useCallback(async (clusterId: string, summary: string) => {
    await supabase.from('clusters').update({ summary }).eq('id', clusterId)
  }, [])

  const deleteCluster = useCallback(async (clusterId: string) => {
    // answers.cluster_id is ON DELETE SET NULL, so cards return to the unsorted pile.
    await supabase.from('clusters').delete().eq('id', clusterId)
  }, [])

  const assignAnswer = useCallback(async (answerId: string, clusterId: string | null) => {
    await supabase.from('answers').update({ cluster_id: clusterId }).eq('id', answerId)
  }, [])

  const setUnique = useCallback(async (answerId: string, isUnique: boolean) => {
    await supabase.from('answers').update({ is_unique: isUnique }).eq('id', answerId)
  }, [])

  const clearTriage = useCallback(async (questionId: string) => {
    await supabase.from('answers').update({ cluster_id: null, is_unique: false }).eq('question_id', questionId)
    await supabase.from('clusters').delete().eq('question_id', questionId)
  }, [])

  // Invokes the Supabase Edge Function that calls Gemini. Omitting questionId
  // triages every question in the session with a single Gemini API call, which
  // keeps us well under free-tier rate limits.
  const runAiTriage = useCallback(async (questionId?: string) => {
    const { data, error } = await supabase.functions.invoke('triage', {
      body: questionId
        ? { session_id: sessionId, question_id: questionId }
        : { session_id: sessionId },
    })
    if (error) throw error
    return data
  }, [sessionId])

  return {
    createCluster, renameCluster, updateClusterSummary, deleteCluster,
    assignAnswer, setUnique, clearTriage, runAiTriage,
  }
}

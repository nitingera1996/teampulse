// Session lifecycle
export type SessionStatus = 'draft' | 'collecting' | 'triaging' | 'published' | 'closed'
export type SessionMode = 'async' | 'live'
export type TriageMode = 'manual' | 'ai'

export interface Session {
  id: string
  organizer_id: string
  code: string
  name: string
  description: string
  status: SessionStatus
  mode: SessionMode
  triage_mode: TriageMode
  current_question_index: number
  settings: Record<string, unknown>
  created_at: string
  updated_at: string
}

export interface SessionQuestion {
  id: string
  session_id: string
  sort_order: number
  text: string
  description: string
  created_at: string
}

export interface Participant {
  id: string
  session_id: string
  name: string
  last_active_at: string
  created_at: string
}

export interface Cluster {
  id: string
  session_id: string
  question_id: string
  label: string
  summary: string | null
  source: 'manual' | 'ai'
  sort_order: number
  created_at: string
}

export interface Answer {
  id: string
  session_id: string
  question_id: string
  participant_id: string | null
  text: string
  cluster_id: string | null
  is_unique: boolean
  created_at: string
}

export interface Vote {
  id: string
  answer_id: string
  participant_id: string
  value: 1 | -1
  created_at: string
}

// Derived view of an answer with its vote tallies and (optionally) the current
// participant's own vote.
export interface AnswerWithVotes extends Answer {
  up: number
  down: number
  score: number
  my_vote: 1 | -1 | 0
  author_name?: string
}

// Broadcast payload for live status changes
export interface SessionBroadcast {
  status: SessionStatus
  current_question_index: number
}

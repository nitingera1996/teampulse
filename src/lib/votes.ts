import type { Answer, Vote, Participant, AnswerWithVotes } from './types'

// Combine raw answers + votes into a tally-augmented view, sorted by score desc.
export function tallyAnswers(
  answers: Answer[],
  votes: Vote[],
  myParticipantId: string | null,
  participants: Participant[] = []
): AnswerWithVotes[] {
  const up = new Map<string, number>()
  const down = new Map<string, number>()
  const mine = new Map<string, 1 | -1>()

  for (const v of votes) {
    if (v.value === 1) up.set(v.answer_id, (up.get(v.answer_id) ?? 0) + 1)
    else down.set(v.answer_id, (down.get(v.answer_id) ?? 0) + 1)
    if (myParticipantId && v.participant_id === myParticipantId) {
      mine.set(v.answer_id, v.value)
    }
  }

  const nameById = new Map(participants.map((p) => [p.id, p.name]))

  const enriched = answers.map<AnswerWithVotes>((a) => {
    const u = up.get(a.id) ?? 0
    const d = down.get(a.id) ?? 0
    return {
      ...a,
      up: u,
      down: d,
      score: u - d,
      my_vote: mine.get(a.id) ?? 0,
      author_name: a.participant_id ? nameById.get(a.participant_id) : undefined,
    }
  })

  return enriched.sort((a, b) => b.score - a.score || a.created_at.localeCompare(b.created_at))
}

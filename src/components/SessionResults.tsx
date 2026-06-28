import { Sparkles, Layers } from 'lucide-react'
import { motion } from 'framer-motion'
import { AnswerCard } from '@/components/AnswerCard'
import type { SessionQuestion, Cluster, AnswerWithVotes } from '@/lib/types'

interface Props {
  questions: SessionQuestion[]
  clusters: Cluster[]
  answersByQuestion: (questionId: string) => AnswerWithVotes[]
}

// Read-only published view: per question, the grouped clusters (with optional AI
// summary), a "Unique perspectives" rail, and any still-ungrouped answers.
export function SessionResults({ questions, clusters, answersByQuestion }: Props) {
  return (
    <div className="space-y-10">
      {questions.map((q, qi) => {
        const answers = answersByQuestion(q.id)
        const qClusters = clusters
          .filter((c) => c.question_id === q.id)
          .sort((a, b) => a.sort_order - b.sort_order)
        const unique = answers.filter((a) => a.is_unique && !a.cluster_id)
        const ungrouped = answers.filter((a) => !a.cluster_id && !a.is_unique)

        return (
          <motion.section
            key={q.id}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: qi * 0.03 }}
            className="space-y-4"
          >
            <div>
              <p className="text-xs font-semibold text-sweet-500">Question {qi + 1}</p>
              <h3 className="text-xl font-bold text-sweet-100">{q.text}</h3>
            </div>

            {qClusters.length === 0 && unique.length === 0 && ungrouped.length === 0 && (
              <p className="text-sm text-surface-500">No responses.</p>
            )}

            <div className="grid gap-4 md:grid-cols-2">
              {qClusters.map((c) => {
                const members = answers
                  .filter((a) => a.cluster_id === c.id)
                  .sort((a, b) => b.score - a.score)
                return (
                  <div key={c.id} className="rounded-2xl border border-surface-600 bg-surface-800/50 p-4 space-y-3">
                    <div className="flex items-start gap-2">
                      <Layers className="h-4 w-4 text-sweet-400 mt-1 shrink-0" />
                      <div>
                        <h4 className="font-semibold text-sweet-100">{c.label}</h4>
                        <p className="text-xs text-surface-500">
                          {members.length} {members.length === 1 ? 'response' : 'responses'}
                          {c.source === 'ai' && ' · AI grouped'}
                        </p>
                      </div>
                    </div>
                    {c.summary && (
                      <p className="text-sm text-surface-300 italic border-l-2 border-sweet-600 pl-3">{c.summary}</p>
                    )}
                    <div className="space-y-2">
                      {members.map((a) => <AnswerCard key={a.id} answer={a} />)}
                    </div>
                  </div>
                )
              })}
            </div>

            {unique.length > 0 && (
              <div className="rounded-2xl border border-accent/30 bg-accent/5 p-4 space-y-3">
                <div className="flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-accent" />
                  <h4 className="font-semibold text-sweet-100">Unique perspectives</h4>
                </div>
                <div className="grid gap-2 md:grid-cols-2">
                  {unique.map((a) => <AnswerCard key={a.id} answer={a} />)}
                </div>
              </div>
            )}

            {ungrouped.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs text-surface-500">Ungrouped</p>
                <div className="grid gap-2 md:grid-cols-2">
                  {ungrouped.map((a) => <AnswerCard key={a.id} answer={a} />)}
                </div>
              </div>
            )}
          </motion.section>
        )
      })}
    </div>
  )
}

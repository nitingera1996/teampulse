import { useState } from 'react'
import {
  DndContext, PointerSensor, useSensor, useSensors, useDraggable, useDroppable,
  type DragEndEvent, type DragStartEvent, DragOverlay,
} from '@dnd-kit/core'
import { Plus, Trash2, Sparkles, Layers, Inbox, GripVertical } from 'lucide-react'
import { useTriage } from '@/hooks/useTriage'
import type { AnswerWithVotes, Cluster, SessionQuestion } from '@/lib/types'
import { cn } from '@/lib/utils'

interface Props {
  question: SessionQuestion
  answers: AnswerWithVotes[]
  clusters: Cluster[]
  sessionId: string
}

const UNSORTED = 'unsorted'
const UNIQUE = 'unique'

export function TriageBoard({ question, answers, clusters, sessionId }: Props) {
  const triage = useTriage(sessionId)
  const [activeId, setActiveId] = useState<string | null>(null)
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }))

  const qClusters = clusters
    .filter((c) => c.question_id === question.id)
    .sort((a, b) => a.sort_order - b.sort_order)

  const unsorted = answers.filter((a) => !a.cluster_id && !a.is_unique)
  const unique = answers.filter((a) => a.is_unique && !a.cluster_id)
  const byCluster = (cid: string) => answers.filter((a) => a.cluster_id === cid)

  const activeAnswer = answers.find((a) => a.id === activeId) ?? null

  const onDragStart = (e: DragStartEvent) => setActiveId(e.active.id as string)

  const onDragEnd = async (e: DragEndEvent) => {
    setActiveId(null)
    const { active, over } = e
    if (!over) return
    const answerId = active.id as string
    const target = over.id as string
    const current = answers.find((a) => a.id === answerId)
    if (!current) return

    if (target === UNIQUE) {
      if (current.is_unique && !current.cluster_id) return
      await triage.assignAnswer(answerId, null)
      await triage.setUnique(answerId, true)
    } else if (target === UNSORTED) {
      if (!current.cluster_id && !current.is_unique) return
      await triage.assignAnswer(answerId, null)
      await triage.setUnique(answerId, false)
    } else {
      if (current.cluster_id === target) return
      await triage.assignAnswer(answerId, target)
      await triage.setUnique(answerId, false)
    }
  }

  const addCluster = () => triage.createCluster(question.id, 'New group', qClusters.length)

  return (
    <DndContext sensors={sensors} onDragStart={onDragStart} onDragEnd={onDragEnd}>
      <div className="flex gap-4 overflow-x-auto pb-4">
        {/* Unsorted intake */}
        <Column id={UNSORTED} title="Unsorted" icon={<Inbox className="h-4 w-4" />} count={unsorted.length}>
          {unsorted.map((a) => <DraggableCard key={a.id} answer={a} />)}
          {unsorted.length === 0 && <EmptyHint text="Everything is triaged" />}
        </Column>

        {/* Clusters */}
        {qClusters.map((c) => (
          <ClusterColumn
            key={c.id}
            cluster={c}
            answers={byCluster(c.id)}
            onRename={(label) => triage.renameCluster(c.id, label)}
            onDelete={() => triage.deleteCluster(c.id)}
          />
        ))}

        {/* Unique perspectives */}
        <Column
          id={UNIQUE}
          title="Unique perspectives"
          icon={<Sparkles className="h-4 w-4 text-accent" />}
          count={unique.length}
          accent
        >
          {unique.map((a) => <DraggableCard key={a.id} answer={a} />)}
          {unique.length === 0 && <EmptyHint text="Drag standout takes here" />}
        </Column>

        {/* Add cluster */}
        <div className="shrink-0 w-72">
          <button
            onClick={addCluster}
            className="flex h-full min-h-[120px] w-full flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-surface-600 text-surface-500 hover:border-sweet-500 hover:text-sweet-400 transition-colors"
          >
            <Plus className="h-6 w-6" />
            <span className="text-sm font-medium">Add group</span>
          </button>
        </div>
      </div>

      <DragOverlay>
        {activeAnswer ? (
          <div className="w-64 rotate-2 rounded-xl border border-sweet-500 bg-surface-700 p-3 text-sm text-sweet-100 shadow-2xl">
            {activeAnswer.text}
          </div>
        ) : null}
      </DragOverlay>
    </DndContext>
  )
}

function Column({
  id, title, icon, count, accent, children,
}: {
  id: string
  title: string
  icon: React.ReactNode
  count: number
  accent?: boolean
  children: React.ReactNode
}) {
  const { setNodeRef, isOver } = useDroppable({ id })
  return (
    <div
      ref={setNodeRef}
      className={cn(
        'shrink-0 w-72 rounded-2xl border bg-surface-800/50 p-3 transition-colors',
        accent ? 'border-accent/30' : 'border-surface-600',
        isOver && 'border-sweet-500 bg-sweet-500/5'
      )}
    >
      <div className="flex items-center gap-2 px-1 pb-2">
        {icon}
        <span className="text-sm font-semibold text-sweet-100 flex-1 truncate">{title}</span>
        <span className="text-xs text-surface-500">{count}</span>
      </div>
      <div className="space-y-2 min-h-[60px]">{children}</div>
    </div>
  )
}

function ClusterColumn({
  cluster, answers, onRename, onDelete,
}: {
  cluster: Cluster
  answers: AnswerWithVotes[]
  onRename: (label: string) => void
  onDelete: () => void
}) {
  const { setNodeRef, isOver } = useDroppable({ id: cluster.id })
  const [label, setLabel] = useState(cluster.label)

  return (
    <div
      ref={setNodeRef}
      className={cn(
        'shrink-0 w-72 rounded-2xl border bg-surface-800/50 p-3 transition-colors',
        cluster.source === 'ai' ? 'border-sweet-700' : 'border-surface-600',
        isOver && 'border-sweet-500 bg-sweet-500/5'
      )}
    >
      <div className="flex items-center gap-2 px-1 pb-2">
        <Layers className="h-4 w-4 text-sweet-400 shrink-0" />
        <input
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          onBlur={() => label !== cluster.label && onRename(label)}
          onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
          className="flex-1 min-w-0 bg-transparent text-sm font-semibold text-sweet-100 focus:outline-none border-b border-transparent focus:border-sweet-500"
        />
        <span className="text-xs text-surface-500">{answers.length}</span>
        <button onClick={onDelete} className="text-surface-500 hover:text-danger shrink-0" title="Delete group">
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      </div>
      {cluster.summary && (
        <p className="px-1 pb-2 text-xs italic text-surface-400">{cluster.summary}</p>
      )}
      <div className="space-y-2 min-h-[60px]">
        {answers
          .sort((a, b) => b.score - a.score)
          .map((a) => <DraggableCard key={a.id} answer={a} />)}
        {answers.length === 0 && <EmptyHint text="Drop answers here" />}
      </div>
    </div>
  )
}

function DraggableCard({ answer }: { answer: AnswerWithVotes }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: answer.id })
  return (
    <div
      ref={setNodeRef}
      className={cn(
        'flex items-start gap-2 rounded-xl border border-surface-600 bg-surface-800 p-2.5',
        isDragging && 'opacity-30'
      )}
    >
      <button
        {...attributes}
        {...listeners}
        className="cursor-grab text-surface-500 hover:text-sweet-400 shrink-0 mt-0.5 touch-none"
      >
        <GripVertical className="h-4 w-4" />
      </button>
      <div className="flex-1 min-w-0">
        <p className="text-sm text-sweet-100 break-words whitespace-pre-wrap">{answer.text}</p>
        <div className="mt-1 flex items-center gap-2 text-xs text-surface-500">
          <span className={cn('font-semibold', answer.score > 0 ? 'text-sweet-400' : answer.score < 0 ? 'text-danger' : '')}>
            {answer.score >= 0 ? `+${answer.score}` : answer.score}
          </span>
          {answer.author_name && <span>· {answer.author_name}</span>}
        </div>
      </div>
    </div>
  )
}

function EmptyHint({ text }: { text: string }) {
  return <div className="rounded-lg border border-dashed border-surface-700 py-4 text-center text-xs text-surface-600">{text}</div>
}

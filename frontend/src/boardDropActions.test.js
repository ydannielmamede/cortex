import { describe, expect, it } from 'vitest'
import { getBoardColumnId, resolveBoardDrop } from './boardDropActions.js'
import { isCompletedTaskVisible } from './boardFilters.js'
import { getDropAnimationConfig } from './motion.js'

const statuses = ['A fazer', 'Em andamento', 'Concluído']
const categories = [
  { id: 1, name: 'Casa', color: '#65A30D' },
  { id: 2, name: 'Faculdade', color: '#4F46E5' },
]

const baseTask = {
  id: 42,
  title: 'Revisar entrega',
  status: 'A fazer',
  category: categories[0],
  category_id: 1,
  completed_at: null,
}

describe('boardDropActions', () => {
  it('builds the source column id for status and category board modes', () => {
    expect(getBoardColumnId(baseTask, 'status')).toBe('status:A fazer')
    expect(getBoardColumnId(baseTask, 'category')).toBe('category:1:status:A fazer')
  })

  it('ignores drops onto the same column or outside valid columns', () => {
    expect(resolveBoardDrop({ task: baseTask, targetId: 'status:A fazer', statuses, categories })).toBeNull()
    expect(resolveBoardDrop({ task: baseTask, targetId: 'category:1:status:A fazer', statuses, categories })).toBeNull()
    expect(resolveBoardDrop({ task: baseTask, targetId: '', statuses, categories })).toBeNull()
  })

  it('produces an optimistic completed task visible immediately in today completed column', () => {
    const nowIso = '2026-12-04T14:30:00.000Z'
    const resolved = resolveBoardDrop({
      task: baseTask,
      targetId: 'status:Concluído',
      statuses,
      categories,
      nowIso,
    })

    expect(resolved).toEqual({
      statusChanged: true,
      categoryChanged: false,
      patch: { status: 'Concluído' },
      optimisticTask: {
        ...baseTask,
        status: 'Concluído',
        completed_at: nowIso,
      },
    })
    expect(isCompletedTaskVisible(resolved.optimisticTask, 'relevant', '2026-12-04')).toBe(true)
  })

  it('updates both category and status optimistically in category-lane mode and clears completed_at on reopen', () => {
    const completedTask = {
      ...baseTask,
      status: 'Concluído',
      completed_at: '2026-12-04T10:00:00.000Z',
    }
    const resolved = resolveBoardDrop({
      task: completedTask,
      targetId: 'category:2:status:Em andamento',
      statuses,
      categories,
    })

    expect(resolved).toEqual({
      statusChanged: true,
      categoryChanged: true,
      patch: { status: 'Em andamento', category_id: 2 },
      optimisticTask: {
        ...completedTask,
        status: 'Em andamento',
        category: categories[1],
        category_id: 2,
        completed_at: null,
      },
    })
  })

  it('disables drop animation duration under reduced motion and keeps compositor keyframes otherwise', () => {
    expect(getDropAnimationConfig(true)).toEqual({ duration: 0 })
    const normal = getDropAnimationConfig(false)
    expect(normal.duration).toBe(180)
    expect(normal.keyframes({
      transform: {
        initial: { x: 24, y: 12, scaleX: 1, scaleY: 1 },
        final: { x: 0, y: 0, scaleX: 1, scaleY: 1 },
      },
    })).toEqual([
      { transform: 'translate3d(24px, 12px, 0) scale(1, 1)' },
      { transform: 'translate3d(0px, 0px, 0) scale(1, 1)' },
    ])
  })
})

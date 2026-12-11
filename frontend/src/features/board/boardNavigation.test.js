import { describe, expect, it, vi } from 'vitest'
import { navigateToProjectKanban } from './boardNavigation.js'

describe('navigateToProjectKanban', () => {
  it('selects the project and Kanban before navigating to the board', () => {
    const calls = []
    const setBoardProjectId = vi.fn((projectId) => calls.push(['project', projectId]))
    const setBoardViewMode = vi.fn((viewMode) => calls.push(['view', viewMode]))
    const navigateTo = vi.fn((path) => calls.push(['navigate', path]))

    navigateToProjectKanban(42, { setBoardProjectId, setBoardViewMode, navigateTo })

    expect(calls).toEqual([
      ['project', '42'],
      ['view', 'kanban'],
      ['navigate', '/quadro'],
    ])
  })

  it('does nothing when no project id is provided', () => {
    const setBoardProjectId = vi.fn()
    const setBoardViewMode = vi.fn()
    const navigateTo = vi.fn()

    navigateToProjectKanban(null, { setBoardProjectId, setBoardViewMode, navigateTo })

    expect(setBoardProjectId).not.toHaveBeenCalled()
    expect(setBoardViewMode).not.toHaveBeenCalled()
    expect(navigateTo).not.toHaveBeenCalled()
  })
})

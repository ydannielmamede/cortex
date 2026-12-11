import { describe, expect, it, vi } from 'vitest'
import { getBoardTaskIdsForProject, navigateToProjectKanban } from './boardNavigation.js'

describe('navigateToProjectKanban', () => {
  it('selects the project, optional section and Kanban before navigating to the board', () => {
    const calls = []
    const setBoardProjectId = vi.fn((projectId) => calls.push(['project', projectId]))
    const setBoardDirectoryId = vi.fn((directoryId) => calls.push(['directory', directoryId]))
    const setBoardViewMode = vi.fn((viewMode) => calls.push(['view', viewMode]))
    const navigateTo = vi.fn((path) => calls.push(['navigate', path]))

    navigateToProjectKanban(42, 7, { setBoardProjectId, setBoardDirectoryId, setBoardViewMode, navigateTo })

    expect(calls).toEqual([
      ['project', '42'],
      ['directory', '7'],
      ['view', 'kanban'],
      ['navigate', '/quadro'],
    ])
  })

  it('clears the section when opening the whole project', () => {
    const setBoardDirectoryId = vi.fn()

    navigateToProjectKanban(42, null, {
      setBoardProjectId: vi.fn(),
      setBoardDirectoryId,
      setBoardViewMode: vi.fn(),
      navigateTo: vi.fn(),
    })

    expect(setBoardDirectoryId).toHaveBeenCalledWith('')
  })

  it('does nothing when no project id is provided', () => {
    const setBoardProjectId = vi.fn()
    const setBoardDirectoryId = vi.fn()
    const setBoardViewMode = vi.fn()
    const navigateTo = vi.fn()

    navigateToProjectKanban(null, 7, { setBoardProjectId, setBoardDirectoryId, setBoardViewMode, navigateTo })

    expect(setBoardProjectId).not.toHaveBeenCalled()
    expect(setBoardDirectoryId).not.toHaveBeenCalled()
    expect(setBoardViewMode).not.toHaveBeenCalled()
    expect(navigateTo).not.toHaveBeenCalled()
  })
})

describe('getBoardTaskIdsForProject', () => {
  const project = {
    tasks: [{ id: 1 }, { id: 2 }],
    directories: [
      { id: 7, tasks: [{ id: 3 }, { id: 4 }] },
      { id: 8, tasks: [{ id: 5 }] },
    ],
  }

  it('returns only tasks assigned to the selected section', () => {
    expect([...getBoardTaskIdsForProject(project, 7)]).toEqual([3, 4])
  })

  it('returns loose and section tasks when no section is selected', () => {
    expect([...getBoardTaskIdsForProject(project)]).toEqual([1, 2, 3, 4, 5])
  })

  it('does not fall back to the whole project for an unknown section', () => {
    expect([...getBoardTaskIdsForProject(project, 99)]).toEqual([])
  })
})

import { describe, expect, it } from 'vitest'
import { buildCaptureTimeBlockItems, shouldOpenSingleCaptureInEditor } from './useCaptureController.js'

describe('shouldOpenSingleCaptureInEditor', () => {
  const simpleDraft = { title: 'Comprar leite', projectIsNew: false, sectionIsNew: false }

  it('returns true for a single simple task when Capture is active (canOpenEditor=true)', () => {
    expect(shouldOpenSingleCaptureInEditor({
      tasks: [{ title: 'Comprar leite' }],
      directories: [],
      timeBlocks: [],
      draft: simpleDraft,
      sourceMatchesCurrentText: true,
      canOpenEditor: true,
    })).toBe(true)
  })

  it('keeps suggestion in preview when user navigated away while AI was running (canOpenEditor=false)', () => {
    expect(shouldOpenSingleCaptureInEditor({
      tasks: [{ title: 'Comprar leite' }],
      directories: [],
      timeBlocks: [],
      draft: simpleDraft,
      sourceMatchesCurrentText: true,
      canOpenEditor: false,
    })).toBe(false)
  })

  it('keeps suggestions in preview when time blocks or new project/section are present', () => {
    expect(shouldOpenSingleCaptureInEditor({
      tasks: [{ title: 'Estudar Docker' }],
      directories: [],
      timeBlocks: [{ title: 'Foco' }],
      draft: simpleDraft,
      sourceMatchesCurrentText: true,
      canOpenEditor: true,
    })).toBe(false)

    expect(shouldOpenSingleCaptureInEditor({
      tasks: [{ title: 'Estudar Docker' }],
      directories: [],
      timeBlocks: [],
      draft: { ...simpleDraft, projectIsNew: true },
      sourceMatchesCurrentText: true,
      canOpenEditor: true,
    })).toBe(false)

    expect(shouldOpenSingleCaptureInEditor({
      tasks: [{ title: 'Mãe' }],
      directories: [],
      timeBlocks: [],
      draft: { ...simpleDraft, title: 'Mãe', needsClarification: true },
      sourceMatchesCurrentText: true,
      canOpenEditor: true,
    })).toBe(false)
  })
})

describe('buildCaptureTimeBlockItems', () => {
  it('maps preview time blocks with unique ids and clean defaults', () => {
    let seq = 1
    const items = buildCaptureTimeBlockItems([
      {
        title: 'Foco profundo',
        task_title: null,
        task_id: null,
        block_date: '2026-12-08',
        start_time: '09:00',
        end_time: '11:00',
        notes: 'Sem distrações',
      },
    ], () => seq++)

    expect(items).toEqual([
      {
        id: 1,
        title: 'Foco profundo',
        task_title: '',
        task_id: null,
        block_date: '2026-12-08',
        start_time: '09:00',
        end_time: '11:00',
        notes: 'Sem distrações',
        invalid_time: '',
        error: '',
      },
    ])
  })
})

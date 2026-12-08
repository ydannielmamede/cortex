import { describe, expect, it } from 'vitest'
import {
  buildTaskPreviewDetails,
  computeFirstNewCategoryIds,
  formatPreviewDate,
  formatSaveBarSummary,
  formatTimeBlockDetail,
  shouldShowCharCounter,
} from './capturePreviewHelpers.js'

const REF_DATE = new Date('2026-12-08T10:00:00')

describe('formatPreviewDate', () => {
  it('formats today and tomorrow with optional time', () => {
    expect(formatPreviewDate('2026-12-08', '', REF_DATE)).toBe('hoje')
    expect(formatPreviewDate('2026-12-08', '14:30', REF_DATE)).toBe('hoje, 14:30')
    expect(formatPreviewDate('2026-12-09', '', REF_DATE)).toBe('amanhã')
    expect(formatPreviewDate('2026-12-09', '00:00', REF_DATE)).toBe('amanhã')
  })

  it('formats dates in the same year as weekday day month with optional time', () => {
    expect(formatPreviewDate('2026-12-15', '', REF_DATE)).toBe('ter 15 dez')
    expect(formatPreviewDate('2026-12-15', '10:00', REF_DATE)).toBe('ter 15 dez, 10:00')
  })

  it('includes year when date is in a different year', () => {
    expect(formatPreviewDate('2027-03-15', '', REF_DATE)).toBe('seg 15 mar 2027')
    expect(formatPreviewDate('2027-03-15', '09:15', REF_DATE)).toBe('seg 15 mar 2027, 09:15')
  })

  it('returns empty string for missing or invalid dates', () => {
    expect(formatPreviewDate('', '', REF_DATE)).toBe('')
    expect(formatPreviewDate(null, '10:00', REF_DATE)).toBe('')
    expect(formatPreviewDate('invalid', '', REF_DATE)).toBe('')
  })
})

describe('formatTimeBlockDetail', () => {
  it('formats relative date and time range separated by middle dot', () => {
    expect(formatTimeBlockDetail('2026-12-08', '14:00', '16:00', REF_DATE)).toBe('hoje · 14:00–16:00')
    expect(formatTimeBlockDetail('2026-12-15', '09:00', '10:30', REF_DATE)).toBe('ter 15 dez · 09:00–10:30')
    expect(formatTimeBlockDetail('2026-12-08', '14:00', '', REF_DATE)).toBe('hoje · 14:00')
  })
})

describe('buildTaskPreviewDetails and computeFirstNewCategoryIds', () => {
  it('shows "+ novo projeto" for new project rows only', () => {
    const details = buildTaskPreviewDetails(
      { isProject: true, title: 'Cortex', priority: 'média', status: 'A fazer' },
      { referenceDate: REF_DATE },
    )
    expect(details).toEqual([{ text: '+ novo projeto', tone: 'accent' }])
  })

  it('hides default priority (média), default status (A fazer), and Eisenhower quadrant', () => {
    const details = buildTaskPreviewDetails(
      {
        isProject: false,
        isReminder: false,
        projectName: 'Cortex',
        projectIsNew: true,
        priority: 'média',
        status: 'Em andamento',
        eisenhowerQuadrant: 'Q2',
        dueDate: '',
        dueTime: '',
      },
      { referenceDate: REF_DATE },
    )
    expect(details).toEqual([
      { text: 'Cortex', tone: 'muted' },
      { text: 'em andamento', tone: 'muted' },
    ])
  })

  it('orders details as category · priority · status · date and highlights Alta in danger tone', () => {
    const details = buildTaskPreviewDetails(
      {
        isProject: false,
        isReminder: true,
        category: { id: 1, name: 'Manutenção', color: '#ea580c' },
        priority: 'alta',
        eisenhowerQuadrant: 'Q1',
        status: 'A fazer',
        dueDate: '2026-12-08',
        dueTime: '',
      },
      { referenceDate: REF_DATE },
    )
    expect(details).toEqual([
      { text: 'Manutenção', tone: 'muted' },
      { text: 'Alta', tone: 'danger' },
      { text: 'hoje', tone: 'muted' },
    ])
  })

  it('marks "+ Category" only on the first row creating a new category', () => {
    const items = [
      { id: 1, draft: { isProject: false, isReminder: true, category: { type: 'new', name: 'Saúde' }, priority: 'média', status: 'A fazer', dueDate: '2026-12-15', dueTime: '10:00' } },
      { id: 2, draft: { isProject: false, isReminder: true, category: { type: 'new', name: 'Saúde' }, priority: 'baixa', status: 'A fazer', dueDate: '2026-12-16', dueTime: '' } },
    ]
    const firstIds = computeFirstNewCategoryIds(items)
    expect([...firstIds]).toEqual([1])

    expect(buildTaskPreviewDetails(items[0].draft, {
      isFirstNewCategory: firstIds.has(1),
      referenceDate: REF_DATE,
    })).toEqual([
      { text: '+ Saúde', tone: 'accent' },
      { text: 'ter 15 dez, 10:00', tone: 'muted' },
    ])

    expect(buildTaskPreviewDetails(items[1].draft, {
      isFirstNewCategory: firstIds.has(2),
      referenceDate: REF_DATE,
    })).toEqual([
      { text: 'Saúde', tone: 'muted' },
      { text: 'Baixa', tone: 'muted' },
      { text: 'qua 16 dez', tone: 'muted' },
    ])
  })
})

describe('formatSaveBarSummary', () => {
  it('computes total, short button label, and pluralized summary omitting zero counts', () => {
    const result = formatSaveBarSummary({
      preview: [
        { draft: { isProject: true, isReminder: false } },
        { draft: { isProject: false, isReminder: false } },
        { draft: { isProject: false, isReminder: true } },
        { draft: { isProject: false, isReminder: true } },
      ],
      directoryPreview: [],
      timeBlockPreview: [{ id: 1 }],
    })
    expect(result).toEqual({
      total: 5,
      buttonLabel: 'Salvar tudo (5)',
      summaryText: '2 lembretes · 1 projeto · 1 tarefa · 1 bloco',
    })
  })

  it('handles singular and plural forms for all types', () => {
    expect(formatSaveBarSummary({
      preview: [{ draft: { isProject: false, isReminder: true } }],
      directoryPreview: [{ name: 'Backend' }, { name: 'Frontend' }],
      timeBlockPreview: [{ id: 1 }, { id: 2 }],
    })).toEqual({
      total: 5,
      buttonLabel: 'Salvar tudo (5)',
      summaryText: '1 lembrete · 2 tópicos · 2 blocos',
    })
  })
})

describe('shouldShowCharCounter', () => {
  it('only shows counter above 85% of the limit', () => {
    expect(shouldShowCharCounter(0)).toBe(false)
    expect(shouldShowCharCounter(3400)).toBe(false)
    expect(shouldShowCharCounter(3401)).toBe(true)
    expect(shouldShowCharCounter(4000)).toBe(true)
  })
})

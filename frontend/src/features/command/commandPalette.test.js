import { describe, expect, it } from 'vitest'
import {
  buildCommandPaletteItems,
  normalizeSearchText,
  suggestCalibratedMinutes,
} from './commandPalette.js'

describe('commandPalette helpers', () => {
  it('normalizes Portuguese accents and case for search matching', () => {
    expect(normalizeSearchText('Reunião Técnica — Ação')).toBe('reuniao tecnica — acao')
  })

  it('finds tasks, projects, topics and actions ignoring accents', () => {
    const actions = [
      { id: 'action:summary', title: 'Ir para Resumo', subtitle: 'Métricas', keywords: 'heatmap' },
    ]
    const projects = [
      {
        id: 1,
        title: 'Educação Financeira',
        is_project: true,
        is_archived: false,
        status: 'Em andamento',
        project_color: '#10b981',
        tasks: [{ id: 10, title: 'Revisar orçamento' }],
        directories: [{ id: 20, name: 'Investimentos', tasks: [] }],
      },
    ]
    const tasks = [
      { id: 10, title: 'Revisar orçamento', is_project: false, is_reminder: false, status: 'Em andamento' },
      { id: 11, title: 'Pagar conta de luz', is_project: false, is_reminder: true, status: 'A fazer' },
    ]

    const byAccent = buildCommandPaletteItems({ query: 'orcamento', tasks, projects, actions })
    expect(byAccent.map((item) => item.id)).toContain('task:10')

    const byTopic = buildCommandPaletteItems({ query: 'invest', tasks, projects, actions })
    expect(byTopic.map((item) => item.id)).toContain('directory:20')

    const byAction = buildCommandPaletteItems({ query: 'heatmap', tasks, projects, actions })
    expect(byAction[0].id).toBe('action:summary')
  })

  it('suggests realistic calibrated durations rounded to clean increments', () => {
    expect(suggestCalibratedMinutes(30, 1.35)).toBe(40)
    expect(suggestCalibratedMinutes(60, 1.4)).toBe(90)
    expect(suggestCalibratedMinutes(60, 1.02)).toBeNull()
    expect(suggestCalibratedMinutes(0, 1.5)).toBeNull()
  })
})

import { getQuadrantMeta } from '../../features/board/eisenhower.js'

export function QuadrantBadge({ quadrant, className = '' }) {
  if (!quadrant) return null
  const meta = getQuadrantMeta(quadrant)
  if (!meta || meta.tone === 'inbox') return null
  return <span
    className={`task-card-quadrant tone-${meta.tone}${className ? ` ${className}` : ''}`}
    title={`${meta.code} · ${meta.title} (${meta.subtitle})`}
    aria-label={`Quadrante ${meta.code}: ${meta.title}`}
  >
    {meta.code}
  </span>
}

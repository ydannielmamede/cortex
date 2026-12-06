import { LoaderCircle } from 'lucide-react'

export function SpinnerIcon({ tone = '' }) {
  return <span className="spinning-icon" aria-hidden="true">
    <LoaderCircle className={`ui-icon ${tone}`} />
  </span>
}

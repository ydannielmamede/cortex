import {
  BookOpen,
  Briefcase,
  Dumbbell,
  Folder,
  FolderHeart,
  GraduationCap,
  HeartPulse,
  House,
  Tag,
  Wallet,
} from 'lucide-react'

const CATEGORY_ICONS = [
  { match: /faculdade|senac|estudo|curso/, icon: GraduationCap },
  { match: /trabalho|profissional|carreira/, icon: Briefcase },
  { match: /livro|leitura/, icon: BookOpen },
  { match: /projeto pessoal/, icon: FolderHeart },
  { match: /casa|lar/, icon: House },
  { match: /treino|exerc[ií]cio|academia/, icon: Dumbbell },
  { match: /finan[cç]|or[cç]amento/, icon: Wallet },
  { match: /sa[uú]de|bem-estar/, icon: HeartPulse },
]

export function CategoryIcon({ category }) {
  if (!category) return <Folder className="ui-icon" aria-hidden="true" />
  const normalizedName = category.name.toLocaleLowerCase('pt-BR')
  const Icon = CATEGORY_ICONS.find(({ match }) => match.test(normalizedName))?.icon || Tag
  return <Icon className="ui-icon" aria-hidden="true" />
}

export function CategoryBadge({ category, className = '', showIcon = true }) {
  if (!category) return null
  return <span className={`category-badge${className ? ` ${className}` : ''}`} style={{ '--category-color': category.color }}>
    {showIcon && <CategoryIcon category={category} />}
    <span>{category.name}</span>
  </span>
}

'use client'

// Mapeia nomes de ícones de categoria (guardados na BD) para ícones Lucide
import {
  Beef,
  Carrot,
  Apple,
  Milk,
  Wheat,
  Snowflake,
  CupSoda,
  Droplets,
  Croissant,
  Package,
  Fish,
  Egg,
  Leaf,
  type LucideIcon,
} from 'lucide-react'

const ICON_MAP: Record<string, LucideIcon> = {
  Beef,
  Carrot,
  Apple,
  Milk,
  Wheat,
  Snowflake,
  CupSoda,
  Droplets,
  Croissant,
  Package,
  Fish,
  Egg,
  Leaf,
}

export function CategoryIcon({ icon, className }: { icon?: string | null; className?: string }) {
  const Icon = (icon && ICON_MAP[icon]) || Package
  return <Icon className={className} />
}

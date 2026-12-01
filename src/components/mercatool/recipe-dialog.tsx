'use client'

// Diálogo de detalhe de receita (partilhado entre Dashboard e Refeições)
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Separator } from '@/components/ui/separator'
import { Check, Clock, Flame, ListChecks } from 'lucide-react'
import { MEAL_TYPE_LABELS, formatQty } from '@/lib/api'
import type { RecipeDTO } from '@/lib/types'

interface RecipeDialogProps {
  recipe: RecipeDTO | null
  open: boolean
  onOpenChange: (open: boolean) => void
  actionLabel?: string
  onAction?: () => void
  actionLoading?: boolean
}

export function RecipeDialog({ recipe, open, onOpenChange, actionLabel, onAction, actionLoading }: RecipeDialogProps) {
  if (!recipe) return null
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="secondary">{MEAL_TYPE_LABELS[recipe.mealType] ?? recipe.mealType}</Badge>
            <Badge variant="outline" className="gap-1">
              <Clock className="size-3" /> {recipe.timeMinutes} min
            </Badge>
            <Badge variant="outline" className="gap-1">
              <Flame className="size-3" /> {recipe.calories} kcal
            </Badge>
            {recipe.source === 'ia' && (
              <Badge className="bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">
                Receita IA
              </Badge>
            )}
          </div>
          <DialogTitle className="text-xl">{recipe.name}</DialogTitle>
          {recipe.description && <DialogDescription>{recipe.description}</DialogDescription>}
        </DialogHeader>

        <div>
          <h4 className="mb-2 flex items-center gap-1.5 text-sm font-semibold text-muted-foreground">
            <ListChecks className="size-4" /> Ingredientes
          </h4>
          <ul className="space-y-1.5">
            {recipe.ingredients.map((ri) => (
              <li key={ri.id} className="flex items-center justify-between rounded-lg bg-muted/60 px-3 py-1.5 text-sm">
                <span>{ri.ingredient.name}</span>
                <span className="font-medium">
                  {formatQty(ri.quantity)} {ri.unit}
                </span>
              </li>
            ))}
          </ul>
        </div>

        {recipe.steps.length > 0 && (
          <>
            <Separator />
            <div>
              <h4 className="mb-2 text-sm font-semibold text-muted-foreground">Preparação</h4>
              <ol className="space-y-2">
                {recipe.steps.map((step, i) => (
                  <li key={i} className="flex gap-2.5 text-sm">
                    <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-xs font-bold text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">
                      {i + 1}
                    </span>
                    <span>{step}</span>
                  </li>
                ))}
              </ol>
            </div>
          </>
        )}

        {actionLabel && onAction && (
          <Button onClick={onAction} disabled={actionLoading} className="gap-2">
            <Check className="size-4" />
            {actionLoading ? 'A processar...' : actionLabel}
          </Button>
        )}
      </DialogContent>
    </Dialog>
  )
}

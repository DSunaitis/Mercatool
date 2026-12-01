'use client'

// Comparador por produto (Fase 1/2.2) — mantido na FASE 2.3 como sub-tab "Produto"
import { useEffect, useState } from 'react'
import { ShoppingCart, TrendingDown } from 'lucide-react'

import { api, formatDate, formatEuro } from '@/lib/api'
import { toast } from '@/hooks/use-toast'
import { cn } from '@/lib/utils'
import type { IngredientDTO, PriceComparisonDTO, PriceQuoteDTO } from '@/lib/types'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'

function getErrorMessage(err: unknown): string {
  if (err instanceof Error && err.message) return err.message
  return 'Não foi possível comunicar com o servidor.'
}

interface ProductTabProps {
  householdId: string
  refreshKey: number
}

export function ProductTab({ householdId, refreshKey }: ProductTabProps) {
  const [ingredients, setIngredients] = useState<IngredientDTO[]>([])
  const [selectedId, setSelectedId] = useState<string>('')
  const [comparison, setComparison] = useState<PriceComparisonDTO | null>(null)
  const [loading, setLoading] = useState(true)
  const [comparing, setComparing] = useState(false)
  const [buyingId, setBuyingId] = useState<string | null>(null)

  useEffect(() => {
    if (!householdId) return
    let cancelled = false
    api
      .get<{ ingredients: IngredientDTO[] }>(`/api/prices?householdId=${householdId}`)
      .then((res) => {
        if (cancelled) return
        setIngredients(res.ingredients)
        setSelectedId((prev) =>
          prev && res.ingredients.some((i) => i.id === prev) ? prev : (res.ingredients[0]?.id ?? ''),
        )
      })
      .catch((err: unknown) => {
        if (!cancelled) toast({ title: 'Erro', description: getErrorMessage(err), variant: 'destructive' })
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [householdId, refreshKey])

  useEffect(() => {
    if (!householdId || !selectedId) {
      setComparison(null)
      return
    }
    let cancelled = false
    setComparing(true)
    api
      .get<PriceComparisonDTO>(`/api/prices?householdId=${householdId}&ingredientId=${selectedId}`)
      .then((res) => {
        if (!cancelled) setComparison(res)
      })
      .catch((err: unknown) => {
        if (!cancelled) setComparison(null)
      })
      .finally(() => {
        if (!cancelled) setComparing(false)
      })
    return () => {
      cancelled = true
    }
  }, [householdId, selectedId, refreshKey])

  async function handleBuy(quote: PriceQuoteDTO) {
    if (!householdId || !comparison) return
    setBuyingId(quote.supermarketId)
    try {
      await api.post('/api/shopping-list/items', {
        householdId,
        ingredientId: comparison.ingredient.id,
        quantity: 1,
        reason: 'Comparador de preços',
      })
      toast({
        title: 'Adicionado à lista de compras',
        description: `1 ${comparison.ingredient.unit} de ${comparison.ingredient.name} no ${quote.supermarket}.`,
      })
    } catch (err) {
      toast({ title: 'Erro', description: getErrorMessage(err), variant: 'destructive' })
    } finally {
      setBuyingId(null)
    }
  }

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-full max-w-sm" />
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-40 rounded-xl" />
          ))}
        </div>
      </div>
    )
  }

  if (ingredients.length === 0) {
    return (
      <Card className="items-center rounded-xl border bg-card p-8 text-center md:p-12">
        <p className="font-semibold">Sem dados de preços</p>
        <p className="text-muted-foreground max-w-sm text-sm">
          Ainda não existem produtos com preços registados. Adicione produtos ao inventário para
          começar a comparar.
        </p>
      </Card>
    )
  }

  const sortedQuotes = comparison
    ? [...comparison.quotes].sort((a, b) => {
        const eff = (q: PriceQuoteDTO) => (q.promoPrice != null && q.promoPrice < q.price ? q.promoPrice : q.price)
        return eff(a) - eff(b)
      })
    : []

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-2">
        <span className="text-sm font-medium">Produto</span>
        <Select value={selectedId} onValueChange={setSelectedId}>
          <SelectTrigger className="w-full md:w-80">
            <SelectValue placeholder="Escolha um produto" />
          </SelectTrigger>
          <SelectContent>
            {ingredients.map((ingredient) => (
              <SelectItem key={ingredient.id} value={ingredient.id}>
                {ingredient.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {comparing ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-40 rounded-xl" />
          ))}
        </div>
      ) : comparison && sortedQuotes.length > 0 ? (
        <>
          {sortedQuotes.length > 1 && (
            <div className="flex flex-col gap-1 rounded-xl border border-emerald-200 bg-emerald-50 p-4 dark:border-emerald-900/50 dark:bg-emerald-900/20 md:flex-row md:items-center md:justify-between md:p-6">
              <div className="flex items-center gap-3">
                <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">
                  <TrendingDown className="size-5" />
                </div>
                <div>
                  <p className="text-sm font-medium text-emerald-800 dark:text-emerald-200">Poupança potencial</p>
                  <p className="text-muted-foreground text-sm">
                    Ao comprar no {comparison.best.supermarket} em vez de {comparison.worst.supermarket}
                  </p>
                </div>
              </div>
              <p className="text-2xl font-bold text-emerald-700 dark:text-emerald-300">
                {formatEuro(comparison.saving)}
              </p>
            </div>
          )}

          <div>
            <p className="text-xl font-bold tracking-tight">{comparison.ingredient.name}</p>
            <p className="text-muted-foreground text-sm">
              Preços por {comparison.ingredient.unit} em {sortedQuotes.length}{' '}
              {sortedQuotes.length === 1 ? 'supermercado' : 'supermercados'}
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
            {sortedQuotes.map((quote, index) => {
              const isBest = index === 0
              const isWorst = index === sortedQuotes.length - 1
              const hasPromo = quote.promoPrice != null && quote.promoPrice < quote.price
              return (
                <div
                  key={quote.supermarketId}
                  className={cn('flex flex-col gap-2 rounded-xl border bg-card p-4', isBest && 'border-emerald-300 dark:border-emerald-800')}
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-semibold">{quote.supermarket}</p>
                    {isBest && (
                      <Badge className="border-transparent bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">
                        Melhor preço
                      </Badge>
                    )}
                    {isWorst && !isBest && (
                      <Badge className="border-transparent bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300">
                        Mais caro
                      </Badge>
                    )}
                  </div>
                  {quote.productName && (
                    <p className="text-muted-foreground truncate text-xs">{quote.productName}</p>
                  )}
                  <div className="flex items-baseline gap-2">
                    <p className={cn('text-2xl font-bold tracking-tight', isBest && 'text-emerald-700 dark:text-emerald-300')}>
                      {formatEuro(hasPromo ? (quote.promoPrice as number) : quote.price)}
                    </p>
                    {hasPromo && (
                      <p className="text-muted-foreground text-xs line-through">{formatEuro(quote.price)}</p>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <p className="text-muted-foreground text-xs">por {quote.unit ?? comparison.ingredient.unit}</p>
                    {quote.promotion && (
                      <Badge
                        variant="outline"
                        className="h-auto border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] text-amber-700 dark:border-amber-900/50 dark:bg-amber-900/20 dark:text-amber-300"
                      >
                        {quote.promotion}
                      </Badge>
                    )}
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    {quote.source ? (
                      <span
                        className={cn(
                          'inline-flex items-center gap-1.5 text-xs',
                          quote.source === 'live' ? 'text-emerald-600 dark:text-emerald-400' : 'text-muted-foreground',
                        )}
                      >
                        <span className={cn('size-1.5 rounded-full', quote.source === 'live' ? 'bg-emerald-500' : 'bg-muted-foreground/40')} />
                        {quote.source === 'live' ? 'Em direto' : 'Cache'}
                        {quote.capturedAt && <span className="text-muted-foreground/70">· {formatDate(quote.capturedAt)}</span>}
                      </span>
                    ) : (
                      <span />
                    )}
                    {quote.unitPrice != null && quote.unitPriceBasis && (
                      <span className="text-muted-foreground text-xs">
                        {quote.unitPrice.toLocaleString('pt-PT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}€/
                        {quote.unitPriceBasis}
                      </span>
                    )}
                  </div>
                  <Button
                    className="mt-auto w-full bg-emerald-600 text-white hover:bg-emerald-700"
                    disabled={buyingId !== null}
                    onClick={() => void handleBuy(quote)}
                  >
                    <ShoppingCart className="size-4" />
                    {buyingId === quote.supermarketId ? 'A adicionar...' : 'Comprar aqui'}
                  </Button>
                </div>
              )
            })}
          </div>
        </>
      ) : (
        <Card className="items-center rounded-xl border bg-card p-8 text-center md:p-12">
          <p className="font-semibold">Sem dados de preços</p>
          <p className="text-muted-foreground max-w-sm text-sm">
            Não existem cotações para este produto nos supermercados monitorizados.
          </p>
        </Card>
      )}
    </div>
  )
}

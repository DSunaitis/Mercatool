'use client'

// FASE 2.3 Passo 5 — Compras da Semana: lista gerada automaticamente
import { useCallback, useEffect, useState } from 'react'
import { CalendarDays, LoaderCircle, RefreshCw, ShoppingBasket, ShoppingCart, Store, Tag } from 'lucide-react'

import { api, formatEuro, formatQty } from '@/lib/api'
import { toast } from '@/hooks/use-toast'
import { cn } from '@/lib/utils'
import type { MarketMetaDTO, WeeklyListDTO } from '@/lib/types'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { Separator } from '@/components/ui/separator'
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

interface WeeklyTabProps {
  householdId: string
  refreshKey: number
  onCart: (payload: { marketId: string; items: { ingredientId?: string; name: string; quantity: number; unit: string }[]; estimatedTotal?: number }) => void
}

export function WeeklyTab({ householdId, refreshKey, onCart }: WeeklyTabProps) {
  const [list, setList] = useState<WeeklyListDTO | null>(null)
  const [markets, setMarkets] = useState<MarketMetaDTO[]>([])
  const [loading, setLoading] = useState(true)
  const [regenerating, setRegenerating] = useState(false)
  const [togglingId, setTogglingId] = useState<string | null>(null)

  const load = useCallback(async () => {
    if (!householdId) return
    try {
      const [listRes, marketsRes] = await Promise.all([
        api.get<{ list: WeeklyListDTO }>(`/api/weekly-list?householdId=${householdId}`),
        api.get<{ markets: MarketMetaDTO[] }>(`/api/connections?householdId=${householdId}`),
      ])
      setList(listRes.list)
      setMarkets(marketsRes.markets)
    } catch (err) {
      toast({ title: 'Erro', description: getErrorMessage(err), variant: 'destructive' })
    } finally {
      setLoading(false)
    }
  }, [householdId])

  useEffect(() => {
    setLoading(true)
    void load()
  }, [load, refreshKey])

  async function toggleItem(itemId: string, checked: boolean) {
    setTogglingId(itemId)
    try {
      const res = await api.patch<{ list: WeeklyListDTO }>('/api/weekly-list', {
        householdId,
        itemId,
        checked,
      })
      setList(res.list)
    } catch (err) {
      toast({ title: 'Erro', description: getErrorMessage(err), variant: 'destructive' })
    } finally {
      setTogglingId(null)
    }
  }

  async function setMarket(marketId: string) {
    try {
      const res = await api.patch<{ list: WeeklyListDTO }>('/api/weekly-list', {
        householdId,
        marketId,
      })
      setList(res.list)
    } catch (err) {
      toast({ title: 'Erro', description: getErrorMessage(err), variant: 'destructive' })
    }
  }

  async function regenerate() {
    setRegenerating(true)
    try {
      const res = await api.post<{ list: WeeklyListDTO }>('/api/weekly-list', {
        householdId,
        regenerate: true,
      })
      setList(res.list)
      toast({ title: 'Lista regenerada', description: 'A lista da semana foi recalculada a partir do plano de refeições e do stock.' })
    } catch (err) {
      toast({ title: 'Erro', description: getErrorMessage(err), variant: 'destructive' })
    } finally {
      setRegenerating(false)
    }
  }

  function handleCart() {
    if (!list) return
    const marketId = list.marketId ?? markets[0]?.id
    if (!marketId) return
    const pending = list.items.filter((i) => !i.checked)
    onCart({
      marketId,
      items: pending.map((i) => ({ ingredientId: i.ingredient.id, name: i.ingredient.name, quantity: i.quantity, unit: i.unit })),
      estimatedTotal: list.items.filter((i) => !i.checked && i.lineTotal != null).reduce((a, i) => a + (i.lineTotal ?? 0), 0),
    })
  }

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-16 w-full rounded-xl" />
        <Skeleton className="h-80 w-full rounded-xl" />
      </div>
    )
  }
  if (!list) return null

  const uncheckedCount = list.items.filter((i) => !i.checked).length
  const economy = list.bestTotal > 0 ? list.estimatedTotal - list.bestTotal : 0

  return (
    <div className="space-y-4">
      {/* Cabeçalho: semana + mercado */}
      <Card className="flex flex-col gap-3 rounded-xl border bg-card p-4 md:flex-row md:items-center md:justify-between">
        <div className="flex items-center gap-3">
          <div className="flex size-10 items-center justify-center rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">
            <CalendarDays className="size-5" />
          </div>
          <div>
            <p className="font-semibold">
              Semana {list.weekNumber} · {list.year}
            </p>
            <p className="text-muted-foreground text-xs">
              {list.itemCount} {list.itemCount === 1 ? 'artigo' : 'artigos'} · {uncheckedCount} por comprar
              {list.marketName ? ` · mercado: ${list.marketName}` : ''}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Select value={list.marketId ?? ''} onValueChange={(v) => void setMarket(v)}>
            <SelectTrigger className="w-full md:w-52" aria-label="Mercado da compra semanal">
              <SelectValue placeholder="Escolher mercado" />
            </SelectTrigger>
            <SelectContent>
              {markets.map((m) => (
                <SelectItem key={m.id} value={m.id}>
                  {m.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button variant="outline" size="sm" onClick={() => void regenerate()} disabled={regenerating}>
            {regenerating ? <LoaderCircle className="size-4 animate-spin" /> : <RefreshCw className="size-4" />}
            Regenerar
          </Button>
          <Button
            size="sm"
            className="bg-emerald-600 text-white hover:bg-emerald-700"
            onClick={handleCart}
            disabled={uncheckedCount === 0}
          >
            <ShoppingCart className="size-4" /> Adicionar ao Carrinho
          </Button>
        </div>
      </Card>

      {/* Lista de artigos */}
      <Card className="overflow-hidden rounded-xl border bg-card">
        {list.items.length === 0 ? (
          <div className="flex flex-col items-center gap-2 p-10 text-center">
            <div className="flex size-12 items-center justify-center rounded-full bg-muted">
              <ShoppingBasket className="size-6 text-muted-foreground" />
            </div>
            <p className="font-semibold">Lista da semana vazia</p>
            <p className="text-muted-foreground max-w-sm text-sm">
              Planeie refeições na aba Refeições ou regenere a lista para calcular o que falta no
              stock da sua casa.
            </p>
          </div>
        ) : (
          <div className="max-h-96 space-y-0.5 overflow-y-auto p-2 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-muted-foreground/30 [&::-webkit-scrollbar]:w-1.5">
            {list.items.map((item) => (
              <div
                key={item.id}
                className={cn(
                  'flex items-center gap-3 rounded-lg p-2.5 transition-colors hover:bg-muted/40',
                  item.checked && 'opacity-60',
                )}
              >
                <Checkbox
                  checked={item.checked}
                  onCheckedChange={(v) => void toggleItem(item.id, v === true)}
                  disabled={togglingId === item.id}
                  aria-label={`Marcar ${item.ingredient.name} como comprado`}
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <p className={cn('truncate text-sm font-medium', item.checked && 'line-through')}>
                      {item.ingredient.name}
                    </p>
                    <Badge variant="outline" className="shrink-0 text-[10px] text-muted-foreground">
                      {item.reason}
                    </Badge>
                  </div>
                  <div className="text-muted-foreground flex flex-wrap items-center gap-x-2 text-xs">
                    <span>
                      × {formatQty(item.quantity)} {item.unit}
                    </span>
                    {item.unitPrice != null && (
                      <span className="inline-flex items-center gap-0.5">
                        {item.priceSource === 'mercado' ? (
                          <Store className="size-3" />
                        ) : (
                          <Tag className="size-3" />
                        )}
                        {formatEuro(item.unitPrice)}/{item.ingredient.unit}
                      </span>
                    )}
                    {item.bestPrice && item.priceSource === 'melhor' && (
                      <span className="text-emerald-600 dark:text-emerald-400">
                        melhor preço no {item.bestPrice.supermarket}
                      </span>
                    )}
                  </div>
                </div>
                <span className={cn('shrink-0 text-sm font-semibold', item.checked && 'line-through')}>
                  {item.lineTotal != null ? formatEuro(item.lineTotal) : '—'}
                </span>
              </div>
            ))}
          </div>
        )}

        {list.items.length > 0 && (
          <>
            <Separator />
            <div className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-muted-foreground text-xs">Total estimado {list.marketName ? `no ${list.marketName}` : ''}</p>
                <p className="text-xl font-bold tracking-tight">{formatEuro(list.estimatedTotal)}</p>
              </div>
              <div className="text-left sm:text-right">
                <p className="text-muted-foreground text-xs">Ao melhor preço em cada artigo</p>
                <p className="font-semibold text-emerald-700 dark:text-emerald-300">{formatEuro(list.bestTotal)}</p>
                {economy > 0.005 && (
                  <p className="text-[11px] text-emerald-600 dark:text-emerald-400">
                    economia de {formatEuro(economy)} ({list.missingCount} sem preço)
                  </p>
                )}
              </div>
            </div>
          </>
        )}
      </Card>
    </div>
  )
}

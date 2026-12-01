'use client'

// FASE 2.3 Passos 1-4 — Comparação Automática, Ranking Global e Produtos Críticos
import { useCallback, useEffect, useState } from 'react'
import { AlertTriangle, BadgeCheck, LoaderCircle, Sparkles, TrendingDown, TrendingUp } from 'lucide-react'

import { api, formatEuro, formatQty } from '@/lib/api'
import { toast } from '@/hooks/use-toast'
import { cn } from '@/lib/utils'
import type {
  AiInsightDTO,
  CompareDTO,
  CompareRowDTO,
  MarketMetaDTO,
  PreferencesDTO,
} from '@/lib/types'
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
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'

function getErrorMessage(err: unknown): string {
  if (err instanceof Error && err.message) return err.message
  return 'Não foi possível comunicar com o servidor.'
}

interface CompareTabProps {
  householdId: string
  refreshKey: number
  prefs: PreferencesDTO | null
  onUpdatePrefs: (patch: Partial<PreferencesDTO>) => void
  onCart: (payload: { marketId: string; items: { ingredientId?: string; name: string; quantity: number; unit: string }[]; estimatedTotal?: number }) => void
}

export function CompareTab({ householdId, refreshKey, prefs, onUpdatePrefs, onCart }: CompareTabProps) {
  const [data, setData] = useState<CompareDTO | null>(null)
  const [loading, setLoading] = useState(true)
  const [aiText, setAiText] = useState<string | null>(null)
  const [aiLoading, setAiLoading] = useState(false)
  const [aiSource, setAiSource] = useState<'ia' | 'local' | null>(null)

  useEffect(() => {
    if (!householdId) return
    let cancelled = false
    setLoading(true)
    api
      .get<CompareDTO>(`/api/compare?householdId=${householdId}`)
      .then((res) => {
        if (!cancelled) setData(res)
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          toast({ title: 'Erro', description: getErrorMessage(err), variant: 'destructive' })
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [householdId, refreshKey])

  const loadInsight = useCallback(async () => {
    if (!data) return
    setAiLoading(true)
    try {
      const res = await api.post<AiInsightDTO>('/api/ai/insight', {
        householdId,
        kind: 'comparacao',
        data: {
          suggestion: data.suggestion,
          topMarket: data.ranking[0]?.name ?? null,
          biggestSpreadProduct: data.biggestSpread?.name ?? null,
          biggestSpreadValue: data.biggestSpread?.diff ?? null,
          itemCount: data.rows.length,
          preferredMarket: prefs?.preferredMarketName ?? null,
        },
      })
      setAiText(res.text)
      setAiSource(res.source)
    } catch {
      setAiText(data.suggestion)
      setAiSource('local')
    } finally {
      setAiLoading(false)
    }
  }, [data, householdId, prefs?.preferredMarketName])

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-72 w-full rounded-xl" />
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <Skeleton className="h-44 rounded-xl" />
          <Skeleton className="h-44 rounded-xl" />
        </div>
      </div>
    )
  }

  if (!data) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-xl border bg-card p-8 text-center">
        <AlertTriangle className="size-6 text-muted-foreground" />
        <p className="text-lg font-bold tracking-tight">Sem dados de comparação</p>
        <p className="text-muted-foreground mx-auto max-w-md text-sm">
          Sincroniza preços de mercado ou adiciona artigos à lista para ativar a comparação automática.
        </p>
      </div>
    )
  }

  const markets = data.markets
  const rows = data.rows
  const ranking = data.ranking
  const winner = ranking[0] ?? null
  const preferred = prefs?.preferredMarketId
    ? markets.find((m) => m.id === prefs.preferredMarketId) ?? null
    : null
  const preferredRanking = preferred ? ranking.find((r) => r.marketId === preferred.id) ?? null : null
  // Mercado alvo do carrinho: preferido; caso contrário, o vencedor do ranking
  const cartMarketId = preferred ? preferred.id : (winner?.marketId ?? null)
  const cartMarketName = preferred ? preferred.name : (winner?.name ?? null)
  const cartTotal = preferredRanking?.total ?? data.basketTotal

  function handleCart() {
    if (!cartMarketId) return
    onCart({
      marketId: cartMarketId,
      items: rows.map((r) => ({ ingredientId: r.ingredientId, name: r.name, quantity: r.quantity, unit: r.unit })),
      estimatedTotal: cartTotal,
    })
  }

  return (
    <div className="space-y-5">
      {/* Passo 1 — Seleção de Mercado */}
      <div className="flex flex-col gap-3 rounded-xl border bg-card p-4 md:flex-row md:items-center md:justify-between">
        <div className="flex flex-col gap-1.5">
          <span className="text-sm font-medium">Mercado Principal</span>
          <Select
            value={prefs?.preferredMarketId ?? ''}
            onValueChange={(v) => onUpdatePrefs({ preferredMarketId: v })}
          >
            <SelectTrigger className="w-full md:w-64" aria-label="Selecionar mercado principal">
              <SelectValue placeholder="Escolha o mercado principal" />
            </SelectTrigger>
            <SelectContent>
              {markets.map((m) => (
                <SelectItem key={m.id} value={m.id}>
                  {m.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        {preferred && (
          <div className="flex items-center gap-2 text-sm">
            {preferred.connectionStatus === 'ligado' ? (
              <Badge className="gap-1 border-transparent bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">
                <BadgeCheck className="size-3.5" /> Ligado
              </Badge>
            ) : (
              <Badge variant="outline" className="gap-1 text-muted-foreground">
                Não Ligado
              </Badge>
            )}
            <span className="text-muted-foreground">
              Portes {formatEuro(preferred.deliveryFee)} · mín. {formatEuro(preferred.minOrderValue)} · {preferred.distanceKm} km
            </span>
          </div>
        )}
      </div>

      {/* Sugestão IA */}
      <div className="flex flex-col gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-4 dark:border-emerald-900/50 dark:bg-emerald-900/20 md:flex-row md:items-center md:justify-between">
        <div className="flex items-start gap-3">
          <Sparkles className="mt-0.5 size-4 shrink-0 text-emerald-700 dark:text-emerald-300" />
          <p className="text-sm leading-relaxed text-emerald-900 dark:text-emerald-100">
            {aiText ?? data.suggestion}
            {aiSource === 'ia' && (
              <Badge className="ml-2 border-transparent bg-emerald-600 text-[10px] text-white">IA</Badge>
            )}
          </p>
        </div>
        <Button
          size="sm"
          variant="outline"
          className="shrink-0 border-emerald-300 text-emerald-700 hover:bg-emerald-100 dark:border-emerald-800 dark:text-emerald-300 dark:hover:bg-emerald-900/40"
          onClick={() => void loadInsight()}
          disabled={aiLoading}
        >
          {aiLoading ? <LoaderCircle className="size-4 animate-spin" /> : <Sparkles className="size-4" />}
          {aiText ? 'Atualizar insight' : 'Insight IA'}
        </Button>
      </div>

      {/* Passo 2 — Comparação automática (matriz) */}
      <Card className="overflow-hidden rounded-xl border bg-card">
        <div className="flex items-center justify-between border-b p-4">
          <div>
            <p className="font-semibold">Comparação de preços</p>
            <p className="text-muted-foreground text-xs">
              {rows.length} artigos da sua compra · {markets.length} mercados · preços efetivos com promoções
            </p>
          </div>
          <Badge variant="outline" className="shrink-0 text-[11px]">
            {formatEuro(data.basketTotal)} ao melhor preço
          </Badge>
        </div>
        <div className="overflow-x-auto">
          <Table className="min-w-[640px]">
            <TableHeader>
              <TableRow>
                <TableHead className="sticky left-0 z-10 bg-card">Produto</TableHead>
                {markets.map((m) => (
                  <TableHead key={m.id} className="text-center">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: m.color ?? '#a3a3a3' }} />
                      {m.name}
                    </span>
                  </TableHead>
                ))}
                <TableHead className="text-right">Melhor Preço</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={markets.length + 2} className="py-8 text-center text-muted-foreground">
                    A lista semanal está vazia — planeie refeições ou adicione artigos à lista de compras.
                  </TableCell>
                </TableRow>
              ) : (
                rows.map((r) => (
                  <TableRow key={r.ingredientId}>
                    <TableCell className="sticky left-0 z-10 bg-card">
                      <div className="font-medium">{r.name}</div>
                      <div className="text-muted-foreground text-xs">
                        × {formatQty(r.quantity)} {r.unit}
                      </div>
                    </TableCell>
                    {markets.map((m) => {
                      const cell = r.prices[m.id]
                      const isBest = r.bestMarketId === m.id
                      return (
                        <TableCell key={m.id} className="text-center">
                          {cell ? (
                            <span
                              className={cn(
                                'inline-flex flex-col items-center rounded-md px-2 py-1',
                                isBest && 'bg-emerald-100 font-semibold text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200',
                              )}
                            >
                              <span>{formatEuro(cell.price)}</span>
                              {cell.promo && (
                                <span className="max-w-24 truncate text-[10px] font-normal text-amber-700 dark:text-amber-300">
                                  {cell.promo}
                                </span>
                              )}
                            </span>
                          ) : (
                            <span className="text-muted-foreground/40">—</span>
                          )}
                        </TableCell>
                      )
                    })}
                    <TableCell className="text-right">
                      {r.bestMarketId ? (
                        <div className="flex flex-col items-end">
                          <Badge className="border-transparent bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">
                            {markets.find((m) => m.id === r.bestMarketId)?.name ?? '—'}
                          </Badge>
                          <span className="text-muted-foreground mt-0.5 text-[11px]">
                            {formatEuro(r.lineTotal)}
                          </span>
                        </div>
                      ) : (
                        <span className="text-muted-foreground/40">—</span>
                      )}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </Card>

      {/* Passo 3 — Ranking global */}
      {winner && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-5">
          <div className="flex flex-col justify-center rounded-xl border border-emerald-300 bg-gradient-to-br from-emerald-50 to-card p-6 dark:border-emerald-800 dark:from-emerald-900/20 dark:to-card lg:col-span-2">
            <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700 dark:text-emerald-300">
              Melhor mercado para esta compra
            </p>
            <div className="mt-2 flex items-baseline gap-2">
              <p className="text-2xl font-bold tracking-tight">{winner.name}</p>
              <p className="text-2xl font-bold text-emerald-700 dark:text-emerald-300">{formatEuro(winner.total)}</p>
            </div>
            <div className="mt-3 space-y-1 text-sm">
              {ranking.slice(1).map((r) => (
                <p key={r.marketId} className="text-muted-foreground">
                  Poupa <span className="font-semibold text-emerald-700 dark:text-emerald-300">{formatEuro(r.diffFromBest)}</span> face ao {r.name}
                </p>
              ))}
              {ranking.length === 1 && (
                <p className="text-muted-foreground">Apenas um mercado com preços para esta compra.</p>
              )}
            </div>
            <Button
              className="mt-4 w-full bg-emerald-600 text-white hover:bg-emerald-700"
              onClick={handleCart}
            >
              Adicionar ao Carrinho ({cartMarketName ?? 'mercado'})
            </Button>
          </div>

          <div className="rounded-xl border bg-card p-4 lg:col-span-3">
            <p className="mb-3 font-semibold">Custo total por mercado</p>
            <div className="space-y-2">
              {ranking.map((r, index) => (
                <div
                  key={r.marketId}
                  className={cn(
                    'flex items-center gap-3 rounded-lg border p-2.5',
                    index === 0 && 'border-emerald-300 bg-emerald-50/60 dark:border-emerald-800 dark:bg-emerald-900/20',
                  )}
                >
                  <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-bold">
                    {index + 1}
                  </span>
                  <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: r.color ?? '#a3a3a3' }} />
                  <span className="min-w-0 flex-1 truncate text-sm font-medium">{r.name}</span>
                  {r.missing > 0 && (
                    <Badge variant="outline" className="shrink-0 gap-1 border-amber-300 text-[10px] text-amber-700 dark:border-amber-800 dark:text-amber-300">
                      <AlertTriangle className="size-3" /> {r.missing} sem preço
                    </Badge>
                  )}
                  <span className="shrink-0 text-sm font-semibold">{formatEuro(r.total)}</span>
                  <span
                    className={cn(
                      'w-16 shrink-0 text-right text-xs',
                      index === 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-muted-foreground',
                    )}
                  >
                    {index === 0 ? 'melhor' : `+${r.diffPct}%`}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Passo 4 — Produtos críticos */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {data.mostExpensive && (
          <Card className="rounded-xl border p-4">
            <div className="flex items-center gap-2">
              <div className="flex size-8 items-center justify-center rounded-full bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300">
                <TrendingUp className="size-4" />
              </div>
              <div>
                <p className="text-sm font-semibold">Produto mais caro</p>
                <p className="text-muted-foreground text-xs">{data.mostExpensive.name}</p>
              </div>
            </div>
            <div className="mt-3 grid grid-cols-3 gap-2 text-center">
              <div className="rounded-lg bg-muted/50 p-2">
                <p className="text-[11px] text-muted-foreground">Mais barato</p>
                <p className="text-sm font-bold">{formatEuro(data.mostExpensive.min)}</p>
                <p className="text-[10px] text-muted-foreground">{data.mostExpensive.minMarket ?? '—'}</p>
              </div>
              <div className="rounded-lg bg-muted/50 p-2">
                <p className="text-[11px] text-muted-foreground">Mais caro</p>
                <p className="text-sm font-bold">{formatEuro(data.mostExpensive.max)}</p>
                <p className="text-[10px] text-muted-foreground">{data.mostExpensive.maxMarket ?? '—'}</p>
              </div>
              <div className="rounded-lg bg-amber-100/60 p-2 dark:bg-amber-900/30">
                <p className="text-[11px] text-amber-700 dark:text-amber-300">Diferença</p>
                <p className="text-sm font-bold text-amber-800 dark:text-amber-200">{formatEuro(data.mostExpensive.diff)}</p>
              </div>
            </div>
          </Card>
        )}
        {data.cheapest && (
          <Card className="rounded-xl border p-4">
            <div className="flex items-center gap-2">
              <div className="flex size-8 items-center justify-center rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">
                <TrendingDown className="size-4" />
              </div>
              <div>
                <p className="text-sm font-semibold">Produto mais barato</p>
                <p className="text-muted-foreground text-xs">{data.cheapest.name}</p>
              </div>
            </div>
            <div className="mt-3 grid grid-cols-3 gap-2 text-center">
              <div className="rounded-lg bg-emerald-100/60 p-2 dark:bg-emerald-900/30">
                <p className="text-[11px] text-emerald-700 dark:text-emerald-300">Melhor preço</p>
                <p className="text-sm font-bold text-emerald-800 dark:text-emerald-200">{formatEuro(data.cheapest.min)}</p>
                <p className="text-[10px] text-muted-foreground">{data.cheapest.minMarket ?? '—'}</p>
              </div>
              <div className="rounded-lg bg-muted/50 p-2">
                <p className="text-[11px] text-muted-foreground">Mais caro</p>
                <p className="text-sm font-bold">{formatEuro(data.cheapest.max)}</p>
                <p className="text-[10px] text-muted-foreground">{data.cheapest.maxMarket ?? '—'}</p>
              </div>
              <div className="rounded-lg bg-muted/50 p-2">
                <p className="text-[11px] text-muted-foreground">Diferença</p>
                <p className="text-sm font-bold">{formatEuro(data.cheapest.diff)}</p>
              </div>
            </div>
          </Card>
        )}
      </div>
    </div>
  )
}

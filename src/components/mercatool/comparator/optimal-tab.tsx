'use client'

// FASE 2.3 — Modo "Compra Ótima": distribuição otimizada por vários mercados
// Considera preços, portes de entrega, distância, combustível e valor mínimo de encomenda.
import { useCallback, useEffect, useState } from 'react'
import {
  AlertTriangle,
  BadgeCheck,
  CarFront,
  Fuel,
  LoaderCircle,
  MapPin,
  Package,
  Sparkles,
  Truck,
} from 'lucide-react'

import { api, formatEuro, formatQty } from '@/lib/api'
import { toast } from '@/hooks/use-toast'
import { cn } from '@/lib/utils'
import type {
  AiInsightDTO,
  MarketMetaDTO,
  OptimalMode,
  OptimalResultDTO,
  PreferencesDTO,
} from '@/lib/types'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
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

const OPTIMAL_NAMES = ['Continente', 'Mercadona', 'Pingo Doce', 'Auchan']

interface OptimalTabProps {
  householdId: string
  prefs: PreferencesDTO | null
  onCart: (payload: { marketId: string; items: { ingredientId?: string; name: string; quantity: number; unit: string }[]; estimatedTotal?: number }) => void
}

export function OptimalTab({ householdId, prefs, onCart }: OptimalTabProps) {
  const [markets, setMarkets] = useState<MarketMetaDTO[]>([])
  const [metaLoading, setMetaLoading] = useState(true)
  const [mode, setMode] = useState<OptimalMode>('entrega')
  const [fuelPerKm, setFuelPerKm] = useState('0.35')
  const [maxMarkets, setMaxMarkets] = useState('4')
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [distances, setDistances] = useState<Record<string, string>>({})
  const [result, setResult] = useState<OptimalResultDTO | null>(null)
  const [solving, setSolving] = useState(false)
  const [aiText, setAiText] = useState<string | null>(null)
  const [aiSource, setAiSource] = useState<'ia' | 'local' | null>(null)
  const [aiLoading, setAiLoading] = useState(false)

  useEffect(() => {
    if (!householdId) return
    let cancelled = false
    api
      .get<{ markets: MarketMetaDTO[] }>(`/api/connections?householdId=${householdId}`)
      .then((res) => {
        if (cancelled) return
        const eligible = res.markets
          .filter((m) => OPTIMAL_NAMES.includes(m.name))
          .sort((a, b) => OPTIMAL_NAMES.indexOf(a.name) - OPTIMAL_NAMES.indexOf(b.name))
        setMarkets(eligible)
        setSelectedIds(eligible.map((m) => m.id))
        const dist: Record<string, string> = {}
        for (const m of eligible) dist[m.id] = String(m.distanceKm)
        setDistances(dist)
      })
      .catch((err: unknown) => {
        if (!cancelled) toast({ title: 'Erro', description: getErrorMessage(err), variant: 'destructive' })
      })
      .finally(() => {
        if (!cancelled) setMetaLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [householdId])

  const loadInsight = useCallback(async (res: OptimalResultDTO) => {
    setAiLoading(true)
    try {
      const ins = await api.post<AiInsightDTO>('/api/ai/insight', {
        householdId,
        kind: 'otima',
        data: {
          suggestion: res.suggestion,
          totalCost: res.totalCost,
          savingsVsSingleBest: res.savingsVsSingleBest,
          savingsVsPreferred: res.savingsVsPreferred,
          singleBestMarket: res.singleBest?.marketName ?? null,
          marketsUsed: res.groups.map((g) => g.marketName),
          preferredMarket: prefs?.preferredMarketName ?? null,
          mode: res.mode,
          itemCount: res.assignedCount,
        },
      })
      setAiText(ins.text)
      setAiSource(ins.source)
    } catch {
      setAiText(res.suggestion)
      setAiSource('local')
    } finally {
      setAiLoading(false)
    }
  }, [householdId, prefs?.preferredMarketName])

  const solve = useCallback(async () => {
    if (!householdId || selectedIds.length === 0) return
    setSolving(true)
    setAiText(null)
    setAiSource(null)
    try {
      const distNumeric: Record<string, number> = {}
      for (const [mid, v] of Object.entries(distances)) distNumeric[mid] = Number(v) || 0
      const res = await api.post<OptimalResultDTO>('/api/optimize', {
        householdId,
        mode,
        fuelPerKm: Number(fuelPerKm) || 0.35,
        maxMarkets: Number(maxMarkets) || 4,
        marketIds: selectedIds,
        distances: distNumeric,
      })
      setResult(res)
      if (res.ok) void loadInsight(res)
    } catch (err) {
      toast({ title: 'Erro', description: getErrorMessage(err), variant: 'destructive' })
    } finally {
      setSolving(false)
    }
  }, [householdId, selectedIds, distances, mode, fuelPerKm, maxMarkets, loadInsight])

  const maxScenario = result?.scenarios.reduce((a, s) => Math.max(a, s.totalCost), 0) ?? 0

  return (
    <div className="space-y-5">
      {/* Configuração */}
      <Card className="rounded-xl border bg-card p-4 md:p-6">
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <div className="space-y-4">
            <div>
              <Label className="text-sm font-medium">Modo de compra</Label>
              <RadioGroup
                value={mode}
                onValueChange={(v) => setMode(v as OptimalMode)}
                className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2"
              >
                <Label
                  htmlFor="mode-entrega"
                  className={cn(
                    'flex cursor-pointer items-start gap-2 rounded-lg border p-3',
                    mode === 'entrega' && 'border-emerald-400 bg-emerald-50 dark:border-emerald-700 dark:bg-emerald-900/20',
                  )}
                >
                  <RadioGroupItem id="mode-entrega" value="entrega" className="mt-0.5" />
                  <span className="flex items-center gap-1.5 text-sm font-medium">
                    <Truck className="size-4" /> Entrega ao domicílio
                  </span>
                  <span className="text-muted-foreground block text-xs">
                    Portes de entrega + valor mínimo de encomenda
                  </span>
                </Label>
                <Label
                  htmlFor="mode-recolha"
                  className={cn(
                    'flex cursor-pointer items-start gap-2 rounded-lg border p-3',
                    mode === 'recolha' && 'border-emerald-400 bg-emerald-50 dark:border-emerald-700 dark:bg-emerald-900/20',
                  )}
                >
                  <RadioGroupItem id="mode-recolha" value="recolha" className="mt-0.5" />
                  <span className="flex items-center gap-1.5 text-sm font-medium">
                    <CarFront className="size-4" /> Recolha no local
                  </span>
                  <span className="text-muted-foreground block text-xs">
                    Combustível da deslocação (ida e volta)
                  </span>
                </Label>
              </RadioGroup>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className={cn(mode === 'entrega' && 'opacity-50')}>
                <Label htmlFor="fuel" className="flex items-center gap-1.5 text-sm font-medium">
                  <Fuel className="size-3.5" /> Combustível (€/km)
                </Label>
                <Input
                  id="fuel"
                  type="number"
                  min="0.05"
                  max="2"
                  step="0.05"
                  value={fuelPerKm}
                  onChange={(e) => setFuelPerKm(e.target.value)}
                  className="mt-1.5"
                  disabled={mode === 'entrega'}
                />
              </div>
              <div>
                <Label htmlFor="max-markets" className="text-sm font-medium">
                  Máx. de mercados
                </Label>
                <Select value={maxMarkets} onValueChange={setMaxMarkets}>
                  <SelectTrigger id="max-markets" className="mt-1.5">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {['1', '2', '3', '4'].map((v) => (
                      <SelectItem key={v} value={v}>
                        {v} {v === '1' ? 'mercado' : 'mercados'}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          </div>

          <div className="space-y-3">
            <Label className="text-sm font-medium">Mercados incluídos na otimização</Label>
            {metaLoading ? (
              <Skeleton className="h-36 w-full rounded-lg" />
            ) : (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {markets.map((m) => {
                  const checked = selectedIds.includes(m.id)
                  return (
                    <div
                      key={m.id}
                      className={cn(
                        'rounded-lg border p-3',
                        checked && 'border-emerald-400 bg-emerald-50/60 dark:border-emerald-700 dark:bg-emerald-900/20',
                      )}
                    >
                      <div className="flex items-center gap-2">
                        <Checkbox
                          id={`opt-m-${m.id}`}
                          checked={checked}
                          onCheckedChange={(v) =>
                            setSelectedIds((prev) =>
                              v === true ? [...prev, m.id] : prev.filter((x) => x !== m.id),
                            )
                          }
                        />
                        <span className="size-2.5 rounded-full" style={{ backgroundColor: m.color ?? '#a3a3a3' }} />
                        <label htmlFor={`opt-m-${m.id}`} className="min-w-0 flex-1 cursor-pointer truncate text-sm font-medium">
                          {m.name}
                        </label>
                        {m.connectionStatus === 'ligado' && <BadgeCheck className="size-4 text-emerald-600 dark:text-emerald-400" />}
                      </div>
                      <div className="text-muted-foreground mt-1.5 space-y-0.5 text-[11px]">
                        <p>
                          Portes {formatEuro(m.deliveryFee)} · mín. {formatEuro(m.minOrderValue)}
                        </p>
                        <div className="flex items-center gap-1.5">
                          <MapPin className="size-3" />
                          <Input
                            type="number"
                            min="0.1"
                            max="60"
                            step="0.1"
                            className="h-6 w-20 px-1.5 text-[11px]"
                            value={distances[m.id] ?? ''}
                            onChange={(e) => setDistances((prev) => ({ ...prev, [m.id]: e.target.value }))}
                            aria-label={`Distância até ${m.name} em km`}
                          />
                          <span>km</span>
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
            <Button
              className="w-full bg-emerald-600 text-white hover:bg-emerald-700"
              onClick={() => void solve()}
              disabled={solving || metaLoading || selectedIds.length === 0}
            >
              {solving ? <LoaderCircle className="size-4 animate-spin" /> : <Sparkles className="size-4" />}
              {solving ? 'A otimizar...' : 'Calcular Compra Ótima'}
            </Button>
          </div>
        </div>
      </Card>

      {/* Resultados */}
      {solving && <Skeleton className="h-64 w-full rounded-xl" />}

      {!solving && result && !result.ok && (
        <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800 dark:border-amber-900/50 dark:bg-amber-900/20 dark:text-amber-200">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" />
          {result.reason ?? 'Não foi possível calcular a compra ótima.'}
        </div>
      )}

      {!solving && result && result.ok && (
        <div className="space-y-4">
          {/* Hero: custo total otimizado */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <div className="flex flex-col justify-center rounded-xl border border-emerald-300 bg-gradient-to-br from-emerald-50 to-card p-6 dark:border-emerald-800 dark:from-emerald-900/20 dark:to-card">
              <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700 dark:text-emerald-300">
                Custo total otimizado
              </p>
              <div className="mt-1 flex items-baseline gap-2">
                <p className="text-3xl font-bold tracking-tight">{formatEuro(result.totalCost)}</p>
                <Badge className="border-transparent bg-emerald-600 text-[10px] text-white">
                  {result.mode === 'entrega' ? 'Entrega' : 'Recolha'}
                </Badge>
              </div>
              <p className="text-muted-foreground mt-1 text-xs">
                {result.assignedCount} artigos em {result.groups.length}{' '}
                {result.groups.length === 1 ? 'mercado' : 'mercados'} · artigos{' '}
                {formatEuro(result.itemsCost)} + fixos {formatEuro(result.fixedCostTotal)}
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                {result.savingsVsSingleBest > 0.004 && (
                  <Badge className="border-transparent bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200">
                    Poupa {formatEuro(result.savingsVsSingleBest)} vs 1 mercado
                  </Badge>
                )}
                {result.savingsVsPreferred > 0.004 && result.preferredPlan && (
                  <Badge variant="outline" className="border-emerald-300 text-emerald-800 dark:border-emerald-700 dark:text-emerald-200">
                    Poupa {formatEuro(result.savingsVsPreferred)} vs {result.preferredPlan.marketName}
                  </Badge>
                )}
              </div>
            </div>

            {/* Escada de cenários */}
            <div className="rounded-xl border bg-card p-4 lg:col-span-2">
              <p className="mb-3 font-semibold">Cenários por número de mercados</p>
              <div className="space-y-2">
                {result.scenarios.map((s) => {
                  const isBest = s.totalCost === Math.min(...result.scenarios.map((x) => x.totalCost))
                  return (
                    <div key={s.marketCount} className="flex items-center gap-3">
                      <span className="w-24 shrink-0 text-xs text-muted-foreground">
                        {s.marketCount} {s.marketCount === 1 ? 'mercado' : 'mercados'}
                      </span>
                      <div className="h-6 flex-1 overflow-hidden rounded-md bg-muted">
                        <div
                          className={cn(
                            'h-full rounded-md',
                            isBest ? 'bg-emerald-500' : 'bg-emerald-500/40',
                          )}
                          style={{ width: `${Math.max(6, (s.totalCost / (maxScenario || 1)) * 100)}%` }}
                        />
                      </div>
                      <span className={cn('w-20 shrink-0 text-right text-sm font-semibold', isBest && 'text-emerald-700 dark:text-emerald-300')}>
                        {formatEuro(s.totalCost)}
                      </span>
                      <span className="hidden w-40 shrink-0 truncate text-right text-[11px] text-muted-foreground sm:block">
                        {s.marketNames.join(' + ')}
                      </span>
                    </div>
                  )
                })}
              </div>
              {result.unassignedItems.length > 0 && (
                <p className="mt-3 flex items-start gap-1.5 text-xs text-amber-700 dark:text-amber-300">
                  <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
                  Sem preços nos mercados selecionados: {result.unassignedItems.join(', ')}
                </p>
              )}
            </div>
          </div>

          {/* Sugestão + Insight IA */}
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 dark:border-emerald-900/50 dark:bg-emerald-900/20">
            <div className="flex items-start gap-2">
              <Sparkles className="mt-0.5 size-4 shrink-0 text-emerald-700 dark:text-emerald-300" />
              <div>
                <p className="text-sm leading-relaxed text-emerald-900 dark:text-emerald-100">
                  {aiText ?? result.suggestion}
                  {aiSource === 'ia' && (
                    <Badge className="ml-2 border-transparent bg-emerald-600 text-[10px] text-white">IA</Badge>
                  )}
                </p>
                {aiLoading && (
                  <p className="text-muted-foreground mt-1 flex items-center gap-1.5 text-xs">
                    <LoaderCircle className="size-3 animate-spin" /> A gerar insight IA...
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* Grupos por mercado */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {result.groups.map((g) => (
              <div key={g.marketId} className="flex flex-col rounded-xl border bg-card p-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="size-3 shrink-0 rounded-full" style={{ backgroundColor: g.color ?? '#a3a3a3' }} />
                    <p className="truncate font-semibold">{g.marketName}</p>
                  </div>
                  <Badge
                    className={cn(
                      'shrink-0 border-transparent text-[10px]',
                      g.meetsMinOrder
                        ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300'
                        : 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200',
                    )}
                  >
                    {g.meetsMinOrder ? 'mín. cumprido' : 'abaixo do mín.'}
                  </Badge>
                </div>
                <p className="text-muted-foreground mt-0.5 text-[11px]">
                  {g.distanceKm} km · mín. {formatEuro(g.minOrderValue)}
                </p>
                <div className="mt-3 max-h-44 space-y-1 overflow-y-auto pr-1 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-muted-foreground/30 [&::-webkit-scrollbar]:w-1.5">
                  {g.items.map((it) => (
                    <div key={it.ingredientId} className="flex items-baseline justify-between gap-2 text-sm">
                      <span className="min-w-0 truncate">
                        {it.name} <span className="text-muted-foreground text-xs">× {formatQty(it.quantity)} {it.unit}</span>
                      </span>
                      <span className="shrink-0 text-xs font-medium">{formatEuro(it.lineTotal)}</span>
                    </div>
                  ))}
                </div>
                <div className="mt-3 space-y-1 border-t pt-2 text-sm">
                  <div className="flex justify-between text-muted-foreground">
                    <span>Artigos</span>
                    <span>{formatEuro(g.subtotal)}</span>
                  </div>
                  <div className="flex justify-between text-muted-foreground">
                    <span className="inline-flex items-center gap-1">
                      {g.fixedLabel === 'Portes de entrega' ? <Truck className="size-3.5" /> : <Fuel className="size-3.5" />}
                      {g.fixedLabel}
                    </span>
                    <span>{formatEuro(g.fixedCost)}</span>
                  </div>
                  <div className="flex justify-between font-semibold">
                    <span>Total</span>
                    <span className="text-emerald-700 dark:text-emerald-300">{formatEuro(g.total)}</span>
                  </div>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  className="mt-3 w-full"
                  onClick={() =>
                    onCart({
                      marketId: g.marketId,
                      items: g.items.map((it) => ({ ingredientId: it.ingredientId, name: it.name, quantity: it.quantity, unit: it.unit })),
                      estimatedTotal: g.subtotal,
                    })
                  }
                >
                  <Package className="size-4" /> Adicionar ao Carrinho
                </Button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

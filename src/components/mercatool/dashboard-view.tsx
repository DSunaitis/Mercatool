'use client'

// Dashboard Executivo — Home Intelligence Platform
// Widgets: KPIs, índices 0-100, previsões financeiras, top-10 validade,
// planeador de rutura, receitas imediatas/parciais, sugestão do dia
import { useEffect, useState } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Progress } from '@/components/ui/progress'
import { Separator } from '@/components/ui/separator'
import { useToast } from '@/hooks/use-toast'
import { useAppStore } from '@/lib/store'
import { api, daysUntilExpiration, formatDate, formatEuro, formatQty, MEAL_TYPE_LABELS } from '@/lib/api'
import { RecipeDialog } from '@/components/mercatool/recipe-dialog'
import { CategoryIcon } from '@/components/mercatool/category-icon'
import type { DashboardDTO, RecipeDTO, HomeIntelligenceDTO } from '@/lib/types'
import {
  LayoutDashboard,
  Package,
  AlertTriangle,
  CalendarClock,
  PiggyBank,
  Sparkles,
  ChefHat,
  Eye,
  Plus,
  ShoppingBag,
  Bot,
  ArrowRight,
  UtensilsCrossed,
  Wallet,
  CalendarDays,
  Gauge,
  Leaf,
  Trash2,
  Banknote,
  TrendingUp,
  TrendingDown,
  Timer,
  LineChart,
} from 'lucide-react'

export function DashboardView({ refreshKey }: { refreshKey: number }) {
  const { household, user, setView } = useAppStore()
  const { toast } = useToast()
  const [data, setData] = useState<DashboardDTO | null>(null)
  const [hi, setHi] = useState<HomeIntelligenceDTO | null>(null)
  const [loading, setLoading] = useState(true)
  const [suggestionOpen, setSuggestionOpen] = useState(false)

  useEffect(() => {
    if (!household) return
    let cancelled = false
    Promise.all([
      api.get<DashboardDTO>(`/api/dashboard?householdId=${household.id}`),
      api.get<HomeIntelligenceDTO>(`/api/home-intelligence?householdId=${household.id}`).catch(() => null),
    ])
      .then(([d, intel]) => {
        if (cancelled) return
        setData(d)
        setHi(intel)
      })
      .catch((e) => {
        if (!cancelled) {
          toast({ title: 'Erro', description: e instanceof Error ? e.message : 'Erro no dashboard', variant: 'destructive' })
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [household?.id, refreshKey, toast])

  if (!household) return null

  const firstName = user?.name?.split(' ')[0] ?? 'Utilizador'

  const kpis = [
    { label: 'Stock Atual', value: data ? `${data.productCount}` : '—', sub: 'produtos', icon: Package, tone: 'emerald' },
    { label: 'Produtos a Expirar', value: data ? `${data.expiringSoon}` : '—', sub: 'nos próximos 3 dias', icon: AlertTriangle, tone: data && data.expiringSoon > 0 ? 'red' : 'emerald' },
    { label: 'Próxima Compra', value: data ? `${data.nextShoppingDays}` : '—', sub: 'dias estimados', icon: CalendarClock, tone: 'emerald' },
    { label: 'Poupança Estimada', value: data ? formatEuro(data.savings) : '—', sub: 'últimos 30 dias', icon: PiggyBank, tone: 'emerald' },
  ]

  const execKpis = hi
    ? [
        { label: 'Valor em Stock', value: formatEuro(hi.inventory.stockValue), icon: Banknote, hint: `${hi.inventory.productCount} produtos` },
        { label: 'Cobertura Alimentar', value: `${hi.inventory.coverageDays}d`, icon: CalendarDays, hint: 'dias de autonomia' },
        { label: 'Receitas Imediatas', value: `${hi.recipes.immediateCount}`, icon: ChefHat, hint: 'executáveis já' },
        { label: 'Receitas Parciais', value: `${hi.recipes.partialCount}`, icon: UtensilsCrossed, hint: 'compra parcial' },
        { label: 'Poupança Potencial', value: formatEuro(hi.recipes.potentialSavings), icon: PiggyBank, hint: 'cozinhar sem comprar' },
        { label: 'Desperdício Evitado', value: formatEuro(hi.recipes.wasteAvoidedTotal), icon: Leaf, hint: 'receitas por validade' },
      ]
    : []

  function expiringTone(days: number | null) {
    if (days === null) return 'bg-muted text-muted-foreground'
    if (days <= 0) return 'bg-red-100 text-red-700 dark:bg-red-950/50 dark:text-red-300'
    if (days <= 3) return 'bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300'
    return 'bg-muted text-muted-foreground'
  }

  const forecast30 = hi?.finance.forecasts.find((f) => f.days === 30)?.amount ?? 0
  const forecast7 = hi?.finance.forecasts.find((f) => f.days === 7)?.amount ?? 0
  const forecast365 = hi?.finance.forecasts.find((f) => f.days === 365)?.amount ?? 0

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6 px-4 py-6">
      {/* Cabeçalho */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex items-start gap-3">
          <span className="flex size-11 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">
            <LayoutDashboard className="size-5" />
          </span>
          <div>
            <h2 className="text-2xl font-bold tracking-tight">Olá, {firstName}</h2>
            <p className="text-muted-foreground">
              {household.name} · {household.residents.length} {household.residents.length === 1 ? 'pessoa' : 'pessoas'}
              {household.objective ? ` · objetivo: ${household.objective}` : ''}
            </p>
          </div>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={() => setView('inventory')} className="gap-1.5">
            <Plus className="size-4" /> Adicionar produto
          </Button>
          <Button variant="outline" size="sm" onClick={() => setView('assistant')} className="gap-1.5">
            <Bot className="size-4" /> Perguntar à IA
          </Button>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {kpis.map((k) => (
          <Card key={k.label}>
            <CardContent className="p-4 md:p-6">
              <div className="flex items-center justify-between">
                <p className="text-sm text-muted-foreground">{k.label}</p>
                <k.icon
                  className={`size-4.5 ${k.tone === 'red' ? 'text-red-500' : 'text-emerald-600 dark:text-emerald-400'}`}
                />
              </div>
              {loading ? (
                <Skeleton className="mt-2 h-8 w-20" />
              ) : (
                <p className={`mt-1 text-2xl font-bold md:text-3xl ${k.tone === 'red' && data && data.expiringSoon > 0 ? 'text-red-600 dark:text-red-400' : ''}`}>
                  {k.value}
                  <span className="ml-1.5 text-xs font-normal text-muted-foreground">{k.sub}</span>
                </p>
              )}
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Dashboard Executivo — Home Intelligence */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <Gauge className="size-4.5 text-emerald-600 dark:text-emerald-400" /> Dashboard Executivo
            <span className="text-xs font-normal text-muted-foreground">Copilot doméstico de gestão alimentar</span>
          </CardTitle>
        </CardHeader>
        <CardContent className="p-4 pt-0 md:p-6 md:pt-0">
          {loading || !hi ? (
            <div className="space-y-3">
              <Skeleton className="h-20 w-full" />
              <Skeleton className="h-16 w-full" />
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
                {execKpis.map((k) => (
                  <div key={k.label} className="rounded-xl border bg-muted/40 p-3">
                    <div className="flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
                      <k.icon className="size-3.5 text-emerald-600 dark:text-emerald-400" />
                      {k.label}
                    </div>
                    <p className="mt-1 text-lg font-bold md:text-xl">{k.value}</p>
                    <p className="text-[10px] text-muted-foreground">{k.hint}</p>
                  </div>
                ))}
              </div>

              {/* Índices 0-100 */}
              <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div className="rounded-xl border p-3">
                  <div className="flex items-center justify-between text-sm">
                    <span className="flex items-center gap-1.5 font-medium">
                      <Gauge className="size-4 text-emerald-600 dark:text-emerald-400" /> Eficiência Alimentar
                    </span>
                    <span className="font-bold text-emerald-600 dark:text-emerald-400">{hi.indices.efficiency}/100</span>
                  </div>
                  <Progress value={hi.indices.efficiency} className="mt-2 h-2" />
                  <p className="mt-1.5 text-[11px] text-muted-foreground">Receitas possíveis, cobertura e gestão do stock</p>
                </div>
                <div className="rounded-xl border p-3">
                  <div className="flex items-center justify-between text-sm">
                    <span className="flex items-center gap-1.5 font-medium">
                      <Leaf className="size-4 text-emerald-600 dark:text-emerald-400" /> Sustentabilidade
                    </span>
                    <span className="font-bold text-emerald-600 dark:text-emerald-400">{hi.indices.sustainability}/100</span>
                  </div>
                  <Progress value={hi.indices.sustainability} className="mt-2 h-2" />
                  <p className="mt-1.5 text-[11px] text-muted-foreground">Desperdício e valor em risco de expirar</p>
                </div>
                <div className="rounded-xl border p-3">
                  <div className="flex items-center justify-between text-sm">
                    <span className="flex items-center gap-1.5 font-medium">
                      <Trash2 className="size-4 text-red-500" /> Desperdício
                    </span>
                    <span className={`font-bold ${hi.indices.waste > 50 ? 'text-red-600 dark:text-red-400' : 'text-amber-600 dark:text-amber-400'}`}>
                      {hi.indices.waste}/100
                    </span>
                  </div>
                  <Progress value={hi.indices.waste} className="mt-2 h-2 [&>div]:bg-red-500" />
                  <p className="mt-1.5 text-[11px] text-muted-foreground">Quanto mais baixo, melhor a gestão do lar</p>
                </div>
              </div>

              {/* Motor financeiro resumido */}
              <div className="mt-4 grid grid-cols-2 gap-3 rounded-xl border bg-muted/40 p-3 lg:grid-cols-6">
                <div>
                  <p className="flex items-center gap-1 text-[11px] text-muted-foreground"><Wallet className="size-3.5" /> Previsão semanal</p>
                  <p className="text-base font-bold">{formatEuro(forecast7)}</p>
                </div>
                <div>
                  <p className="flex items-center gap-1 text-[11px] text-muted-foreground"><Wallet className="size-3.5" /> Previsão mensal</p>
                  <p className="text-base font-bold">{formatEuro(forecast30)}</p>
                </div>
                <div>
                  <p className="flex items-center gap-1 text-[11px] text-muted-foreground"><TrendingUp className="size-3.5" /> Anualizado</p>
                  <p className="text-base font-bold">{formatEuro(forecast365)}</p>
                </div>
                <div>
                  <p className="flex items-center gap-1 text-[11px] text-muted-foreground"><TrendingUp className="size-3.5" /> Inflação alimentar</p>
                  <p className={`text-base font-bold ${hi.finance.inflationPct > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
                    {hi.finance.inflationPct > 0 ? '+' : ''}{hi.finance.inflationPct}%
                  </p>
                </div>
                <div>
                  <p className="flex items-center gap-1 text-[11px] text-muted-foreground"><Trash2 className="size-3.5" /> Impacto desperdício</p>
                  <p className="text-base font-bold text-red-600 dark:text-red-400">{formatEuro(hi.finance.wasteImpactAnnual)}<span className="text-[10px] font-normal text-muted-foreground">/ano</span></p>
                </div>
                <div>
                  <p className="flex items-center gap-1 text-[11px] text-muted-foreground"><PiggyBank className="size-3.5" /> Poupança acumulada</p>
                  <p className="text-base font-bold text-emerald-600 dark:text-emerald-400">{formatEuro(hi.finance.cumulativeSavings)}</p>
                </div>
              </div>

              {/* Modelos Preditivos (secção 13) — 4 famílias × horizontes */}
              <div className="mt-4 rounded-xl border p-3">
                <p className="flex items-center gap-1.5 text-sm font-medium">
                  <LineChart className="size-4 text-emerald-600 dark:text-emerald-400" /> Modelos Preditivos
                  <span className="text-xs font-normal text-muted-foreground">consumo · reposição · despesa · desperdício (7 / 30 / 90 / 365 dias)</span>
                </p>
                <div className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-4">
                  {(
                    [
                      ['Consumo', hi.forecastSeries.consumo],
                      ['Reposição', hi.forecastSeries.reposicao],
                      ['Despesa', hi.forecastSeries.despesa],
                      ['Desperdício', hi.forecastSeries.desperdicio],
                    ] as const
                  ).map(([label, series]) => (
                    <div key={label} className="rounded-lg bg-muted/50 p-2.5">
                      <p className="text-xs font-semibold">{label}</p>
                      <div className="mt-1.5 space-y-0.5 text-[11px] text-muted-foreground">
                        {series.map((s) => (
                          <p key={s.days} className="flex justify-between">
                            <span>{s.days}d</span>
                            <span className="font-medium text-foreground">{formatEuro(s.value)}</span>
                          </p>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Evolução de preços real (histórico de compras/capturas) */}
              {hi.priceEvolution.length > 0 && (
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <span className="text-xs text-muted-foreground">Maior subida de preço:</span>
                  {hi.priceEvolution.slice(0, 3).map((p) => (
                    <Badge key={p.ingredientId} variant="outline" className={`gap-1 ${p.deltaPct > 0 ? 'text-amber-700 dark:text-amber-300' : 'text-emerald-700 dark:text-emerald-300'}`}>
                      {p.deltaPct > 0 ? <TrendingUp className="size-3" /> : <TrendingDown className="size-3" />}
                      {p.name} {p.firstPrice}€ → {p.lastPrice}€ ({p.deltaPct > 0 ? '+' : ''}{p.deltaPct}%)
                    </Badge>
                  ))}
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {/* Sugestão do dia */}
        <Card className="lg:col-span-2">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <Sparkles className="size-4.5 text-emerald-600 dark:text-emerald-400" /> Sugestão do Dia
            </CardTitle>
          </CardHeader>
          <CardContent className="p-4 pt-0 md:p-6 md:pt-0">
            {loading ? (
              <Skeleton className="h-24 w-full" />
            ) : data?.suggestion ? (
              <div className="rounded-xl border bg-emerald-50/60 p-4 dark:border-emerald-900 dark:bg-emerald-950/30">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h3 className="text-lg font-bold">{data.suggestion.name}</h3>
                    <p className="text-sm text-muted-foreground">
                      {data.suggestion.description ?? 'Refeição equilibrada com base no teu stock'}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {data.suggestion.ingredients.map((ri) => (
                        <Badge key={ri.id} variant="secondary">
                          {ri.ingredient.name} {formatQty(ri.quantity)}{ri.unit !== 'un' ? ri.unit : ' un'}
                        </Badge>
                      ))}
                    </div>
                  </div>
                  <Button size="sm" onClick={() => setSuggestionOpen(true)} className="gap-1.5">
                    <Eye className="size-4" /> Ver Receita
                  </Button>
                </div>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">Sem sugestões por agora. Adiciona produtos ao inventário.</p>
            )}

            <Separator className="my-4" />

            <div className="flex items-center justify-between">
              <h4 className="flex items-center gap-2 text-sm font-semibold">
                <UtensilsCrossed className="size-4 text-muted-foreground" /> Refeições de hoje
              </h4>
              <Button variant="ghost" size="sm" onClick={() => setView('meals')} className="gap-1">
                Ver plano <ArrowRight className="size-3.5" />
              </Button>
            </div>
            <div className="mt-2 space-y-2">
              {loading
                ? [1, 2, 3].map((i) => <Skeleton key={i} className="h-10 w-full" />)
                : data && data.meals.length > 0
                  ? data.meals.map((m) => (
                      <div key={m.id} className="flex items-center justify-between rounded-lg border px-3 py-2 text-sm">
                        <span className="flex items-center gap-2">
                          <ChefHat className="size-4 text-muted-foreground" />
                          <span>
                            <span className="font-medium">{m.recipe.name}</span>
                            <span className="ml-2 text-xs text-muted-foreground">{MEAL_TYPE_LABELS[m.mealType] ?? m.mealType}</span>
                          </span>
                        </span>
                        <Badge
                          variant="secondary"
                          className={
                            m.status === 'concluida'
                              ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300'
                              : undefined
                          }
                        >
                          {m.status === 'concluida' ? 'Concluída' : m.availability}% disponível
                        </Badge>
                      </div>
                    ))
                  : (
                    <p className="text-sm text-muted-foreground">Ainda sem plano para hoje. Gera um em Refeições.</p>
                  )}
            </div>
          </CardContent>
        </Card>

        {/* Produtos próximos da validade — Top 10 críticos */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <AlertTriangle className="size-4.5 text-amber-500" /> Próximos da Validade
              <span className="text-xs font-normal text-muted-foreground">top 10</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 p-4 pt-0 md:p-6 md:pt-0">
            {loading ? (
              [1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-9 w-full" />)
            ) : hi && hi.expiry.alerts.length > 0 ? (
              <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
                {hi.expiry.alerts.slice(0, 10).map((item) => {
                  const official = daysUntilExpiration(item.expirationDate)
                  return (
                    <div key={item.pantryItemId} className="rounded-lg border px-3 py-2 text-sm">
                      <div className="flex items-center justify-between">
                        <span className="flex min-w-0 items-center gap-2">
                          <CategoryIcon className="size-4 shrink-0 text-muted-foreground" />
                          <span className="truncate font-medium">{item.name}</span>
                        </span>
                        <Badge variant="secondary" className={expiringTone(official)}>
                          {official !== null && official <= 0 ? 'Expirado' : `${official}d`}
                        </Badge>
                      </div>
                      <div className="mt-1 flex items-center justify-between text-[11px] text-muted-foreground">
                        <span>
                          {item.atRiskQty > 0
                            ? `risco: ${item.atRiskQty} ${item.unit} (~${item.atRiskValue}€)`
                            : `consumo: ${item.dailyRate} ${item.unit}/dia`}
                        </span>
                        <span>validade efetiva: {item.effectiveDays !== null ? `${item.effectiveDays}d` : '—'}</span>
                      </div>
                    </div>
                  )
                })}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">Nada prestes a expirar. Boa gestão!</p>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Planeador Automático de Compras — Data Prevista de Rutura */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <CalendarDays className="size-4.5 text-emerald-600 dark:text-emerald-400" /> Planeador de Rutura
              <span className="text-xs font-normal text-muted-foreground">reposição prevista</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="p-4 pt-0 md:p-6 md:pt-0">
            {loading ? (
              <Skeleton className="h-24 w-full" />
            ) : hi && hi.replenishment.length > 0 ? (
              <div className="max-h-64 space-y-2 overflow-y-auto pr-1">
                {hi.replenishment.slice(0, 6).map((p) => (
                  <div key={p.ingredientId} className="flex items-center justify-between rounded-lg border px-3 py-2 text-sm">
                    <span className="flex min-w-0 items-center gap-2">
                      <Timer
                        className={`size-4 shrink-0 ${p.level === 'urgente' ? 'text-red-500' : p.level === 'atencao' ? 'text-amber-500' : 'text-emerald-600 dark:text-emerald-400'}`}
                      />
                      <span className="min-w-0">
                        <span className="block truncate font-medium">{p.name}</span>
                        <span className="block text-[11px] text-muted-foreground">
                          {p.currentStock} {p.unit} · {p.perWeek} {p.unit}/sem
                        </span>
                      </span>
                    </span>
                    <span className="text-right">
                      <span className={`block text-xs font-semibold ${p.level === 'urgente' ? 'text-red-600 dark:text-red-400' : p.level === 'atencao' ? 'text-amber-600 dark:text-amber-400' : ''}`}>
                        {p.daysToStockout}d
                      </span>
                      <span className="block text-[10px] text-muted-foreground">{formatDate(p.stockoutDate)}</span>
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">Regista consumos para o motor aprender as tuas ruturas.</p>
            )}
          </CardContent>
        </Card>

        {/* Stock Baixo */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <ShoppingBag className="size-4.5 text-emerald-600 dark:text-emerald-400" /> Stock Baixo
            </CardTitle>
          </CardHeader>
          <CardContent className="p-4 pt-0 md:p-6 md:pt-0">
            {loading ? (
              <Skeleton className="h-16 w-full" />
            ) : data && data.lowStock.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {data.lowStock.map((item) => (
                  <Badge key={item.id} variant="outline" className="py-1.5">
                    {item.ingredient.name} · {formatQty(item.quantity)} {item.unit}
                  </Badge>
                ))}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">Todos os produtos acima do mínimo.</p>
            )}
            <Button size="sm" variant="outline" className="mt-3 w-full" onClick={() => setView('shopping')}>
              Ir à Lista de Compras
            </Button>
          </CardContent>
        </Card>
      </div>

      <RecipeDialog
        recipe={data?.suggestion ?? null}
        open={suggestionOpen}
        onOpenChange={setSuggestionOpen}
        actionLabel="Ver no módulo Refeições"
        onAction={() => {
          setSuggestionOpen(false)
          setView('meals')
        }}
      />
    </div>
  )
}

'use client'

// ============================================================================
// FASE 3.0 — Ativo de Dados Intelligence
// Consumer Intelligence + Food Intelligence + Retail Intelligence
// 4 pilares em produção: 4 Scores · Household Knowledge Graph · Event Sourcing
// parcial · Feature Store. Base para relatórios premium, Data Products, APIs,
// Observatório Nacional e benchmarking alimentar.
// ============================================================================

import { useEffect, useMemo, useState } from 'react'
import {
  Apple,
  BrainCircuit,
  Check,
  Database,
  GitBranch,
  Home,
  LayoutGrid,
  Leaf,
  Network,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Store,
  Tag,
  TrendingUp,
  Users,
  UtensilsCrossed,
  Wallet,
  Zap,
  type LucideIcon,
} from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  PolarAngleAxis,
  PolarGrid,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'

import { api, formatDate } from '@/lib/api'
import { useAppStore } from '@/lib/store'
import { toast } from '@/hooks/use-toast'
import { cn } from '@/lib/utils'
import type {
  EventStreamDTO,
  FeatureStoreDTO,
  GraphDTO,
  ScoresDTO,
  ScoreHistoryPointDTO,
} from '@/lib/types'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'
import { Separator } from '@/components/ui/separator'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'

type ScoresResponse = ScoresDTO & { history: ScoreHistoryPointDTO[] }

// ---------- Helpers ----------
function getErrorMessage(err: unknown): string {
  if (err instanceof Error && err.message) return err.message
  return 'Não foi possível comunicar com o servidor.'
}

function bandLabel(band: string): string {
  switch (band) {
    case 'elite':
      return 'Elite'
    case 'forte':
      return 'Forte'
    case 'equilibrado':
      return 'Equilibrado'
    case 'emergente':
      return 'Emergente'
    case 'critico':
      return 'Crítico'
    default:
      return band
  }
}

function bandBadgeClass(band: string): string {
  switch (band) {
    case 'elite':
      return 'bg-emerald-600 text-white'
    case 'forte':
      return 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-200'
    case 'equilibrado':
      return 'bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-200'
    case 'emergente':
      return 'bg-orange-100 text-orange-800 dark:bg-orange-900/50 dark:text-orange-200'
    default:
      return 'bg-red-100 text-red-800 dark:bg-red-900/50 dark:text-red-200'
  }
}

function scoreTone(v: number): string {
  if (v >= 70) return 'text-emerald-600 dark:text-emerald-400'
  if (v >= 55) return 'text-amber-600 dark:text-amber-400'
  return 'text-red-600 dark:text-red-400'
}

function scoreBarTone(v: number): string {
  if (v >= 70) return 'bg-emerald-500'
  if (v >= 55) return 'bg-amber-500'
  return 'bg-red-500'
}

function freshnessLabel(minutes: number): string {
  if (minutes < 1) return 'agora mesmo'
  if (minutes < 60) return `há ${minutes} min`
  const hours = Math.round(minutes / 60)
  if (hours < 24) return `há ${hours}h`
  return `há ${Math.round(hours / 24)}d`
}

function eventTone(type: string): string {
  switch (type) {
    case 'purchase_registered':
      return 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-200'
    case 'shopping_completed':
      return 'bg-emerald-600 text-white'
    case 'price_changed':
      return 'bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-200'
    case 'recipe_cooked':
      return 'bg-lime-100 text-lime-800 dark:bg-lime-900/50 dark:text-lime-200'
    case 'pantry_consumed':
      return 'bg-muted text-muted-foreground'
    case 'waste_registered':
      return 'bg-red-100 text-red-800 dark:bg-red-900/50 dark:text-red-200'
    case 'list_generated':
      return 'bg-sidebar-accent text-sidebar-foreground'
    default:
      return 'bg-muted text-muted-foreground'
  }
}

// ---------- Sub-componentes ----------

interface ScoreMeta {
  key: 'financial' | 'food' | 'sustainability' | 'resilience'
  name: string
  measures: string
  icon: LucideIcon
  chip: string
}

const SCORE_META: ScoreMeta[] = [
  { key: 'financial', name: 'Financial Health', measures: 'gasto mensal · volatilidade · desperdício', icon: Wallet, chip: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300' },
  { key: 'food', name: 'Food Health', measures: 'nutrição · variedade alimentar', icon: Apple, chip: 'bg-lime-100 text-lime-700 dark:bg-lime-900/40 dark:text-lime-300' },
  { key: 'sustainability', name: 'Sustainability', measures: 'desperdício · quilómetros alimentares', icon: Leaf, chip: 'bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-300' },
  { key: 'resilience', name: 'Resilience', measures: 'planeamento · dependência promocional', icon: ShieldCheck, chip: 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300' },
]

function ScoreCard({ meta, value }: { meta: ScoreMeta; value: number }) {
  const Icon = meta.icon
  return (
    <Card className="p-4">
      <div className="flex items-center justify-between gap-2">
        <span className={cn('flex size-9 items-center justify-center rounded-xl', meta.chip)}>
          <Icon className="size-4.5" />
        </span>
        <span className={cn('font-bold text-3xl tabular-nums', scoreTone(value))}>{value}</span>
      </div>
      <p className="mt-3 font-medium text-sm">{meta.name}</p>
      <p className="text-muted-foreground mt-0.5 text-xs leading-relaxed">{meta.measures}</p>
      <Progress value={value} className="mt-3 h-1.5" indicatorClassName={scoreBarTone(value)} />
    </Card>
  )
}

function ComponentRow({ label, value, detail }: { label: string; value: number; detail: string }) {
  return (
    <div className="space-y-1.5 py-2 first:pt-0 last:pb-0">
      <div className="flex items-center justify-between gap-3 text-sm">
        <span className="font-medium">{label}</span>
        <span className={cn('font-semibold tabular-nums', scoreTone(value))}>{value}</span>
      </div>
      <Progress value={value} className="h-1.5" indicatorClassName={scoreBarTone(value)} />
      <p className="text-muted-foreground text-xs">{detail}</p>
    </div>
  )
}

// ========== Aba 1: os 4 Scores ==========
function ScoresTab({ data, loading }: { data: ScoresResponse | null; loading: boolean }) {
  if (loading || !data) {
    return (
      <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-36 rounded-xl" />
          ))}
        </div>
        <Skeleton className="h-64 rounded-xl" />
      </div>
    )
  }

  const radarData = [
    { score: 'Financeiro', value: data.financial },
    { score: 'Alimentar', value: data.food },
    { score: 'Sustentabilidade', value: data.sustainability },
    { score: 'Resiliência', value: data.resilience },
  ]
  const history = data.history

  return (
    <div className="space-y-6">
      {/* Hero: média + banda */}
      <Card className="flex flex-col items-start gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-4">
          <span className={cn('flex size-14 items-center justify-center rounded-2xl font-bold text-2xl tabular-nums', bandBadgeClass(data.band))}>
            {data.average}
          </span>
          <div>
            <p className="font-semibold">Household Intelligence Score</p>
            <p className="text-muted-foreground text-sm">
              Média das 4 perspetivas · banda <Badge className={cn('ml-1', bandBadgeClass(data.band))}>{bandLabel(data.band)}</Badge>
            </p>
          </div>
        </div>
        <p className="text-muted-foreground max-w-sm text-xs leading-relaxed">
          Os 4 scores substituem o score único orientado ao consumidor: geram relatórios premium e
          dados empresariais (segmentação, benchmarking e observatório).
        </p>
      </Card>

      {/* Os 4 score cards */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {SCORE_META.map((m) => (
          <ScoreCard key={m.key} meta={m} value={data[m.key]} />
        ))}
      </div>

      {/* Radar */}
      <Card className="p-5">
        <div className="mb-2 flex items-center gap-2">
          <TrendingUp className="size-4 text-emerald-600" />
          <h3 className="font-semibold">Perfil Intelligence</h3>
        </div>
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <RadarChart data={radarData} outerRadius="72%">
              <PolarGrid stroke="rgba(5,150,105,0.18)" />
              <PolarAngleAxis dataKey="score" tick={{ fontSize: 11, className: 'fill-muted-foreground' }} />
              <Radar dataKey="value" stroke="#059669" fill="#059669" fillOpacity={0.28} />
              <Tooltip formatter={(v: number | string) => [`${v}/100`, 'Score']} contentStyle={{ fontSize: 12, borderRadius: 10 }} />
            </RadarChart>
          </ResponsiveContainer>
        </div>
      </Card>

      {/* Relatório: breakdown + histórico (aberto a todos os utilizadores registados) */}
      <div className="space-y-6">
          <div className="grid gap-4 lg:grid-cols-2">
            {SCORE_META.map((m) => (
              <Card key={m.key} className="p-5">
                <div className="mb-3 flex items-center gap-2">
                  <span className={cn('flex size-8 items-center justify-center rounded-lg', m.chip)}>
                    <m.icon className="size-4" />
                  </span>
                  <div>
                    <p className="font-medium text-sm">{m.name}</p>
                    <p className="text-muted-foreground text-[11px]">{m.measures}</p>
                  </div>
                </div>
                <Separator />
                <div className="mt-3 space-y-3">
                  {data.components[m.key].map((c) => (
                    <ComponentRow key={c.key} label={c.label} value={c.value} detail={c.detail} />
                  ))}
                </div>
              </Card>
            ))}
          </div>

          <Card className="p-5">
            <div className="mb-2 flex items-center gap-2">
              <Sparkles className="size-4 text-amber-600" />
              <h3 className="font-semibold">Evolução dos scores</h3>
            </div>
            {history.length >= 1 ? (
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={history.map((h, i) => ({ ...h, label: `#${i + 1}` }))}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(5,150,105,0.12)" />
                    <XAxis dataKey="label" tick={{ fontSize: 11, className: 'fill-muted-foreground' }} />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 11, className: 'fill-muted-foreground' }} />
                    <Tooltip contentStyle={{ fontSize: 12, borderRadius: 10 }} />
                    <Line type="monotone" dataKey="financial" name="Financeiro" stroke="#059669" strokeWidth={2} dot={false} />
                    <Line type="monotone" dataKey="food" name="Alimentar" stroke="#84cc16" strokeWidth={2} dot={false} />
                    <Line type="monotone" dataKey="sustainability" name="Sustentabilidade" stroke="#10b981" strokeWidth={2} dot={false} />
                    <Line type="monotone" dataKey="resilience" name="Resiliência" stroke="#d97706" strokeWidth={2} dot={false} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <p className="text-muted-foreground text-sm">Sem snapshots no histórico — os snapshots são gravados em cada recalculação do ativo de dados.</p>
            )}
          </Card>
        </div>
    </div>
  )
}

// ========== Aba 2: Knowledge Graph ==========
const LAYER_ICONS: Record<string, LucideIcon> = {
  Home,
  Users,
  Apple,
  LayoutGrid,
  UtensilsCrossed,
  Wallet,
  Store,
  Tag,
}

function TopEdgeList({ title, icon: Icon, edges, unit }: { title: string; icon: LucideIcon; edges: GraphDTO['topConsumed']; unit?: string }) {
  if (edges.length === 0) return null
  const max = Math.max(...edges.map((e) => e.weight), 1)
  return (
    <Card className="p-4">
      <div className="mb-2 flex items-center gap-2">
        <Icon className="size-4 text-emerald-600" />
        <p className="font-medium text-sm">{title}</p>
      </div>
      <ul className="space-y-1.5">
        {edges.map((e, i) => (
          <li key={`${e.from}-${e.to}-${i}`} className="flex items-center gap-2 text-sm">
            <span className="min-w-0 flex-1 truncate">{e.to}</span>
            <div className="h-1.5 w-16 shrink-0 overflow-hidden rounded-full bg-muted sm:w-24">
              <div className="h-full rounded-full bg-emerald-500" style={{ width: `${(e.weight / max) * 100}%` }} />
            </div>
            <span className="w-14 shrink-0 text-right text-xs tabular-nums text-muted-foreground">
              {e.weight.toLocaleString('pt-PT', { maximumFractionDigits: 1 })}
              {unit ? ` ${unit}` : ''}
            </span>
          </li>
        ))}
      </ul>
    </Card>
  )
}

function GraphTab({ data, loading, onSync, syncing }: { data: GraphDTO | null; loading: boolean; onSync: () => void; syncing: boolean }) {
  if (loading || !data) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-28 rounded-xl" />
        <Skeleton className="h-44 rounded-xl" />
        <div className="grid gap-4 lg:grid-cols-2">
          <Skeleton className="h-48 rounded-xl" />
          <Skeleton className="h-48 rounded-xl" />
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* KPIs do grafo */}
      <Card className="grid gap-4 p-5 sm:grid-cols-3">
        <div className="flex items-center gap-3">
          <span className="flex size-10 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">
            <Network className="size-5" />
          </span>
          <div>
            <p className="font-bold text-xl tabular-nums">{data.totalNodes}</p>
            <p className="text-muted-foreground text-xs">Nós no grafo</p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <span className="flex size-10 items-center justify-center rounded-xl bg-lime-100 text-lime-700 dark:bg-lime-900/40 dark:text-lime-300">
            <GitBranch className="size-5" />
          </span>
          <div>
            <p className="font-bold text-xl tabular-nums">{data.totalEdges}</p>
            <p className="text-muted-foreground text-xs">Arestas materializadas</p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <span className="flex size-10 items-center justify-center rounded-xl bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300">
            <Zap className="size-5" />
          </span>
          <div>
            <p className="font-bold text-xl tabular-nums">{data.density.toLocaleString('pt-PT', { maximumFractionDigits: 2 })}</p>
            <p className="text-muted-foreground text-xs">Densidade do grafo</p>
          </div>
        </div>
      </Card>

      {/* Cadeia de valor: Família → Produto → Categoria → Receita → Despesa → Mercado → Promoção */}
      <Card className="p-5">
        <div className="mb-3 flex items-center justify-between gap-2">
          <div>
            <h3 className="font-semibold">Household Knowledge Graph</h3>
            <p className="text-muted-foreground text-xs">
              Cadeia de valor materializada — aumenta qualidade das recomendações, segmentação e valor Enterprise
            </p>
          </div>
          <Button variant="outline" size="sm" onClick={onSync} disabled={syncing} className="gap-1.5">
            <RefreshCw className={cn('size-3.5', syncing && 'animate-spin')} />
            Sincronizar
          </Button>
        </div>
        <div className="flex flex-wrap items-stretch gap-1.5">
          {data.layers.map((layer, i) => {
            const Icon = LAYER_ICONS[layer.icon] ?? LayoutGrid
            return (
              <div key={layer.type} className="flex items-center gap-1.5">
                <div className="min-w-[86px] rounded-xl border bg-muted/40 p-2.5 text-center">
                  <Icon className="mx-auto size-4 text-emerald-600 dark:text-emerald-400" />
                  <p className="mt-1 font-semibold text-sm tabular-nums">{layer.nodes}</p>
                  <p className="text-muted-foreground text-[10px] leading-tight">{layer.label}</p>
                </div>
                {i < data.layers.length - 1 && <span className="text-muted-foreground/60 text-xs">→</span>}
              </div>
            )
          })}
        </div>
        <div className="mt-4 flex flex-wrap gap-1.5">
          {data.edgeTypes.map((t) => (
            <Badge key={t.relation} variant="secondary" className="text-xs">
              {t.label} · {t.count}
            </Badge>
          ))}
        </div>
      </Card>

      {/* Top arestas */}
      <div className="grid gap-4 lg:grid-cols-2">
        <TopEdgeList title="Produtos mais consumidos (30 dias)" icon={Apple} edges={data.topConsumed} />
        <TopEdgeList title="Stock atual da despensa" icon={Home} edges={data.topStored} />
        <TopEdgeList title="Maiores desperdícios" icon={Leaf} edges={data.topWasted} />
        <TopEdgeList title="Mercados com mais ligações" icon={Store} edges={data.topMarkets} />
        <TopEdgeList title="Receitas mais planeadas" icon={UtensilsCrossed} edges={data.topRecipes} />
        {data.promotions.length > 0 && (
          <Card className="p-4">
            <div className="mb-2 flex items-center gap-2">
              <Tag className="size-4 text-amber-600" />
              <p className="font-medium text-sm">Promoções ativas ligadas no grafo</p>
            </div>
            <ul className="max-h-52 space-y-1.5 overflow-y-auto pr-1">
              {data.promotions.map((p, i) => (
                <li key={`${p.market}-${p.ingredient}-${i}`} className="flex items-center justify-between gap-2 text-sm">
                  <span className="min-w-0 flex-1 truncate">
                    <span className="font-medium">{p.ingredient}</span>
                    <span className="text-muted-foreground"> · {p.market}</span>
                  </span>
                  <span className="shrink-0 text-xs font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
                    {p.price.toLocaleString('pt-PT', { minimumFractionDigits: 2 })}€
                  </span>
                </li>
              ))}
            </ul>
          </Card>
        )}
      </div>
    </div>
  )
}

// ========== Aba 3: Event Sourcing ==========
function EventsTab({ data, loading }: { data: EventStreamDTO | null; loading: boolean }) {
  const chartData = useMemo(
    () => (data?.byType ?? []).map((t) => ({ name: t.label.split(' ')[0], count: t.count })),
    [data],
  )

  if (loading || !data) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-28 rounded-xl" />
        <Skeleton className="h-56 rounded-xl" />
        <Skeleton className="h-72 rounded-xl" />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Nota do sourcing */}
      <Card className="p-5">
        <div className="flex items-start gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">
            <Database className="size-5" />
          </span>
          <div>
            <p className="font-semibold">Event Sourcing parcial em produção</p>
            <p className="text-muted-foreground mt-1 text-sm leading-relaxed">{data.sourcing.note}</p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {data.sourcing.guarantees.map((g) => (
                <Badge key={g} variant="secondary" className="gap-1 text-xs">
                  <Check className="size-3 text-emerald-600" /> {g}
                </Badge>
              ))}
            </div>
          </div>
        </div>
      </Card>

      <div className="grid gap-4 lg:grid-cols-3">
        {/* Contagem por tipo */}
        <Card className="p-4 lg:col-span-1">
          <p className="mb-2 font-medium text-sm">Eventos por tipo</p>
          <div className="h-56">
            {chartData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} layout="vertical" margin={{ left: 8, right: 16 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(5,150,105,0.12)" horizontal={false} />
                  <XAxis type="number" tick={{ fontSize: 10, className: 'fill-muted-foreground' }} allowDecimals={false} />
                  <YAxis type="category" dataKey="name" width={92} tick={{ fontSize: 10, className: 'fill-muted-foreground' }} />
                  <Tooltip contentStyle={{ fontSize: 12, borderRadius: 10 }} cursor={{ fill: 'rgba(5,150,105,0.08)' }} />
                  <Bar dataKey="count" name="Eventos" fill="#059669" radius={[0, 4, 4, 0]} barSize={14} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <p className="text-muted-foreground text-sm">Ainda sem eventos — usa a app para gerar os primeiros.</p>
            )}
          </div>
          <Separator className="my-3" />
          <p className="text-muted-foreground text-xs">
            Total acumulado: <span className="font-semibold text-foreground">{data.total.toLocaleString('pt-PT')}</span> eventos imutáveis
          </p>
        </Card>

        {/* Stream */}
        <Card className="p-4 lg:col-span-2">
          <div className="mb-2 flex items-center justify-between">
            <p className="font-medium text-sm">Event stream (mais recentes)</p>
            <Badge variant="secondary" className="text-xs">append-only</Badge>
          </div>
          <ul className="max-h-96 space-y-2 overflow-y-auto pr-1">
            {data.events.map((e) => (
              <li key={e.id} className="rounded-lg border p-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-2">
                    <Badge className={cn('text-[10px]', eventTone(e.type))}>{e.label}</Badge>
                    <span className="text-muted-foreground text-xs">{formatDate(e.occurredAt)}</span>
                  </span>
                  <span className="text-muted-foreground text-[10px]">v{e.version}</span>
                </div>
                {Object.keys(e.payload).length > 0 && (
                  <p className="text-muted-foreground mt-1 truncate text-xs">
                    {Object.entries(e.payload)
                      .slice(0, 5)
                      .map(([k, v]) => `${k}: ${String(v)}`)
                      .join(' · ')}
                  </p>
                )}
              </li>
            ))}
            {data.events.length === 0 && (
              <li className="text-muted-foreground py-6 text-center text-sm">Sem eventos ainda.</li>
            )}
          </ul>
        </Card>
      </div>
    </div>
  )
}

// ========== Aba 4: Feature Store ==========
const FEATURE_LABELS: Record<string, string> = {
  monthly_spend: 'Gasto mensal',
  monthly_spend_per_resident: 'Gasto por residente',
  spend_volatility_cv: 'Volatilidade (CV)',
  waste_rate: 'Taxa de desperdício',
  nutrition_share: 'Peso nutricional saudável',
  processing_share: 'Peso processados',
  category_variety: 'Variedade de categorias',
  ingredient_variety: 'Variedade de produtos',
  avg_market_distance: 'Distância média ao mercado',
  promo_dependence: 'Dependência promocional',
  planning_rate: 'Taxa de planeamento',
  pantry_depth: 'Profundidade de stock',
  meals_completed_30d: 'Refeições concluídas (30d)',
  score_financial: 'Score Financeiro',
  score_food: 'Score Alimentar',
  score_sustainability: 'Score Sustentabilidade',
  score_resilience: 'Score Resiliência',
  score_band: 'Banda de scores',
  consumption_per_week: 'Consumo por semana',
  waste_ratio: 'Rácio de desperdício',
}

function featureValue(f: FeatureStoreDTO['features'][number]): string {
  if (f.text && f.value != null) return `${f.value.toLocaleString('pt-PT', { maximumFractionDigits: 2 })} ${f.text}`
  if (f.value != null) return f.value.toLocaleString('pt-PT', { maximumFractionDigits: 2 })
  return f.text ?? '—'
}

function FeaturesTab({
  data,
  loading,
  onRefresh,
  refreshing,
}: {
  data: FeatureStoreDTO | null
  loading: boolean
  onRefresh: () => void
  refreshing: boolean
}) {
  if (loading || !data) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-28 rounded-xl" />
        <Skeleton className="h-96 rounded-xl" />
      </div>
    )
  }

  const householdFeatures = data.features.filter((f) => f.entityType === 'household')
  const ingredientFeatures = data.features.filter((f) => f.entityType === 'ingredient')

  return (
    <div className="space-y-6">
      {/* KPIs */}
      <Card className="grid gap-4 p-5 sm:grid-cols-3">
        <div className="flex items-center gap-3">
          <span className="flex size-10 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">
            <Database className="size-5" />
          </span>
          <div>
            <p className="font-bold text-xl tabular-nums">{data.totalFeatures}</p>
            <p className="text-muted-foreground text-xs">Features materializadas</p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <span className="flex size-10 items-center justify-center rounded-xl bg-lime-100 text-lime-700 dark:bg-lime-900/40 dark:text-lime-300">
            <Zap className="size-5" />
          </span>
          <div>
            <p className="font-bold text-xl">{freshnessLabel(data.freshnessMinutes)}</p>
            <p className="text-muted-foreground text-xs">Última computação</p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <span className="flex size-10 items-center justify-center rounded-xl bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300">
            <RefreshCw className="size-5" />
          </span>
          <div className="flex-1">
            <p className="text-xs text-muted-foreground">
              casa: {data.byEntity.household} · produtos: {data.byEntity.ingredient} · mercados: {data.byEntity.market}
            </p>
            <Button variant="outline" size="sm" onClick={onRefresh} disabled={refreshing} className="mt-1 gap-1.5">
              <RefreshCw className={cn('size-3.5', refreshing && 'animate-spin')} />
              Recalcular features
            </Button>
          </div>
        </div>
      </Card>

      {/* ML readiness */}
      <Card className="p-5">
        <div className="flex items-start gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white">
            <BrainCircuit className="size-5" />
          </span>
          <div className="min-w-0">
            <p className="font-semibold">Pronta para ML e segmentação</p>
            <p className="text-muted-foreground mt-1 text-sm">{data.mlReadiness.note}</p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {data.mlReadiness.readyFor.map((r) => (
                <Badge key={r} variant="secondary" className="text-xs">
                  {r}
                </Badge>
              ))}
            </div>
          </div>
        </div>
      </Card>

      {/* Tabela de features */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="p-4">
          <p className="mb-2 font-medium text-sm">Features do agregado ({householdFeatures.length})</p>
          <ul className="max-h-96 space-y-1.5 overflow-y-auto pr-1">
            {householdFeatures.map((f) => (
              <li key={f.featureKey} className="flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-sm">
                <span className="min-w-0 flex-1 truncate">{FEATURE_LABELS[f.featureKey] ?? f.featureKey}</span>
                <span className="shrink-0 font-semibold tabular-nums">{featureValue(f)}</span>
              </li>
            ))}
            {householdFeatures.length === 0 && <li className="text-muted-foreground py-4 text-center text-sm">Sem features — recalcular.</li>}
          </ul>
        </Card>
        <Card className="p-4">
          <p className="mb-2 font-medium text-sm">Features por produto ({ingredientFeatures.length})</p>
          <ul className="max-h-96 space-y-1.5 overflow-y-auto pr-1">
            {ingredientFeatures.map((f) => (
              <li key={`${f.entityId}-${f.featureKey}`} className="flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-sm">
                <span className="min-w-0 flex-1 truncate">
                  {f.entityLabel}
                  <span className="text-muted-foreground"> · {FEATURE_LABELS[f.featureKey] ?? f.featureKey}</span>
                </span>
                <span className="shrink-0 font-semibold tabular-nums">{featureValue(f)}</span>
              </li>
            ))}
            {ingredientFeatures.length === 0 && <li className="text-muted-foreground py-4 text-center text-sm">Sem features de produto — recalcular.</li>}
          </ul>
        </Card>
      </div>
    </div>
  )
}

// ========== Vista principal ==========
export function IntelligenceView({ refreshKey }: { refreshKey: number }) {
  const { household } = useAppStore()
  const householdId = household?.id ?? null

  const [scores, setScores] = useState<ScoresResponse | null>(null)
  const [graph, setGraph] = useState<GraphDTO | null>(null)
  const [events, setEvents] = useState<EventStreamDTO | null>(null)
  const [features, setFeatures] = useState<FeatureStoreDTO | null>(null)
  const [loadingScores, setLoadingScores] = useState(true)
  const [loadingGraph, setLoadingGraph] = useState(true)
  const [loadingEvents, setLoadingEvents] = useState(true)
  const [loadingFeatures, setLoadingFeatures] = useState(true)
  const [syncingGraph, setSyncingGraph] = useState(false)
  const [refreshingFeatures, setRefreshingFeatures] = useState(false)

  useEffect(() => {
    if (!householdId) return
    let cancelled = false

    api
      .get<ScoresResponse>(`/api/intelligence/scores?householdId=${householdId}`)
      .then((res) => !cancelled && setScores(res))
      .catch(() => !cancelled && setScores(null))
      .finally(() => !cancelled && setLoadingScores(false))

    api
      .get<GraphDTO>(`/api/intelligence/graph?householdId=${householdId}`)
      .then((res) => !cancelled && setGraph(res))
      .catch(() => !cancelled && setGraph(null))
      .finally(() => !cancelled && setLoadingGraph(false))

    api
      .get<EventStreamDTO>(`/api/intelligence/events?householdId=${householdId}&limit=80`)
      .then((res) => !cancelled && setEvents(res))
      .catch(() => !cancelled && setEvents(null))
      .finally(() => !cancelled && setLoadingEvents(false))

    api
      .get<FeatureStoreDTO>(`/api/intelligence/features?householdId=${householdId}`)
      .then((res) => !cancelled && setFeatures(res))
      .catch(() => !cancelled && setFeatures(null))
      .finally(() => !cancelled && setLoadingFeatures(false))

    return () => {
      cancelled = true
    }
  }, [householdId, refreshKey])

  async function syncGraph() {
    if (!householdId) return
    setSyncingGraph(true)
    try {
      const res = await api.post<{ ok: boolean; graph: GraphDTO }>('/api/intelligence/graph', { householdId })
      setGraph(res.graph)
      toast({ title: 'Grafo sincronizado', description: `${res.graph.totalEdges} arestas materializadas a partir dos dados transacionais.` })
    } catch (err) {
      toast({ title: 'Erro', description: getErrorMessage(err), variant: 'destructive' })
    } finally {
      setSyncingGraph(false)
    }
  }

  async function recomputeFeatures() {
    if (!householdId) return
    setRefreshingFeatures(true)
    try {
      const res = await api.post<{ ok: boolean; store: FeatureStoreDTO }>('/api/intelligence/features', { householdId })
      setFeatures(res.store)
      toast({ title: 'Feature Store atualizada', description: `${res.store.totalFeatures} features materializadas e prontas para ML.` })
    } catch (err) {
      toast({ title: 'Erro', description: getErrorMessage(err), variant: 'destructive' })
    } finally {
      setRefreshingFeatures(false)
    }
  }

  if (!household) return null

  return (
    <div className="space-y-6">
      {/* Cabeçalho */}
      <div className="flex items-start gap-3">
        <div className="rounded-full bg-emerald-100 p-2.5 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">
          <BrainCircuit className="size-5" />
        </div>
        <div>
          <h2 className="text-2xl font-bold tracking-tight">Ativo de Dados Intelligence</h2>
          <p className="text-muted-foreground max-w-2xl">
            Consumer Intelligence + Food Intelligence + Retail Intelligence — os 4 pilares do ativo de
            dados único: scores, grafo de conhecimento, eventos e features prontas para Enterprise.
          </p>
        </div>
      </div>

      <Tabs defaultValue="scores">
        <TabsList className="w-full justify-start overflow-x-auto sm:w-auto">
          <TabsTrigger value="scores">4 Scores</TabsTrigger>
          <TabsTrigger value="grafo">Knowledge Graph</TabsTrigger>
          <TabsTrigger value="eventos">Eventos</TabsTrigger>
          <TabsTrigger value="features">Feature Store</TabsTrigger>
        </TabsList>

        <TabsContent value="scores" className="mt-4">
          <ScoresTab data={scores} loading={loadingScores} />
        </TabsContent>
        <TabsContent value="grafo" className="mt-4">
          <GraphTab data={graph} loading={loadingGraph} onSync={syncGraph} syncing={syncingGraph} />
        </TabsContent>
        <TabsContent value="eventos" className="mt-4">
          <EventsTab data={events} loading={loadingEvents} />
        </TabsContent>
        <TabsContent value="features" className="mt-4">
          <FeaturesTab data={features} loading={loadingFeatures} onRefresh={recomputeFeatures} refreshing={refreshingFeatures} />
        </TabsContent>
      </Tabs>
    </div>
  )
}

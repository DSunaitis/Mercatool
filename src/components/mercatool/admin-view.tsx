'use client'

// Vista "Painel Administrativo" (RBAC: apenas admins) com três submenus:
//  - Visão Geral: KPIs globais e IA Analytics
//  - Inteligência de Mercado: avaliação dos mercados mais listados, melhores
//    preços por mercado, índice de preços e produtos mais listados
//  - Analíticos: produtos por utilizador, distribuição de papéis (user/admin)
//    e Event Tracking (eventos de produto em tempo real)

import * as React from 'react'
import {
  Activity,
  BrainCircuit,
  ChefHat,
  Crown,
  Database,
  Gauge,
  Package,
  Settings,
  ShieldCheck,
  Sparkles,
  Store,
  Tags,
  TrendingUp,
  Users,
  type LucideIcon,
} from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'

import { api, formatEuro } from '@/lib/api'
import { toast } from '@/hooks/use-toast'
import type { AdminAnalyticsDTO, AdminStatsDTO, MarketIntelDTO } from '@/lib/types'
import { Badge } from '@/components/ui/badge'
import { Card } from '@/components/ui/card'
import { Separator } from '@/components/ui/separator'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { AdminSettingsTab } from '@/components/mercatool/admin-settings-tab'
import { AdminDataAssetTab } from '@/components/mercatool/admin-data-asset-tab'
import { AdminEanTab } from '@/components/mercatool/admin-ean-tab'
import { cn } from '@/lib/utils'

// Cores estratégicas (sem azul/indigo): emerald, amber, zinc, laranja, lima
const COLORS = ['#10b981', '#f59e0b', '#71717a', '#ea580c', '#84cc16', '#a855f7', '#e11d48', '#14b8a6', '#d946ef']
const ROLE_COLORS: Record<string, string> = { user: '#71717a', admin: '#10b981' }

interface KpiDef {
  label: string
  icon: LucideIcon
  value: (s: AdminStatsDTO) => number
  highlight?: boolean
  title?: string
}

const KPI_CARDS: KpiDef[] = [
  { label: 'Utilizadores', icon: Users, value: (s) => s.users, title: 'Contas registadas na plataforma' },
  { label: 'Utilizadores ativos', icon: Users, value: (s) => s.regular, title: 'Contas com papel de utilizador comum' },
  { label: 'Admins', icon: ShieldCheck, value: (s) => s.admins, title: 'Contas com acesso administrativo' },
  { label: 'Receitas', icon: ChefHat, value: (s) => s.recipes },
  { label: 'Receitas de Chefs', icon: ChefHat, value: (s) => s.creatorRecipes, highlight: true, title: 'Receitas da comunidade (Creator Economy)' },
  { label: 'Produtos', icon: Package, value: (s) => s.products },
  { label: 'Preços registados', icon: Tags, value: (s) => s.pricePoints },
  { label: 'Pedidos IA', icon: Sparkles, value: (s) => s.aiRequests },
]

function KpiCard({ kpi, stats }: { kpi: KpiDef; stats: AdminStatsDTO }) {
  const Icon = kpi.icon
  return (
    <Card
      className={cn(
        'gap-0 rounded-xl border bg-card p-4 md:p-5',
        kpi.highlight && 'border-emerald-200 bg-emerald-50'
      )}
      title={kpi.title}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
          {kpi.label}
        </span>
        <Icon
          className={cn('size-4 shrink-0', kpi.highlight ? 'text-emerald-600' : 'text-muted-foreground')}
        />
      </div>
      <p
        className={cn(
          'mt-2 text-2xl font-bold tabular-nums tracking-tight',
          kpi.highlight && 'text-emerald-700'
        )}
      >
        {kpi.value(stats).toLocaleString('pt-PT')}
      </p>
    </Card>
  )
}

function ChartCard({
  title,
  subtitle,
  icon: Icon,
  iconClass,
  children,
}: {
  title: string
  subtitle?: string
  icon: LucideIcon
  iconClass?: string
  children: React.ReactNode
}) {
  return (
    <Card className="gap-0 rounded-xl border bg-card p-4 md:p-6">
      <div className="flex items-center gap-2">
        <Icon className={cn('size-4', iconClass ?? 'text-emerald-600')} />
        <h3 className="font-semibold">{title}</h3>
      </div>
      {subtitle ? <p className="mt-0.5 text-sm text-muted-foreground">{subtitle}</p> : null}
      <div className="mt-4">{children}</div>
    </Card>
  )
}

function RankedList({
  title,
  emptyText,
  items,
}: {
  title: string
  emptyText: string
  items: { name: string; count: number }[]
}) {
  return (
    <div>
      <h3 className="text-sm font-semibold">{title}</h3>
      {items.length === 0 ? (
        <p className="mt-3 text-sm italic text-muted-foreground">{emptyText}</p>
      ) : (
        <ul className="mt-2">
          {items.map((item, i) => (
            <li key={`${item.name}-${i}`} className="flex items-center justify-between gap-3 py-1.5">
              <div className="flex min-w-0 items-center gap-2">
                <span className="w-5 shrink-0 text-sm font-semibold text-muted-foreground">
                  {i + 1}.
                </span>
                <span className="truncate text-sm">{item.name}</span>
              </div>
              <span className="shrink-0 text-sm font-semibold tabular-nums text-muted-foreground">
                {item.count.toLocaleString('pt-PT')}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function relativeTime(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime()
  const min = Math.floor(diff / 60000)
  if (min < 1) return 'agora'
  if (min < 60) return `há ${min} min`
  const h = Math.floor(min / 60)
  if (h < 24) return `há ${h}h`
  const d = Math.floor(h / 24)
  return `há ${d}d`
}

const EVENT_BADGE: Record<string, string> = {
  login: 'bg-emerald-100 text-emerald-800',
  plan_change: 'bg-amber-100 text-amber-800',
  compare: 'bg-orange-100 text-orange-800',
  optimal: 'bg-lime-100 text-lime-800',
  recipe_view: 'bg-emerald-50 text-emerald-700',
  chef_recipe_view: 'bg-amber-50 text-amber-700',
  list_generated: 'bg-emerald-100 text-emerald-800',
  meal_completed: 'bg-emerald-100 text-emerald-800',
  admin_access: 'bg-zinc-200 text-zinc-800',
  role_change: 'bg-zinc-100 text-zinc-800',
  settings_update: 'bg-orange-50 text-orange-700',
  market_update: 'bg-lime-50 text-lime-700',
}

// ===================== Aba: Inteligência de Mercado =====================
function MarketIntelligenceTab({ refreshKey }: { refreshKey: number }) {
  const [data, setData] = React.useState<MarketIntelDTO | null>(null)
  const [loading, setLoading] = React.useState(true)

  React.useEffect(() => {
    let active = true
    setLoading(true)
    api
      .get<MarketIntelDTO>('/api/admin/market-intelligence')
      .then((d) => active && setData(d))
      .catch((err: unknown) => {
        if (active)
          toast({
            title: 'Erro',
            description: (err as Error).message || 'Não foi possível carregar a inteligência de mercado.',
            variant: 'destructive',
          })
      })
      .finally(() => active && setLoading(false))
    return () => {
      active = false
    }
  }, [refreshKey])

  if (loading) {
    return (
      <div className="grid gap-4 lg:grid-cols-2">
        <Skeleton className="h-80 rounded-xl" />
        <Skeleton className="h-80 rounded-xl" />
      </div>
    )
  }
  if (!data) return <p className="text-sm text-muted-foreground">Sem dados disponíveis.</p>

  const listed = data.markets.filter((m) => m.listAppearances > 0)
  const chartData = (listed.length > 0 ? listed : data.markets.slice(0, 8)).map((m) => ({
    name: m.name,
    listas: m.listAppearances,
    color: m.color ?? '#10b981',
  }))
  const priceWinData = [...data.markets]
    .sort((a, b) => b.bestPriceWins - a.bestPriceWins)
    .slice(0, 8)
    .map((m) => ({ name: m.name, wins: m.bestPriceWins, color: m.color ?? '#10b981' }))

  return (
    <div className="flex flex-col gap-4 md:gap-6">
      {/* Insight estratégico */}
      <Card className="gap-0 rounded-xl border-emerald-200 bg-emerald-50 p-4 md:p-5">
        <div className="flex items-start gap-3">
          <Sparkles className="mt-0.5 size-5 shrink-0 text-emerald-600" />
          <div>
            <p className="font-semibold text-emerald-900">Avaliação dos mercados mais listados</p>
            <p className="mt-1 text-sm text-emerald-800/90">
              {data.insight} {data.totalLists > 0 ? `Total de ${data.totalLists} listas analisadas na plataforma.` : ''}
            </p>
          </div>
        </div>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <ChartCard
          title="Mercados mais listados"
          subtitle="N.º de listas de compras que apontam a cada mercado"
          icon={Store}
        >
          <ResponsiveContainer width="100%" height={Math.max(220, chartData.length * 44 + 40)}>
            <BarChart data={chartData} layout="vertical" margin={{ top: 4, right: 24, bottom: 0, left: 8 }}>
              <XAxis type="number" allowDecimals={false} tick={{ fontSize: 12 }} />
              <YAxis type="category" dataKey="name" width={110} tick={{ fontSize: 12 }} />
              <Tooltip cursor={{ fill: 'rgba(16,185,129,0.06)' }} formatter={(v) => [`${v} listas`, 'Aparições']} />
              <Bar dataKey="listas" radius={[0, 6, 6, 0]} barSize={22}>
                {chartData.map((d) => (
                  <Cell key={d.name} fill={d.color} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard
          title="Melhores preços por mercado"
          subtitle="Em quantos produtos cada mercado é o mais barato do catálogo"
          icon={TrendingUp}
          iconClass="text-amber-600"
        >
          <ResponsiveContainer width="100%" height={Math.max(220, priceWinData.length * 44 + 40)}>
            <BarChart data={priceWinData} layout="vertical" margin={{ top: 4, right: 24, bottom: 0, left: 8 }}>
              <XAxis type="number" allowDecimals={false} tick={{ fontSize: 12 }} />
              <YAxis type="category" dataKey="name" width={110} tick={{ fontSize: 12 }} />
              <Tooltip cursor={{ fill: 'rgba(245,158,11,0.06)' }} formatter={(v) => [`${v} produtos`, 'Melhor preço']} />
              <Bar dataKey="wins" fill="#f59e0b" radius={[0, 6, 6, 0]} barSize={22} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>

      {/* Tabela ranking completa */}
      <Card className="gap-0 rounded-xl border bg-card p-4 md:p-6">
        <div className="flex items-center gap-2">
          <Gauge className="size-4 text-emerald-600" />
          <h3 className="font-semibold">Ranking de mercados — avaliação completa</h3>
        </div>
        <p className="mt-0.5 text-sm text-muted-foreground">
          Índice de preço: 100 = média da plataforma (abaixo de 100 é mais barato). Cesto = soma do catálogo completo.
        </p>
        <div className="mt-3 overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-10">#</TableHead>
                <TableHead>Mercado</TableHead>
                <TableHead className="text-right">Aparições em listas</TableHead>
                <TableHead className="text-right">Utilizadores ligados</TableHead>
                <TableHead className="text-right">Melhores preços</TableHead>
                <TableHead className="text-right">Índice de preço</TableHead>
                <TableHead className="text-right">Cobertura</TableHead>
                <TableHead className="text-right">Cesto completo</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.markets.map((m, i) => (
                <TableRow key={m.marketId}>
                  <TableCell className="font-semibold text-muted-foreground">{i + 1}</TableCell>
                  <TableCell>
                    <span className="flex items-center gap-2">
                      <span className="size-2.5 rounded-full" style={{ backgroundColor: m.color ?? '#71717a' }} />
                      <span className="font-medium">{m.name}</span>
                      {i === 0 && m.listAppearances > 0 ? (
                        <Badge className="gap-1 bg-amber-400/90 text-amber-950">
                          <Crown className="size-3" /> Mais listado
                        </Badge>
                      ) : null}
                    </span>
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{m.listAppearances}</TableCell>
                  <TableCell className="text-right tabular-nums">{m.connectedUsers}</TableCell>
                  <TableCell className="text-right tabular-nums">{m.bestPriceWins}</TableCell>
                  <TableCell className="text-right tabular-nums">
                    <span className={cn(m.priceIndex < 100 ? 'font-semibold text-emerald-600' : 'text-muted-foreground')}>
                      {m.priceIndex.toFixed(1)}
                    </span>
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{m.coverage}%</TableCell>
                  <TableCell className="text-right tabular-nums">{formatEuro(m.avgBasket)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </Card>

      <ChartCard
        title="Produtos mais listados na plataforma"
        subtitle="Frequência dos ingredientes em todas as listas de compras dos utilizadores"
        icon={Package}
      >
        <div className="grid gap-x-8 gap-y-1 sm:grid-cols-2">
          {data.topListedProducts.map((p, i) => {
            const max = data.topListedProducts[0]?.count || 1
            return (
              <div key={p.name} className="py-1.5">
                <div className="flex items-center justify-between text-sm">
                  <span className="truncate">
                    <span className="mr-1.5 font-semibold text-muted-foreground">{i + 1}.</span>
                    {p.name}
                  </span>
                  <span className="shrink-0 tabular-nums text-muted-foreground">{p.count}</span>
                </div>
                <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full rounded-full bg-emerald-500"
                    style={{ width: `${Math.round((p.count / max) * 100)}%` }}
                  />
                </div>
              </div>
            )
          })}
        </div>
      </ChartCard>
    </div>
  )
}

// ===================== Aba: Analíticos =====================
function AnalyticsTab({ refreshKey }: { refreshKey: number }) {
  const [data, setData] = React.useState<AdminAnalyticsDTO | null>(null)
  const [loading, setLoading] = React.useState(true)

  React.useEffect(() => {
    let active = true
    setLoading(true)
    api
      .get<AdminAnalyticsDTO>('/api/admin/analytics')
      .then((d) => active && setData(d))
      .catch((err: unknown) => {
        if (active)
          toast({
            title: 'Erro',
            description: (err as Error).message || 'Não foi possível carregar os analíticos.',
            variant: 'destructive',
          })
      })
      .finally(() => active && setLoading(false))
    return () => {
      active = false
    }
  }, [refreshKey])

  if (loading) {
    return (
      <div className="grid gap-4 lg:grid-cols-2">
        <Skeleton className="h-80 rounded-xl" />
        <Skeleton className="h-80 rounded-xl" />
      </div>
    )
  }
  if (!data) return <p className="text-sm text-muted-foreground">Sem dados disponíveis.</p>

  const roleData = data.roleDistribution.filter((p) => p.count > 0)
  const usersChart = [...data.users]
    .sort((a, b) => b.pantryItems - a.pantryItems)
    .slice(0, 10)
    .map((u) => ({
      name: (u.name ?? u.email).split(' ')[0],
      stock: u.pantryItems,
      listas: u.listProducts,
    }))
  const eventChart = data.eventCounts.slice(0, 8).map((e) => ({ name: e.label, count: e.count }))

  return (
    <div className="flex flex-col gap-4 md:gap-6">
      <div className="grid gap-4 lg:grid-cols-2">
        <ChartCard
          title="Distribuição por papel"
          subtitle="Utilizadores registados · Administradores da plataforma"
          icon={Users}
        >
          <ResponsiveContainer width="100%" height={280}>
            <PieChart margin={{ top: 8, right: 16, bottom: 0, left: 16 }}>
              <Pie
                data={roleData}
                dataKey="count"
                nameKey="label"
                cx="50%"
                cy="50%"
                innerRadius={55}
                outerRadius={95}
                paddingAngle={3}
                label={(d: { label?: string; count?: number }) => `${d.label ?? ''}: ${d.count ?? 0}`}
                labelLine={false}
              >
                {roleData.map((p) => (
                  <Cell key={p.role} fill={ROLE_COLORS[p.role]} />
                ))}
              </Pie>
              <Tooltip />
            </PieChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard
          title="Produtos por utilizador"
          subtitle="N.º de produtos no stock por utilizador (top 10)"
          icon={Users}
        >
          <ResponsiveContainer width="100%" height={280}>
            <BarChart data={usersChart} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(0,0,0,0.08)" />
              <XAxis dataKey="name" tick={{ fontSize: 11 }} />
              <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
              <Tooltip cursor={{ fill: 'rgba(16,185,129,0.06)' }} />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Bar dataKey="stock" name="Produtos no stock" fill="#10b981" radius={[6, 6, 0, 0]} />
              <Bar dataKey="listas" name="Produtos em listas" fill="#f59e0b" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>

      {/* Tabela produtos por user */}
      <Card className="gap-0 rounded-xl border bg-card p-4 md:p-6">
        <div className="flex items-center gap-2">
          <Users className="size-4 text-emerald-600" />
          <h3 className="font-semibold">Produtos por utilizador do site</h3>
        </div>
        <p className="mt-0.5 text-sm text-muted-foreground">
          Engajamento por conta: stock gerido, produtos em listas de compras e registos de consumo.
        </p>
        <div className="mt-3 max-h-96 overflow-y-auto rounded-lg border">
          <Table>
            <TableHeader className="sticky top-0 bg-card">
              <TableRow>
                <TableHead>Utilizador</TableHead>
                <TableHead>Papel</TableHead>
                <TableHead>Casa</TableHead>
                <TableHead className="text-right">Componentes</TableHead>
                <TableHead className="text-right">Stock</TableHead>
                <TableHead className="text-right">Em listas</TableHead>
                <TableHead className="text-right">Consumo</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.users.map((u) => (
                <TableRow key={u.id}>
                  <TableCell>
                    <p className="font-medium">{u.name ?? u.email.split('@')[0]}</p>
                    <p className="text-xs text-muted-foreground">{u.email}</p>
                  </TableCell>
                  <TableCell>
                    {u.role === 'admin' ? (
                      <Badge className="gap-1 bg-foreground text-background">
                        <ShieldCheck className="size-3" /> Admin
                      </Badge>
                    ) : (
                      <span className="text-sm text-muted-foreground">Utilizador</span>
                    )}
                  </TableCell>
                  <TableCell className="text-sm">{u.householdName ?? '—'}</TableCell>
                  <TableCell className="text-right tabular-nums">{u.residents}</TableCell>
                  <TableCell className="text-right tabular-nums font-semibold">{u.pantryItems}</TableCell>
                  <TableCell className="text-right tabular-nums">{u.listProducts}</TableCell>
                  <TableCell className="text-right tabular-nums">{u.consumptionLogs}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </Card>

      {/* Event Tracking */}
      <div className="grid gap-4 lg:grid-cols-2">
        <ChartCard
          title="Event Tracking"
          subtitle={`${data.eventsTotal} eventos registados na plataforma`}
          icon={Activity}
        >
          <ResponsiveContainer width="100%" height={280}>
            <BarChart data={eventChart} margin={{ top: 8, right: 8, bottom: 4, left: 0 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(0,0,0,0.08)" />
              <XAxis dataKey="name" tick={{ fontSize: 10 }} interval={0} angle={-16} textAnchor="end" height={56} />
              <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
              <Tooltip cursor={{ fill: 'rgba(16,185,129,0.06)' }} />
              <Bar dataKey="count" name="Eventos" radius={[6, 6, 0, 0]}>
                {eventChart.map((_, i) => (
                  <Cell key={i} fill={COLORS[i % COLORS.length]} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <Card className="gap-0 rounded-xl border bg-card p-4 md:p-6">
          <div className="flex items-center gap-2">
            <Activity className="size-4 text-emerald-600" />
            <h3 className="font-semibold">Eventos recentes</h3>
          </div>
          <p className="mt-0.5 text-sm text-muted-foreground">Últimos eventos registados em tempo real.</p>
          {data.events.length === 0 ? (
            <p className="mt-4 text-sm italic text-muted-foreground">Ainda sem eventos registados.</p>
          ) : (
            <ul className="mt-3 max-h-96 space-y-2 overflow-y-auto pr-1">
              {data.events.map((e) => (
                <li key={e.id} className="flex items-start justify-between gap-3 rounded-lg border px-3 py-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge className={cn('rounded border-transparent text-xs', EVENT_BADGE[e.type] ?? 'bg-muted text-muted-foreground')}>
                        {e.type}
                      </Badge>
                      <span className="truncate text-sm font-medium">{e.userName ?? e.userEmail ?? 'Anónimo'}</span>
                    </div>
                    {e.detail ? <p className="mt-0.5 truncate text-xs text-muted-foreground">{e.detail}</p> : null}
                  </div>
                  <span className="shrink-0 text-xs text-muted-foreground">{relativeTime(e.createdAt)}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  )
}

// ===================== Vista principal =====================
export function AdminView({ refreshKey }: { refreshKey: number }) {
  const [stats, setStats] = React.useState<AdminStatsDTO | null>(null)
  const [loading, setLoading] = React.useState(true)

  // Carrega as estatísticas no mount e sempre que o refreshKey muda
  React.useEffect(() => {
    let active = true
    setLoading(true)
    api
      .get<AdminStatsDTO>('/api/admin/stats')
      .then((data) => {
        if (active) setStats(data)
      })
      .catch((err: unknown) => {
        const e = err as Error & { code?: string }
        if (active) {
          toast({
            title: 'Erro',
            description: e.message || 'Não foi possível carregar as estatísticas.',
            variant: 'destructive',
          })
        }
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [refreshKey])

  const accuracy = stats ? Math.min(100, Math.max(0, stats.accuracy)) : 0

  return (
    <div className="flex flex-col gap-4 md:gap-6">
      {/* Cabeçalho */}
      <div className="px-4 pt-6 md:px-6 md:pt-8">
        <div className="flex flex-wrap items-center gap-2.5">
          <ShieldCheck className="size-6 text-muted-foreground" />
          <h2 className="text-2xl font-bold tracking-tight">Painel Administrativo</h2>
          <Badge className="rounded bg-foreground px-2 py-0.5 text-xs font-bold text-background">
            ADMIN
          </Badge>
        </div>
        <p className="text-muted-foreground">
          Inteligência de mercado, analíticos, métricas globais e configuração do portal MercaTool AI.
        </p>
      </div>

      <div className="px-4 pb-8 md:px-6">
        <Tabs defaultValue="geral" className="space-y-4 md:space-y-6">
          <TabsList className="h-auto flex-wrap">
            <TabsTrigger value="geral" className="gap-1.5">
              <Gauge className="size-4" /> Visão Geral
            </TabsTrigger>
            <TabsTrigger value="mercado" className="gap-1.5">
              <Store className="size-4" /> Inteligência de Mercado
            </TabsTrigger>
            <TabsTrigger value="analiticos" className="gap-1.5">
              <Activity className="size-4" /> Analíticos
            </TabsTrigger>
            <TabsTrigger value="dados" className="gap-1.5">
              <BrainCircuit className="size-4" /> Ativo de Dados
            </TabsTrigger>
            <TabsTrigger value="ean" className="gap-1.5">
              <Database className="size-4" /> Base EAN
            </TabsTrigger>
            <TabsTrigger value="configuracoes" className="gap-1.5">
              <Settings className="size-4" /> Configurações
            </TabsTrigger>
          </TabsList>

          {/* ---- Visão Geral ---- */}
          <TabsContent value="geral" className="mt-0 space-y-4 md:space-y-6">
            {!stats ? (
              <>
                <div className="grid grid-cols-2 gap-3 md:gap-4 lg:grid-cols-5">
                  {KPI_CARDS.map((kpi) => (
                    <Skeleton key={kpi.label} className="h-[84px] rounded-xl" />
                  ))}
                </div>
                <div className="grid gap-4 lg:grid-cols-2">
                  <Skeleton className="h-72 rounded-xl" />
                  <Skeleton className="h-72 rounded-xl" />
                </div>
              </>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-3 md:gap-4 lg:grid-cols-5">
                  {KPI_CARDS.map((kpi) => (
                    <KpiCard key={kpi.label} kpi={kpi} stats={stats} />
                  ))}
                </div>

                <div className="grid gap-4 lg:grid-cols-2">
                  <Card className="gap-0 rounded-xl border bg-card p-4 md:p-6">
                    <div className="flex items-center gap-2">
                      <Sparkles className="size-4 text-emerald-600" />
                      <h3 className="font-semibold">IA Analytics</h3>
                    </div>
                    <p className="mt-0.5 text-sm text-muted-foreground">
                      Utilização das funcionalidades de inteligência artificial.
                    </p>

                    <div className="mt-4 grid gap-6 md:grid-cols-2">
                      <RankedList
                        title="Produtos Mais Consumidos"
                        emptyText="Ainda sem dados de consumo."
                        items={stats.topProducts}
                      />
                      <RankedList
                        title="Receitas IA Mais Geradas"
                        emptyText="Ainda sem receitas geradas por IA"
                        items={stats.topAiRecipes}
                      />
                    </div>

                    <Separator className="my-5" />

                    <div>
                      <div className="flex items-end justify-between gap-3">
                        <div>
                          <p className="text-sm font-medium">Precisão das Recomendações</p>
                          <p className="text-xs text-muted-foreground">
                            Qualidade média das sugestões geradas pela IA
                          </p>
                        </div>
                        <p className="text-3xl font-bold tracking-tight text-emerald-600 tabular-nums">
                          {stats.accuracy.toLocaleString('pt-PT', { maximumFractionDigits: 1 })}%
                        </p>
                      </div>
                      <div
                        className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-muted"
                        role="progressbar"
                        aria-valuenow={Math.round(stats.accuracy)}
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-label="Precisão das recomendações"
                      >
                        <div
                          className="h-full rounded-full bg-emerald-500 transition-all"
                          style={{ width: `${accuracy}%` }}
                        />
                      </div>
                    </div>
                  </Card>

                  <Card className="gap-0 rounded-xl border bg-card p-4 md:p-6">
                    <div className="flex items-center gap-2">
                      <TrendingUp className="size-4 text-amber-600" />
                      <h3 className="font-semibold">Produtos a Expirar (tendência)</h3>
                    </div>
                    <p className="mt-0.5 text-sm text-muted-foreground">
                      Produtos com maior risco de caducidade na plataforma.
                    </p>

                    {stats.expiringTrend.length === 0 ? (
                      <p className="mt-4 text-sm italic text-muted-foreground">
                        Sem dados de tendência no momento.
                      </p>
                    ) : (
                      <ul className="mt-3 divide-y">
                        {stats.expiringTrend.map((t, i) => (
                          <li key={`${t.name}-${i}`} className="flex items-center justify-between gap-3 py-2.5">
                            <div className="flex min-w-0 items-center gap-2">
                              <span className="size-1.5 shrink-0 rounded-full bg-amber-500" />
                              <span className="truncate text-sm">{t.name}</span>
                            </div>
                            <Badge className="shrink-0 border-transparent bg-amber-100 text-amber-800">
                              {t.count.toLocaleString('pt-PT')}
                            </Badge>
                          </li>
                        ))}
                      </ul>
                    )}
                  </Card>
                </div>
              </>
            )}
          </TabsContent>

          {/* ---- Inteligência de Mercado ---- */}
          <TabsContent value="mercado" className="mt-0">
            <MarketIntelligenceTab refreshKey={refreshKey} />
          </TabsContent>

          {/* ---- Analíticos ---- */}
          <TabsContent value="analiticos" className="mt-0">
            <AnalyticsTab refreshKey={refreshKey} />
          </TabsContent>

          {/* ---- Ativo de Dados (FASE 3.0) ---- */}
          <TabsContent value="dados" className="mt-0">
            <AdminDataAssetTab refreshKey={refreshKey} />
          </TabsContent>

          {/* ---- Base EAN Portugal ---- */}
          <TabsContent value="ean" className="mt-0">
            <AdminEanTab />
          </TabsContent>

          {/* ---- Configurações (Portal + Inteligência) ---- */}
          <TabsContent value="configuracoes" className="mt-0">
            <AdminSettingsTab refreshKey={refreshKey} />
          </TabsContent>
        </Tabs>
      </div>
    </div>
  )
}

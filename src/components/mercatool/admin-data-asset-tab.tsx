'use client'

// ============================================================================
// Tab "Ativo de Dados" do Painel Admin (FASE 3.0)
// Visão Enterprise/Observatório: os 4 pilares do ativo de dados agregados para
// toda a plataforma — event sourcing, knowledge graph, feature store e os 4
// scores + roadmap estratégico Consumer/Food/Retail Intelligence.
// ============================================================================

import * as React from 'react'
import {
  BrainCircuit,
  Database,
  GitBranch,
  Globe,
  LineChart as LineChartIcon,
  Network,
  TrendingUp,
  Zap,
} from 'lucide-react'
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'

import { api } from '@/lib/api'
import { toast } from '@/hooks/use-toast'
import { cn } from '@/lib/utils'
import type { DataAssetDTO } from '@/lib/types'
import { Badge } from '@/components/ui/badge'
import { Card } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'

const COLORS = ['#10b981', '#f59e0b', '#71717a', '#ea580c', '#84cc16', '#a855f7', '#e11d48', '#14b8a6', '#d946ef']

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

function statusBadge(status: DataAssetDTO['roadmap'][number]['status']) {
  switch (status) {
    case 'concluido':
      return <Badge className="bg-emerald-600 text-white">Concluído</Badge>
    case 'em_curso':
      return <Badge className="bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-200">Em curso</Badge>
    default:
      return <Badge variant="secondary">Planeado</Badge>
  }
}

function PillarKpi({
  icon: Icon,
  label,
  value,
  subtext,
  iconClass,
}: {
  icon: React.ComponentType<{ className?: string }>
  label: string
  value: string
  subtext: string
  iconClass: string
}) {
  return (
    <Card className="gap-0 rounded-xl border bg-card p-4 md:p-5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</span>
        <span className={cn('flex size-8 items-center justify-center rounded-lg', iconClass)}>
          <Icon className="size-4" />
        </span>
      </div>
      <p className="mt-2 text-2xl font-bold tabular-nums tracking-tight">{value}</p>
      <p className="text-muted-foreground mt-0.5 text-xs">{subtext}</p>
    </Card>
  )
}

export function AdminDataAssetTab({ refreshKey }: { refreshKey: number }) {
  const [data, setData] = React.useState<DataAssetDTO | null>(null)
  const [loading, setLoading] = React.useState(true)

  React.useEffect(() => {
    let active = true
    setLoading(true)
    api
      .get<DataAssetDTO>('/api/admin/data-asset')
      .then((res) => {
        if (active) setData(res)
      })
      .catch((err: unknown) => {
        if (active) {
          toast({
            title: 'Erro',
            description: err instanceof Error && err.message ? err.message : 'Não foi possível carregar o ativo de dados.',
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

  if (loading || !data) {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-[104px] rounded-xl" />
          ))}
        </div>
        <div className="grid gap-4 lg:grid-cols-2">
          <Skeleton className="h-64 rounded-xl" />
          <Skeleton className="h-64 rounded-xl" />
        </div>
        <Skeleton className="h-48 rounded-xl" />
      </div>
    )
  }

  const eventChart = data.domainEvents.byType.map((t) => ({ name: t.label, count: t.count }))
  const scoreChart = [
    { name: 'Financeiro', value: data.scores.avgFinancial },
    { name: 'Alimentar', value: data.scores.avgFood },
    { name: 'Sustentab.', value: data.scores.avgSustainability },
    { name: 'Resiliência', value: data.scores.avgResilience },
  ]

  return (
    <div className="space-y-4 md:space-y-6">
      {/* Posicionamento */}
      <Card className="p-4 md:p-5">
        <div className="flex items-start gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white">
            <BrainCircuit className="size-5" />
          </span>
          <div>
            <p className="font-semibold">Consumer Intelligence + Food Intelligence + Retail Intelligence</p>
            <p className="text-muted-foreground mt-1 text-sm leading-relaxed">
              Este painel mostra o ativo de dados único em produção — a fundação para SaaS Enterprise,
              Data Products, APIs, Observatório Nacional e benchmarking alimentar. Sem estes pilares, o
              Data Warehouse seria apenas mais um DW.
            </p>
          </div>
        </div>
      </Card>

      {/* KPIs dos 4 pilares */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <PillarKpi
          icon={Database}
          label="Event Sourcing"
          value={data.domainEvents.total.toLocaleString('pt-PT')}
          subtext={`${data.domainEvents.last7Days.toLocaleString('pt-PT')} nos últimos 7 dias`}
          iconClass="bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300"
        />
        <PillarKpi
          icon={Network}
          label="Knowledge Graph"
          value={data.knowledgeGraph.totalEdges.toLocaleString('pt-PT')}
          subtext={`${data.knowledgeGraph.avgEdgesPerHousehold} arestas por agregado (média)`}
          iconClass="bg-lime-100 text-lime-700 dark:bg-lime-900/40 dark:text-lime-300"
        />
        <PillarKpi
          icon={Zap}
          label="Feature Store"
          value={data.features.total.toLocaleString('pt-PT')}
          subtext={`${data.features.distinctKeys} chaves de features distintas`}
          iconClass="bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300"
        />
        <PillarKpi
          icon={TrendingUp}
          label="Score Snapshots"
          value={data.scores.snapshots.toLocaleString('pt-PT')}
          subtext={`${data.households} agregados monitorizados`}
          iconClass="bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-300"
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {/* Eventos por tipo */}
        <Card className="gap-0 rounded-xl border bg-card p-4 md:p-6">
          <div className="flex items-center gap-2">
            <Database className="size-4 text-emerald-600" />
            <h3 className="font-semibold">Eventos de domínio por tipo</h3>
          </div>
          <p className="mt-0.5 text-sm text-muted-foreground">
            Event sourcing parcial (append-only): fonte da verdade para forecasting, ML e observatório.
          </p>
          <div className="mt-4 h-64">
            <ResponsiveContainer width="100%" height="100%">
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
          </div>
        </Card>

        {/* Scores médios da plataforma */}
        <Card className="gap-0 rounded-xl border bg-card p-4 md:p-6">
          <div className="flex items-center gap-2">
            <LineChartIcon className="size-4 text-emerald-600" />
            <h3 className="font-semibold">4 Scores — média da plataforma</h3>
          </div>
          <p className="mt-0.5 text-sm text-muted-foreground">
            Médias por perspetiva e distribuição por banda — base da segmentação Enterprise.
          </p>
          <div className="mt-4 h-44">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={scoreChart} margin={{ top: 8, right: 8, bottom: 4, left: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(0,0,0,0.08)" />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
                <Tooltip cursor={{ fill: 'rgba(16,185,129,0.06)' }} />
                <Bar dataKey="value" name="Score médio" fill="#059669" radius={[6, 6, 0, 0]} barSize={36} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {data.scores.bandDistribution.map((b, i) => (
              <Badge key={b.band} variant="secondary" className="text-xs">
                {bandLabel(b.band)}: {b.count}
                <span style={{ color: COLORS[i % COLORS.length] }}>●</span>
              </Badge>
            ))}
          </div>
        </Card>
      </div>

      {/* Grafo por relação */}
      <Card className="gap-0 rounded-xl border bg-card p-4 md:p-6">
        <div className="flex items-center gap-2">
          <GitBranch className="size-4 text-emerald-600" />
          <h3 className="font-semibold">Household Knowledge Graph — arestas por relação</h3>
        </div>
        <p className="mt-0.5 text-sm text-muted-foreground">
          Família → Produto → Categoria → Receita → Despesa → Mercado → Promoção: a estrutura que aumenta
          a qualidade das recomendações, a segmentação e o valor Enterprise.
        </p>
        <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {data.knowledgeGraph.byRelation.map((r) => (
            <div key={r.relation} className="flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-sm">
              <span className="truncate">{r.label}</span>
              <span className="font-semibold tabular-nums">{r.count.toLocaleString('pt-PT')}</span>
            </div>
          ))}
        </div>
      </Card>

      {/* Roadmap estratégico */}
      <Card className="gap-0 rounded-xl border bg-card p-4 md:p-6">
        <div className="flex items-center gap-2">
          <Globe className="size-4 text-emerald-600" />
          <h3 className="font-semibold">Roadmap do posicionamento Intelligence</h3>
        </div>
        <p className="mt-0.5 text-sm text-muted-foreground">
          Evolução do ativo atual para Data Products, APIs, Observatório Nacional e SaaS Enterprise.
        </p>
        <ol className="mt-4 space-y-3">
          {data.roadmap.map((phase) => (
            <li key={phase.phase} className="flex items-start gap-3 rounded-lg border p-3">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-emerald-600 font-bold text-xs text-white">
                {phase.phase}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-medium text-sm">{phase.title}</p>
                  {statusBadge(phase.status)}
                </div>
                <p className="text-muted-foreground mt-1 text-xs leading-relaxed">{phase.description}</p>
              </div>
            </li>
          ))}
        </ol>
      </Card>
    </div>
  )
}

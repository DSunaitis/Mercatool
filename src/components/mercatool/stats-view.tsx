'use client'

// Inteligência de Consumo — observatório estratégico do consumo alimentar (FASE 2.5)
// Gráficos: tendência de gasto/poupança, distribuição por categoria, índice de eficiência
// de mercado, elasticidade de preços, ciclo semanal e perfil alimentar + motor de insights.
// Mantém o bloco "Previsão de Consumo" aberto a todos os utilizadores registados.
import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Brain,
  CalendarClock,
  Check,
  Gauge,
  History,
  Landmark,
  Lightbulb,
  LineChart as LineChartIcon,
  PieChart as PieChartIcon,
  PiggyBank,
  Radar as RadarIcon,
  Sparkles,
  Store,
  Trash2,
  TrendingUp,
  Wallet,
  type LucideIcon,
} from 'lucide-react'
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  Legend,
  Pie,
  PieChart,
  PolarAngleAxis,
  PolarGrid,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'

import { api, formatEuro, formatDate, formatQty } from '@/lib/api'
import { useAppStore } from '@/lib/store'
import { toast } from '@/hooks/use-toast'
import { cn } from '@/lib/utils'
import type {
  IntelligenceDTO,
  InsightType,
  PredictionsDTO,
  StrategicInsightDTO,
  HomeIntelligenceDTO,
} from '@/lib/types'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'
import { Separator } from '@/components/ui/separator'
import { Skeleton } from '@/components/ui/skeleton'

// ---------- Paleta (sem azul/indigo: emerald, amber, lime e neutros) ----------
const EMERALD = '#059669'
const AMBER = '#d97706'
const PIE_COLORS = ['#059669', '#d97706', '#84cc16', '#f59e0b', '#10b981', '#a16207', '#6b7280']
const BAR_CURSOR = { fill: 'rgba(5,150,105,0.08)' }
const LINE_CURSOR = { stroke: 'rgba(5,150,105,0.35)' }
const AXIS_TICK = { fontSize: 11, className: 'fill-muted-foreground' }

const CHART_EMPTY_NOTE =
  'Ainda sem dados suficientes neste eixo — continua a registar consumos e sincronizar preços.'

// ---------- Helpers ----------
function getErrorMessage(err: unknown): string {
  if (err instanceof Error && err.message) return err.message
  return 'Não foi possível comunicar com o servidor.'
}

function formatDecimal(v: number): string {
  return v.toLocaleString('pt-PT', { maximumFractionDigits: 1 })
}

function tickEuro(v: number): string {
  return `${v.toLocaleString('pt-PT', { maximumFractionDigits: 0 })}€`
}

function truncateLabel(v: string, max: number): string {
  return v.length > max ? `${v.slice(0, max - 1).trimEnd()}…` : v
}

// ---------- Sub-componentes de UI ----------
type Tone = 'emerald' | 'amber' | 'red' | 'neutral'

const TONE_ICON_CLASSES: Record<Tone, string> = {
  emerald: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300',
  amber: 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300',
  red: 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300',
  neutral: 'bg-muted text-muted-foreground',
}

function KpiCard({
  icon: Icon,
  label,
  value,
  subtext,
  tone,
  valueClassName,
}: {
  icon: LucideIcon
  label: string
  value: string
  subtext?: string
  tone: Tone
  valueClassName?: string
}) {
  return (
    <Card className="rounded-xl border bg-card p-4 md:p-6">
      <div className="flex items-center gap-3 md:gap-4">
        <div
          className={cn(
            'flex size-10 shrink-0 items-center justify-center rounded-full md:size-11',
            TONE_ICON_CLASSES[tone],
          )}
        >
          <Icon className="size-5" />
        </div>
        <div className="min-w-0">
          <p className="text-muted-foreground truncate text-xs md:text-sm">{label}</p>
          <p
            className={cn('text-xl font-bold tracking-tight md:text-2xl', valueClassName)}
          >
            {value}
          </p>
          {subtext && <p className="text-muted-foreground text-xs">{subtext}</p>}
        </div>
      </div>
    </Card>
  )
}

function ChartCard({
  icon: Icon,
  title,
  subtitle,
  extra,
  children,
}: {
  icon: LucideIcon
  title: string
  subtitle: string
  extra?: ReactNode
  children: ReactNode
}) {
  return (
    <Card className="rounded-xl border bg-card p-4 md:p-6">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
        <div className="flex items-start gap-3">
          <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">
            <Icon className="size-4" />
          </div>
          <div>
            <p className="font-semibold">{title}</p>
            <p className="text-muted-foreground text-sm">{subtitle}</p>
          </div>
        </div>
        {extra}
      </div>
      {children}
    </Card>
  )
}

function ChartEmptyNote({ text = CHART_EMPTY_NOTE }: { text?: string }) {
  return (
    <div className="flex h-56 items-center justify-center rounded-lg border border-dashed px-6 text-center">
      <p className="text-muted-foreground text-sm">{text}</p>
    </div>
  )
}

const INSIGHT_STYLES: Record<
  InsightType,
  { icon: LucideIcon; label: string; iconClass: string; badgeClass: string }
> = {
  poupanca: {
    icon: PiggyBank,
    label: 'Poupança',
    iconClass: TONE_ICON_CLASSES.emerald,
    badgeClass: 'border-transparent bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300',
  },
  oportunidade: {
    icon: Lightbulb,
    label: 'Oportunidade',
    iconClass: TONE_ICON_CLASSES.amber,
    badgeClass: 'border-transparent bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300',
  },
  alerta: {
    icon: AlertTriangle,
    label: 'Alerta',
    iconClass: TONE_ICON_CLASSES.red,
    badgeClass: 'border-transparent bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300',
  },
  tendencia: {
    icon: TrendingUp,
    label: 'Tendência',
    iconClass: TONE_ICON_CLASSES.emerald,
    badgeClass: 'border-transparent bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300',
  },
}

function InsightCard({ insight }: { insight: StrategicInsightDTO }) {
  const style = INSIGHT_STYLES[insight.type]
  const Icon = style.icon
  return (
    <Card className="rounded-xl border bg-card p-4 md:p-6">
      <div className="flex items-start gap-3">
        <div
          className={cn('flex size-9 shrink-0 items-center justify-center rounded-full', style.iconClass)}
        >
          <Icon className="size-4" />
        </div>
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="font-semibold">{insight.title}</p>
            <Badge variant="outline" className={style.badgeClass}>
              {style.label}
            </Badge>
          </div>
          <p className="text-muted-foreground text-sm">{insight.text}</p>
        </div>
      </div>
    </Card>
  )
}

// ---------- Dashboard "Inteligência de Consumo" ----------
function IntelligenceDashboard({ data }: { data: IntelligenceDTO }) {
  const kpis = data.kpis
  const wasteIsHigh = kpis.wastePercent > 8
  const hasForecast = data.spendTrend.some((p) => p.forecast)
  const bestMarket = data.marketIndex.find((m) => m.isBest) ?? null
  const maxIndex = data.marketIndex.reduce((max, m) => Math.max(max, m.index), 100)
  const elasticityMax = data.elasticity.reduce((max, e) => Math.max(max, e.monthlyPotential), 0)
  const hasWeekly = data.weeklyCycle.some((d) => d.spend > 0)
  const peakIdx =
    data.weeklyCycle.length > 0
      ? data.weeklyCycle.reduce((best, d, i) => (d.spend > data.weeklyCycle[best].spend ? i : best), 0)
      : 0

  return (
    <>
      {/* Secção A — KPIs */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <KpiCard
          icon={Wallet}
          label="Gasto mensal estimado"
          value={formatEuro(kpis.monthlySpend)}
          tone="emerald"
        />
        <KpiCard
          icon={PiggyBank}
          label="Poupança potencial/mês"
          value={formatEuro(kpis.monthlySavings)}
          subtext={`${formatDecimal(kpis.savingsPct)}% do gasto`}
          tone="amber"
        />
        <KpiCard
          icon={Trash2}
          label="Desperdício"
          value={`${formatDecimal(kpis.wastePercent)}%`}
          tone={wasteIsHigh ? 'red' : 'emerald'}
          valueClassName={
            wasteIsHigh
              ? 'text-red-700 dark:text-red-300'
              : 'text-emerald-700 dark:text-emerald-300'
          }
        />
        <KpiCard
          icon={Activity}
          label="Produtos monitorizados"
          value={String(kpis.trackedProducts)}
          tone="neutral"
        />
      </div>

      {/* Secção B — Gráficos estratégicos */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        {/* 1. Tendência de gasto vs poupança */}
        <ChartCard
          icon={LineChartIcon}
          title="Gasto vs Poupança — Tendência"
          subtitle="Evolução dos últimos 6 meses e projeção do mês seguinte"
          extra={
            hasForecast ? (
              <Badge
                variant="outline"
                className="border-amber-200 text-amber-700 dark:border-amber-900/50 dark:text-amber-300"
              >
                <Sparkles className="size-3" /> Inclui previsão IA
              </Badge>
            ) : undefined
          }
        >
          {data.spendTrend.length === 0 ? (
            <ChartEmptyNote />
          ) : (
            <>
              <ResponsiveContainer width="100%" height={280}>
                <AreaChart data={data.spendTrend} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke="currentColor"
                    strokeOpacity={0.15}
                    vertical={false}
                  />
                  <XAxis dataKey="label" tick={AXIS_TICK} axisLine={false} tickLine={false} />
                  <YAxis
                    tick={AXIS_TICK}
                    tickFormatter={tickEuro}
                    axisLine={false}
                    tickLine={false}
                    width={52}
                  />
                  <Tooltip formatter={(value: number) => formatEuro(value)} cursor={LINE_CURSOR} />
                  <Legend iconType="circle" wrapperStyle={{ fontSize: 12, paddingTop: 6 }} />
                  <Area
                    type="monotone"
                    dataKey="spent"
                    name="Gasto"
                    stroke={EMERALD}
                    fill={EMERALD}
                    fillOpacity={0.18}
                    strokeWidth={2}
                  />
                  <Area
                    type="monotone"
                    dataKey="saved"
                    name="Poupança"
                    stroke={AMBER}
                    fill={AMBER}
                    fillOpacity={0.18}
                    strokeWidth={2}
                  />
                </AreaChart>
              </ResponsiveContainer>
              {hasForecast && (
                <p className="text-muted-foreground mt-2 flex items-center gap-1.5 text-xs">
                  <Sparkles className="size-3 text-amber-600" />
                  Última coluna = previsão IA para o próximo mês
                </p>
              )}
            </>
          )}
        </ChartCard>

        {/* 2. Distribuição do gasto por categoria */}
        <ChartCard
          icon={PieChartIcon}
          title="Distribuição do gasto por categoria"
          subtitle="Onde o teu dinheiro alimentar foi no último mês"
        >
          {data.categoryShare.length === 0 ? (
            <ChartEmptyNote />
          ) : (
            <>
              <ResponsiveContainer width="100%" height={280}>
                <PieChart margin={{ top: 8, right: 16, bottom: 0, left: 16 }}>
                  <Pie
                    data={data.categoryShare}
                    dataKey="value"
                    nameKey="category"
                    innerRadius="55%"
                    outerRadius="82%"
                    paddingAngle={3}
                    stroke="var(--card)"
                    strokeWidth={2}
                  >
                    {data.categoryShare.map((entry, i) => (
                      <Cell key={entry.category} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(value: number) => formatEuro(value)} cursor={false} />
                </PieChart>
              </ResponsiveContainer>
              <div className="mt-3 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                {data.categoryShare.map((c, i) => (
                  <div key={c.category} className="flex items-center gap-2 text-sm">
                    <span
                      className="size-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: PIE_COLORS[i % PIE_COLORS.length] }}
                    />
                    <span className="truncate">{c.category}</span>
                    <span className="text-muted-foreground ml-auto shrink-0">
                      {Math.round(c.pct)}% · {formatEuro(c.value)}
                    </span>
                  </div>
                ))}
              </div>
            </>
          )}
        </ChartCard>

        {/* 3. Índice de eficiência por mercado */}
        <ChartCard
          icon={Store}
          title="Índice de eficiência por mercado"
          subtitle={
            bestMarket
              ? `100 = mercado mais barato para a tua cesta típica · Cesta média: ${formatEuro(bestMarket.basketTotal)}`
              : '100 = mercado mais barato para a tua cesta típica'
          }
          extra={
            bestMarket ? (
              <Badge className="border-transparent bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">
                <Check className="size-3" /> Melhor: {bestMarket.market}
              </Badge>
            ) : undefined
          }
        >
          {data.marketIndex.length < 2 ? (
            <ChartEmptyNote />
          ) : (
            <ResponsiveContainer width="100%" height={280}>
              <BarChart
                data={data.marketIndex}
                layout="vertical"
                margin={{ top: 4, right: 36, bottom: 0, left: 0 }}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke="currentColor"
                  strokeOpacity={0.15}
                  horizontal={false}
                />
                <XAxis
                  type="number"
                  domain={[85, Math.ceil(maxIndex + 5)]}
                  tick={AXIS_TICK}
                  tickLine={false}
                  axisLine={false}
                  allowDecimals={false}
                />
                <YAxis
                  type="category"
                  dataKey="market"
                  width={90}
                  tick={AXIS_TICK}
                  tickFormatter={(v: string) => truncateLabel(v, 12)}
                  tickLine={false}
                  axisLine={false}
                />
                <Tooltip formatter={(value: number) => `Índice ${value}`} cursor={BAR_CURSOR} />
                <Bar dataKey="index" name="Índice" radius={[0, 4, 4, 0]} barSize={18}>
                  {data.marketIndex.map((m) => (
                    <Cell key={m.market} fill={m.color ?? EMERALD} fillOpacity={m.isBest ? 1 : 0.45} />
                  ))}
                </Bar>
                <LabelList
                  dataKey="index"
                  position="right"
                  fontSize={11}
                  className="fill-muted-foreground"
                  formatter={(value: number) => String(Math.round(value))}
                />
              </BarChart>
            </ResponsiveContainer>
          )}
        </ChartCard>

        {/* 4. Elasticidade de preço */}
        <ChartCard
          icon={Gauge}
          title="Elasticidade de preço — maiores oportunidades"
          subtitle="Diferença de preço entre mercados × quantidade que consomes por mês"
        >
          {data.elasticity.length === 0 ? (
            <ChartEmptyNote />
          ) : (
            <ResponsiveContainer width="100%" height={280}>
              <BarChart
                data={data.elasticity}
                layout="vertical"
                margin={{ top: 4, right: 36, bottom: 0, left: 0 }}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke="currentColor"
                  strokeOpacity={0.15}
                  horizontal={false}
                />
                <XAxis
                  type="number"
                  domain={[0, Math.max(1, Math.ceil(elasticityMax * 1.2))]}
                  tick={AXIS_TICK}
                  tickFormatter={tickEuro}
                  tickLine={false}
                  axisLine={false}
                />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={110}
                  tick={AXIS_TICK}
                  tickFormatter={(v: string) => truncateLabel(v, 14)}
                  tickLine={false}
                  axisLine={false}
                />
                <Tooltip formatter={(value: number) => formatEuro(value)} cursor={BAR_CURSOR} />
                <Bar dataKey="monthlyPotential" name="Potencial de poupança" fill={EMERALD} radius={[0, 4, 4, 0]} barSize={16}>
                  <LabelList
                    dataKey="monthlyPotential"
                    position="right"
                    fontSize={11}
                    className="fill-muted-foreground"
                    formatter={(value: number) => formatEuro(value)}
                  />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          )}
        </ChartCard>

        {/* 5. Ciclo de compra semanal */}
        <ChartCard
          icon={CalendarClock}
          title="Ciclo de compra semanal"
          subtitle="Valor consumido por dia da semana (últimos 30 dias)"
          extra={
            hasWeekly ? (
              <Badge
                variant="outline"
                className="border-amber-200 text-amber-700 dark:border-amber-900/50 dark:text-amber-300"
              >
                Pico: {data.weeklyCycle[peakIdx].day}
              </Badge>
            ) : undefined
          }
        >
          {!hasWeekly ? (
            <ChartEmptyNote />
          ) : (
            <ResponsiveContainer width="100%" height={280}>
              <BarChart data={data.weeklyCycle} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke="currentColor"
                  strokeOpacity={0.15}
                  vertical={false}
                />
                <XAxis dataKey="day" tick={AXIS_TICK} axisLine={false} tickLine={false} />
                <YAxis
                  tick={AXIS_TICK}
                  tickFormatter={tickEuro}
                  axisLine={false}
                  tickLine={false}
                  width={52}
                />
                <Tooltip formatter={(value: number) => formatEuro(value)} cursor={BAR_CURSOR} />
                <Bar dataKey="spend" name="Gasto" radius={[6, 6, 0, 0]}>
                  {data.weeklyCycle.map((d, i) => (
                    <Cell key={d.day} fill={i === peakIdx ? AMBER : EMERALD} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          )}
        </ChartCard>

        {/* 6. Perfil alimentar da casa */}
        <ChartCard
          icon={RadarIcon}
          title="Perfil alimentar da casa"
          subtitle="Peso de cada categoria no teu consumo (top 6)"
        >
          {data.radar.length === 0 ? (
            <ChartEmptyNote />
          ) : (
            <ResponsiveContainer width="100%" height={280}>
              <RadarChart
                data={data.radar}
                outerRadius="65%"
                margin={{ top: 12, right: 24, bottom: 12, left: 24 }}
              >
                <PolarGrid stroke="currentColor" strokeOpacity={0.15} />
                <PolarAngleAxis dataKey="category" tick={AXIS_TICK} />
                <Tooltip formatter={(value: number) => `${value}%`} />
                <Radar dataKey="share" name="Peso" stroke={EMERALD} fill={EMERALD} fillOpacity={0.3} />
              </RadarChart>
            </ResponsiveContainer>
          )}
        </ChartCard>
      </div>

      {/* Secção C — Insights estratégicos */}
      <div>
        <div className="mb-3 flex items-center gap-2">
          <Lightbulb className="size-4 text-amber-600" />
          <h3 className="font-semibold tracking-tight">Insights estratégicos</h3>
        </div>
        {data.insights.length === 0 ? (
          <Card className="rounded-xl border bg-card p-4 md:p-6">
            <ChartEmptyNote text="Ainda não há insights gerados — continua a registar consumos para desbloquear recomendações estratégicas." />
          </Card>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {data.insights.map((insight) => (
              <InsightCard key={insight.id} insight={insight} />
            ))}
          </div>
        )}
      </div>
    </>
  )
}

// ---------- Previsão de Consumo (IA, aberta a todos) ----------
function PredictionsSection({
  predictions,
  predLoading,
}: {
  predictions: PredictionsDTO | null
  predLoading: boolean
}) {
  return (
    <Card className="rounded-xl border bg-card p-4 md:p-6">
      <div className="mb-4 flex items-center gap-3">
        <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">
          <CalendarClock className="size-4" />
        </div>
        <div>
          <p className="flex items-center gap-2 font-semibold">Previsão de Consumo</p>
          <p className="text-muted-foreground text-sm">
            Data de reposição estimada pela IA a partir do teu histórico.
          </p>
        </div>
      </div>

      {predLoading ? (
        <div className="space-y-2">
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-12 w-full" />
          ))}
        </div>
      ) : predictions?.status === 'insuficiente' ? (
        <div className="flex items-start gap-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-3 dark:border-amber-900/50 dark:bg-amber-950/30">
          <History className="mt-0.5 size-5 shrink-0 text-amber-600" />
          <div>
            <p className="text-sm font-medium text-amber-800 dark:text-amber-300">Histórico insuficiente</p>
            <p className="text-sm text-amber-700/90 dark:text-amber-300/80">
              A IA precisa de pelo menos {predictions.requiredDays} dias de consumos registados. Já tens{' '}
              {predictions.daysOfHistory} dias — continua a usar o MercaTool e as previsões ficarão disponíveis
              automaticamente.
            </p>
          </div>
        </div>
      ) : predictions?.status === 'ok' && predictions.predictions && predictions.predictions.length > 0 ? (
        <div className="space-y-4">
          {predictions.insight && (
            <p className="flex items-start gap-2 rounded-lg bg-muted/60 px-3 py-2.5 text-sm text-muted-foreground">
              <Sparkles className="mt-0.5 size-4 shrink-0 text-emerald-600" />
              {predictions.insight}
            </p>
          )}
          <div className="divide-y">
            {predictions.predictions.map((p) => (
              <div key={p.ingredientName} className="flex flex-wrap items-center justify-between gap-2 py-3 first:pt-0">
                <div>
                  <p className="text-sm font-medium">{p.ingredientName}</p>
                  <p className="text-muted-foreground text-sm">
                    {formatQty(p.currentStock)} {p.unit} em stock · ≈ {formatQty(p.perWeek)} {p.unit}/semana
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge
                    variant="outline"
                    className={cn(
                      p.level === 'urgente' && 'border-transparent bg-red-100 text-red-700 dark:bg-red-950/50 dark:text-red-300',
                      p.level === 'atencao' && 'border-transparent bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300',
                      p.level === 'ok' && 'border-transparent bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300',
                    )}
                  >
                    Repor {p.daysLeft <= 0 ? 'hoje' : `em ${p.daysLeft} dias`}
                  </Badge>
                  <span className="hidden text-xs text-muted-foreground sm:inline">
                    {formatDate(p.restockDate)}
                  </span>
                </div>
              </div>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">
            Sugestão de compra:{' '}
            {predictions.predictions
              .filter((p) => p.level !== 'ok')
              .slice(0, 4)
              .map((p) => `${p.ingredientName} ${formatQty(p.suggestedQuantity)} ${p.unit}`)
              .join(' · ') || 'nada crítico esta semana'}
          </p>
        </div>
      ) : (
        <p className="py-4 text-center text-sm text-muted-foreground">Sem consumos suficientes para prever.</p>
      )}
    </Card>
  )
}

// ---------- Motor Financeiro Doméstico (Home Intelligence Platform) ----------
// Previsões 7/30/90/365, inflação alimentar, poupança acumulada e impacto do desperdício
function FinanceEngineSection({ refreshKey }: { refreshKey: number }) {
  const { household } = useAppStore()
  const [hi, setHi] = useState<HomeIntelligenceDTO | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!household?.id) return
    let cancelled = false
    api
      .get<HomeIntelligenceDTO>(`/api/home-intelligence?householdId=${household.id}`)
      .then((res) => {
        if (!cancelled) setHi(res)
      })
      .catch(() => {
        if (!cancelled) setHi(null)
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [household?.id, refreshKey])

  if (!household) return null

  const f = hi?.finance
  const horizons = [
    { label: '7 dias', days: 7 },
    { label: '30 dias', days: 30 },
    { label: '90 dias', days: 90 },
    { label: '12 meses', days: 365 },
  ]

  return (
    <Card className="rounded-xl">
      <div className="flex items-start gap-3 p-4 md:p-6">
        <div className="rounded-full bg-emerald-100 p-2.5 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">
          <Wallet className="size-5" />
        </div>
        <div>
          <h3 className="font-bold leading-tight">Motor Financeiro Doméstico</h3>
          <p className="text-sm text-muted-foreground">Modelos preditivos da despesa alimentar da tua casa</p>
        </div>
      </div>
      <div className="space-y-4 px-4 pb-4 md:px-6 md:pb-6">
        {loading || !f ? (
          <Skeleton className="h-40 w-full" />
        ) : (
          <>
            {/* Modelos preditivos — horizontes */}
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              {horizons.map((h) => {
                const amount = f.forecasts.find((x) => x.days === h.days)?.amount ?? 0
                return (
                  <div key={h.days} className="rounded-xl border p-3">
                    <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                      <CalendarClock className="size-3.5 text-emerald-600 dark:text-emerald-400" /> Gasto previsto {h.label}
                    </p>
                    <p className="mt-1 text-xl font-bold">{formatEuro(amount)}</p>
                  </div>
                )
              })}
            </div>

            <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
              {/* Evolução de preços + poupança */}
              <div className="rounded-xl border bg-muted/40 p-4">
                <p className="text-sm font-semibold">Evolução e poupança</p>
                <ul className="mt-2 space-y-2 text-sm">
                  <li className="flex items-center justify-between">
                    <span className="flex items-center gap-1.5 text-muted-foreground"><TrendingUp className="size-4" /> Inflação da despesa alimentar</span>
                    <span className={cn('font-bold', f.inflationPct > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400')}>
                      {f.inflationPct > 0 ? '+' : ''}{f.inflationPct}%
                    </span>
                  </li>
                  <li className="flex items-center justify-between">
                    <span className="flex items-center gap-1.5 text-muted-foreground"><PiggyBank className="size-4" /> Poupança promoções (6 meses)</span>
                    <span className="font-bold text-emerald-600 dark:text-emerald-400">{formatEuro(f.promoSavings6m)}</span>
                  </li>
                  <li className="flex items-center justify-between">
                    <span className="flex items-center gap-1.5 text-muted-foreground"><Landmark className="size-4" /> Poupança acumulada</span>
                    <span className="font-bold">{formatEuro(f.cumulativeSavings)}</span>
                  </li>
                  <li className="flex items-center justify-between">
                    <span className="flex items-center gap-1.5 text-muted-foreground"><Trash2 className="size-4" /> Impacto do desperdício (mês)</span>
                    <span className="font-bold text-red-600 dark:text-red-400">{formatEuro(f.wasteImpactMonth)}</span>
                  </li>
                  <li className="flex items-center justify-between">
                    <span className="flex items-center gap-1.5 text-muted-foreground"><Trash2 className="size-4" /> Impacto anualizado</span>
                    <span className="font-bold text-red-600 dark:text-red-400">{formatEuro(f.wasteImpactAnnual)}</span>
                  </li>
                </ul>
              </div>

              {/* Histórico de gasto vs poupança */}
              <div className="rounded-xl border bg-muted/40 p-4">
                <p className="text-sm font-semibold">Histórico mensal</p>
                {f.spendHistory.length > 0 ? (
                  <div className="mt-3 space-y-2">
                    {f.spendHistory.map((h) => {
                      const max = Math.max(...f.spendHistory.map((x) => x.spent), 1)
                      return (
                        <div key={h.label}>
                          <div className="flex items-center justify-between text-xs">
                            <span className="text-muted-foreground">{h.label}</span>
                            <span className="font-medium">{formatEuro(h.spent)} <span className="text-emerald-600 dark:text-emerald-400">(-{formatEuro(h.saved)})</span></span>
                          </div>
                          <div className="mt-1 h-2 rounded-full bg-muted">
                            <div className="h-2 rounded-full bg-emerald-500" style={{ width: `${Math.round((h.spent / max) * 100)}%` }} />
                          </div>
                        </div>
                      )
                    })}
                  </div>
                ) : (
                  <p className="mt-2 text-sm text-muted-foreground">Conclui compras para construir o histórico mensal.</p>
                )}
              </div>
            </div>

            {/* Índices executivos + perfil de consumo */}
            {hi ? (
              <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
                <div className="rounded-xl border p-4">
                  <p className="text-sm font-semibold">Índices do lar (0-100)</p>
                  <div className="mt-3 space-y-3">
                    <div>
                      <div className="flex justify-between text-xs"><span>Eficiência Alimentar</span><span className="font-bold">{hi.indices.efficiency}</span></div>
                      <Progress value={hi.indices.efficiency} className="mt-1 h-2" />
                    </div>
                    <div>
                      <div className="flex justify-between text-xs"><span>Sustentabilidade</span><span className="font-bold">{hi.indices.sustainability}</span></div>
                      <Progress value={hi.indices.sustainability} className="mt-1 h-2" />
                    </div>
                    <div>
                      <div className="flex justify-between text-xs"><span>Desperdício <span className="text-muted-foreground">(menor é melhor)</span></span><span className="font-bold">{hi.indices.waste}</span></div>
                      <Progress value={hi.indices.waste} className="mt-1 h-2 [&>div]:bg-red-500" />
                    </div>
                  </div>
                </div>
                <div className="rounded-xl border p-4">
                  <p className="text-sm font-semibold">Perfil de consumo familiar</p>
                  <p className="mt-1 text-xs text-muted-foreground">Favoritos (por semana)</p>
                  <ul className="mt-1.5 space-y-1 text-sm">
                    {hi.consumptionProfile.favorites.slice(0, 3).map((x) => (
                      <li key={x.name} className="flex justify-between">
                        <span>{x.name}</span>
                        <span className="font-medium">{formatQty(x.qtyPerWeek)} {x.unit}</span>
                      </li>
                    ))}
                  </ul>
                  <Separator className="my-2" />
                  <p className="text-xs text-muted-foreground">Frequentemente desperdiçados</p>
                  <ul className="mt-1.5 space-y-1 text-sm">
                    {hi.consumptionProfile.frequentlyWasted.length > 0 ? (
                      hi.consumptionProfile.frequentlyWasted.slice(0, 3).map((x) => (
                        <li key={x.name} className="flex justify-between text-red-600 dark:text-red-400">
                          <span>{x.name}</span>
                          <span className="font-medium">{formatEuro(x.value)}</span>
                        </li>
                      ))
                    ) : (
                      <li className="text-sm text-emerald-600 dark:text-emerald-400">Quase zero desperdício. Excelente!</li>
                    )}
                  </ul>
                </div>
                <div className="rounded-xl border p-4">
                  <p className="text-sm font-semibold">Gasto por categoria (30 dias)</p>
                  <ul className="mt-2 space-y-1.5 text-sm">
                    {hi.consumptionProfile.monthlyConsumption.slice(0, 5).map((c) => (
                      <li key={c.category} className="flex justify-between">
                        <span>{c.category} <span className="text-xs text-muted-foreground">({c.percent}%)</span></span>
                        <span className="font-medium">{formatEuro(c.value)}</span>
                      </li>
                    ))}
                  </ul>
                  <p className="mt-3 text-xs text-muted-foreground">
                    Taxa de desperdício: <span className="font-semibold text-foreground">{hi.consumptionProfile.wasteRatePct}%</span> · valor perdido {formatEuro(hi.consumptionProfile.wastedValueMonth)}/mês
                  </p>
                </div>
              </div>
            ) : null}
          </>
        )}
      </div>
    </Card>
  )
}

// ---------- Vista principal ----------
export function StatsView({ refreshKey }: { refreshKey: number }) {
  const { household } = useAppStore()
  const householdId = household?.id ?? null

  const [data, setData] = useState<IntelligenceDTO | null>(null)
  const [loading, setLoading] = useState(true)
  const [predictions, setPredictions] = useState<PredictionsDTO | null>(null)
  const [predLoading, setPredLoading] = useState(true)

  // FASE 2.5 — Motor Consumer Intelligence
  useEffect(() => {
    if (!householdId) return
    let cancelled = false

    api
      .get<IntelligenceDTO>(`/api/intelligence?householdId=${householdId}`)
      .then((res) => {
        if (!cancelled) setData(res)
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setData(null)
          toast({
            title: 'Erro',
            description: getErrorMessage(err),
            variant: 'destructive',
          })
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [householdId, refreshKey])

  // Previsão de Consumo: histórico >= 30 dias → data de reposição
  useEffect(() => {
    if (!householdId) return
    let cancelled = false
    api
      .get<PredictionsDTO>(`/api/predictions?householdId=${householdId}`)
      .then((res) => {
        if (!cancelled) setPredictions(res)
      })
      .catch(() => {
        if (!cancelled) setPredictions(null)
      })
      .finally(() => {
        if (!cancelled) setPredLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [householdId, refreshKey])

  if (!household) return null

  return (
    <div className="space-y-6">
      {/* Cabeçalho */}
      <div className="flex items-start gap-3">
        <div className="rounded-full bg-emerald-100 p-2.5 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">
          <Brain className="size-5" />
        </div>
        <div>
          <h2 className="text-2xl font-bold tracking-tight">Inteligência de Consumo</h2>
          <p className="text-muted-foreground">
            Observatório do consumo alimentar da tua casa — o que os dados já revelam
          </p>
          {data && (
            <p className="text-muted-foreground mt-1 text-xs md:text-sm">
              {data.household.name} · {data.household.residents} componentes ·{' '}
              {data.household.pantryItems} produtos no inventário · {data.household.daysOfHistory} dias de
              histórico
            </p>
          )}
        </div>
      </div>

      {loading ? (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-24 rounded-xl" />
            ))}
          </div>
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            <Skeleton className="h-80 rounded-xl" />
            <Skeleton className="h-80 rounded-xl" />
            <Skeleton className="h-80 rounded-xl" />
            <Skeleton className="h-80 rounded-xl" />
          </div>
          <Skeleton className="h-40 rounded-xl" />
        </div>
      ) : !data ? (
        <Card className="items-center rounded-xl border bg-card p-8 text-center md:p-12">
          <div className="flex size-12 items-center justify-center rounded-full bg-muted">
            <BarChart3 className="size-6 text-muted-foreground" />
          </div>
          <p className="font-semibold">Sem dados de inteligência disponíveis</p>
          <p className="text-muted-foreground max-w-sm text-sm">
            Ainda não existem dados suficientes para gerar inteligência para a tua casa. Regista consumos,
            adiciona produtos ao inventário e sincroniza preços para desbloquear o observatório.
          </p>
        </Card>
      ) : (
        <IntelligenceDashboard data={data} />
      )}

      {/* Secção D — Previsão de Consumo (aberta a todos) */}
      <PredictionsSection predictions={predictions} predLoading={predLoading} />

      {/* Secção D2 — Motor Financeiro Doméstico (Home Intelligence Platform) */}
      <FinanceEngineSection refreshKey={refreshKey} />

      {/* Secção E — Nota de rodapé */}
      {data && (
        <p className="text-muted-foreground text-xs">
          Powered by MercaTool Consumer Intelligence — padrões de consumo, ciclos de compra e inteligência de
          preços multi-mercado. Gerado em{' '}
          {new Date(data.generatedAt).toLocaleString('pt-PT', {
            day: '2-digit',
            month: 'short',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
          })}
          .
        </p>
      )}
    </div>
  )
}

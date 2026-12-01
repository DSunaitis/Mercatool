// FASE 2.5 — Consumer Intelligence Platform (apenas servidor)
// Motor de agregação: padrões de consumo, ciclos de compra, inteligência de
// preços, elasticidade, tendências e insights estratégicos.
import { db } from '@/lib/db'
import type {
  CategoryShareDTO,
  ElasticityDTO,
  IntelligenceDTO,
  MarketIndexDTO,
  RadarPointDTO,
  SpendTrendPointDTO,
  StrategicInsightDTO,
  WeeklyCycleDTO,
} from '@/lib/types'

const MONTH_LABELS = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez']
const WEEKDAY_LABELS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb']
const WEEKDAY_ORDER = [1, 2, 3, 4, 5, 6, 0] // Seg → Dom

function round1(v: number): number {
  return Math.round(v * 10) / 10
}

function monthKey(d: Date): { year: number; month: number } {
  return { year: d.getFullYear(), month: d.getMonth() + 1 }
}

interface LogRow {
  ingredientName: string
  category: string | null
  quantity: number
  unit: string
  type: string
  createdAt: Date
}

/**
 * Calcula o painel Consumer Intelligence de um agregado.
 * Combina: logs de consumo (30 dias), tabela de preços multi-mercado,
 * histórico mensal de poupança (SavingsRecord) e inventário.
 */
export async function computeIntelligence(householdId: string): Promise<IntelligenceDTO> {
  const since30 = new Date(Date.now() - 30 * 86400000)

  const [household, logs, ingredientsWithPrices, pantryCount, savingsRecords] = await Promise.all([
    db.household.findUnique({
      where: { id: householdId },
      include: { residents: { select: { id: true } }, user: { select: { plan: true } } },
    }),
    db.consumptionLog.findMany({ where: { householdId, createdAt: { gte: since30 } }, orderBy: { createdAt: 'asc' } }),
    db.ingredient.findMany({ include: { prices: { include: { supermarket: true } }, category: true } }),
    db.pantryItem.count({ where: { householdId } }),
    db.savingsRecord.findMany({ where: { householdId }, orderBy: [{ year: 'desc' }, { month: 'desc' }] }),
  ])

  if (!household) throw new Error('Agregado não encontrado')

  // ---------- Índice de preços por ingrediente ----------
  // name -> { avg, min, max, minMarket, maxMarket, spread, category }
  const priceInfo = new Map<
    string,
    { avg: number; min: number; max: number; minMarket: string; maxMarket: string; spread: number; category: string | null; unit: string }
  >()
  for (const ing of ingredientsWithPrices) {
    if (ing.prices.length === 0) continue
    const prices = ing.prices.map((p) => p.price)
    const min = Math.min(...prices)
    const max = Math.max(...prices)
    const minRow = ing.prices.find((p) => p.price === min)
    const maxRow = ing.prices.find((p) => p.price === max)
    priceInfo.set(ing.name, {
      avg: prices.reduce((a, p) => a + p, 0) / prices.length,
      min,
      max,
      minMarket: minRow?.supermarket.name ?? '—',
      maxMarket: maxRow?.supermarket.name ?? '—',
      spread: max - min,
      category: ing.category?.name ?? null,
      unit: ing.unit,
    })
  }

  // ---------- KPIs ----------
  let monthlySpend = 0
  let monthlySavingsRaw = 0
  for (const log of logs) {
    const info = priceInfo.get(log.ingredientName)
    if (info) monthlySpend += log.quantity * info.avg
    if (log.type === 'consumo') monthlySavingsRaw += (info?.spread ?? 0) * log.quantity * 0.6
  }
  const monthlySavings = round1(monthlySavingsRaw)
  monthlySpend = round1(monthlySpend)
  const savingsPct = monthlySpend > 0 ? Math.round((monthlySavings / monthlySpend) * 1000) / 10 : 0

  const totalLogs = logs.length || 1
  const wastePercent = Math.round((logs.filter((l) => l.type === 'desperdicio').length / totalLogs) * 100)

  const firstLog = logs.length > 0 ? logs[0].createdAt.getTime() : Date.now()
  const daysOfHistory = Math.max(1, Math.min(365, Math.ceil((Date.now() - firstLog) / 86400000)))

  // ---------- Tendência de gasto (6 meses + forecast) ----------
  const spendTrend: SpendTrendPointDTO[] = []
  const now = new Date()
  const monthlyPoints: { spent: number; saved: number }[] = []
  for (let back = 5; back >= 0; back--) {
    const d = new Date(now.getFullYear(), now.getMonth() - back, 1)
    const { year, month } = monthKey(d)
    const rec = savingsRecords.find((s) => s.year === year && s.month === month)
    let spent = rec?.totalSpent ?? 0
    let saved = rec?.totalSaved ?? 0
    if (!rec && back === 0) {
      // mês corrente sem registo → estimado a partir dos logs
      spent = monthlySpend
      saved = monthlySavings
    }
    if (spent === 0 && saved === 0 && back !== 0) continue
    monthlyPoints.push({ spent, saved })
    spendTrend.push({ label: MONTH_LABELS[d.getMonth()], spent: round1(spent), saved: round1(saved), forecast: false })
  }
  // Forecast do próximo mês: tendência simples (média dos últimos 3 meses × fator)
  const base = monthlyPoints.slice(-3)
  if (base.length > 0) {
    const avgSpent = base.reduce((a, p) => a + p.spent, 0) / base.length
    const avgSaved = base.reduce((a, p) => a + p.saved, 0) / base.length
    const nextMonth = new Date(now.getFullYear(), now.getMonth() + 1, 1)
    spendTrend.push({
      label: MONTH_LABELS[nextMonth.getMonth()],
      spent: round1(avgSpent * 0.98),
      saved: round1(avgSaved * 1.06),
      forecast: true,
    })
  }

  // ---------- Distribuição por categoria (donut) ----------
  const catAgg = new Map<string, { value: number; quantity: number; units: Map<string, number> }>()
  for (const log of logs as LogRow[]) {
    const key = log.category ?? 'Outros'
    const info = priceInfo.get(log.ingredientName)
    const cur = catAgg.get(key) ?? { value: 0, quantity: 0, units: new Map<string, number>() }
    cur.value += log.quantity * (info?.avg ?? 0)
    cur.quantity += log.quantity
    cur.units.set(log.unit, (cur.units.get(log.unit) ?? 0) + 1)
    catAgg.set(key, cur)
  }
  const grandValue = [...catAgg.values()].reduce((a, c) => a + c.value, 0) || 1
  const categoryShare: CategoryShareDTO[] = [...catAgg.entries()]
    .map(([category, v]) => {
      let unit = 'un'
      let maxCount = 0
      for (const [u, c] of v.units) if (c > maxCount) { maxCount = c; unit = u }
      return {
        category,
        value: round1(v.value),
        quantity: round1(v.quantity),
        unit,
        pct: Math.round((v.value / grandValue) * 100),
      }
    })
    .sort((a, b) => b.value - a.value)

  // ---------- Radar: perfil alimentar (top 6 categorias) ----------
  const radar: RadarPointDTO[] = categoryShare.slice(0, 6).map((c) => ({ category: c.category, share: c.pct }))

  // ---------- Índice de mercados (Retail Intelligence) ----------
  // cesta típica = top 8 ingredientes consumidos (por valor)
  const prodValue = new Map<string, number>()
  for (const log of logs) {
    prodValue.set(log.ingredientName, (prodValue.get(log.ingredientName) ?? 0) + log.quantity * (priceInfo.get(log.ingredientName)?.avg ?? 0))
  }
  const basketIngredients = [...prodValue.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([name]) => name)
  const marketIndex: MarketIndexDTO[] = []
  const markets = await db.supermarket.findMany({ orderBy: { name: 'asc' } })
  const basketPriceRows = await db.price.findMany({
    where: { ingredient: { name: { in: basketIngredients } } },
    include: { supermarket: true },
  })
  const totals = new Map<string, { total: number; coverage: number }>()
  for (const sup of markets) {
    const rows = basketPriceRows.filter((r) => r.supermarketId === sup.id)
    const total = rows.reduce((a, r) => a + r.price, 0)
    const coverage = basketIngredients.length > 0 ? rows.length / basketIngredients.length : 0
    if (coverage >= 0.6 && total > 0) totals.set(sup.name, { total, coverage })
  }
  const minTotal = Math.min(...[...totals.values()].map((v) => v.total), Infinity)
  for (const [name, v] of totals) {
    marketIndex.push({
      market: name,
      slug: markets.find((m) => m.name === name)?.slug ?? null,
      color: markets.find((m) => m.name === name)?.color ?? null,
      basketTotal: round1(v.total),
      coverage: Math.round(v.coverage * 100),
      index: Math.round((v.total / minTotal) * 100),
      isBest: v.total === minTotal,
    })
  }
  marketIndex.sort((a, b) => a.index - b.index)

  // ---------- Elasticidade de preço (top oportunidades) ----------
  const monthlyQty = new Map<string, number>()
  for (const log of logs) {
    if (log.type !== 'consumo') continue
    monthlyQty.set(log.ingredientName, (monthlyQty.get(log.ingredientName) ?? 0) + log.quantity)
  }
  const elasticity: ElasticityDTO[] = [...monthlyQty.entries()]
    .map(([name, qty]) => {
      const info = priceInfo.get(name)
      if (!info || info.spread <= 0) return null
      return {
        name,
        unit: info.unit,
        minPrice: round1(info.min),
        maxPrice: round1(info.max),
        spread: round1(info.spread),
        monthlyQty: round1(qty),
        monthlyPotential: round1(info.spread * qty),
        minMarket: info.minMarket,
        maxMarket: info.maxMarket,
      }
    })
    .filter((e): e is ElasticityDTO => e !== null && e.monthlyPotential > 0.5)
    .sort((a, b) => b.monthlyPotential - a.monthlyPotential)
    .slice(0, 6)

  // ---------- Ciclo semanal de consumo ----------
  const cycleAgg = new Map<number, { quantity: number; spend: number }>()
  for (const log of logs) {
    const dow = log.createdAt.getDay()
    const cur = cycleAgg.get(dow) ?? { quantity: 0, spend: 0 }
    cur.quantity += log.quantity
    cur.spend += log.quantity * (priceInfo.get(log.ingredientName)?.avg ?? 0)
    cycleAgg.set(dow, cur)
  }
  const weeklyCycle: WeeklyCycleDTO[] = WEEKDAY_ORDER.map((dow) => ({
    day: WEEKDAY_LABELS[dow],
    quantity: round1(cycleAgg.get(dow)?.quantity ?? 0),
    spend: round1(cycleAgg.get(dow)?.spend ?? 0),
  }))

  // ---------- Insights estratégicos (motor de regras) ----------
  const insights: StrategicInsightDTO[] = []

  if (marketIndex.length >= 2) {
    const best = marketIndex[0]
    const worst = marketIndex[marketIndex.length - 1]
    const diff = worst.basketTotal - best.basketTotal
    if (diff > 0.5) {
      insights.push({
        id: 'market-opportunity',
        type: 'oportunidade',
        title: `${best.market} é o mercado mais eficiente para a tua cesta`,
        text: `A mesma cesta típica custa ${diff.toLocaleString('pt-PT', { maximumFractionDigits: 2 })}€ menos em ${best.market} do que em ${worst.market} (índice ${best.index} vs ${worst.index}). Focalizar as compras grandes neste mercado maximiza a poupança mensal.`,
      })
    }
  }

  if (elasticity.length > 0) {
    const top = elasticity[0]
    insights.push({
      id: 'elasticity',
      type: 'poupanca',
      title: `${top.name}: maior elasticidade de preço`,
      text: `O preço de ${top.name} varia ${top.spread.toLocaleString('pt-PT', { maximumFractionDigits: 2 })}€/${top.unit} entre ${top.minMarket} e ${top.maxMarket}. Com ${top.monthlyQty.toLocaleString('pt-PT', { maximumFractionDigits: 1 })} ${top.unit}/mês, comprar sempre ao preço mínimo poupa ≈ ${top.monthlyPotential.toLocaleString('pt-PT', { maximumFractionDigits: 2 })}€/mês.`,
    })
  }

  if (savingsPct > 0) {
    insights.push({
      id: 'trend-savings',
      type: 'tendencia',
      title: `Taxa de poupança estimada: ${savingsPct.toLocaleString('pt-PT', { maximumFractionDigits: 1 })}%`,
      text: `Com o padrão de consumo atual, a otimização contínua de mercado pode poupar ≈ ${monthlySavings.toLocaleString('pt-PT', { maximumFractionDigits: 2 })}€ por mês (${(monthlySavings * 12).toLocaleString('pt-PT', { maximumFractionDigits: 0 })}€/ano projetados).`,
    })
  }

  if (wastePercent > 8) {
    insights.push({
      id: 'waste-alert',
      type: 'alerta',
      title: `Desperdício acima do ideal (${wastePercent}%)`,
      text: `Ativar alertas de validade e ajustar quantidades das refeições da semana pode reduzir o desperdício para menos de 5% — equivalente a ≈ ${round1(monthlySpend * (wastePercent - 5) / 100).toLocaleString('pt-PT', { maximumFractionDigits: 2 })}€/mês recuperados.`,
    })
  }

  const peak = [...weeklyCycle].sort((a, b) => b.spend - a.spend)[0]
  if (peak && peak.spend > 0) {
    insights.push({
      id: 'cycle-peak',
      type: 'tendencia',
      title: `Pico de consumo à ${peak.day.toLowerCase()}`,
      text: `A ${peak.day.toLowerCase()} é o dia com maior valor consumido (${peak.spend.toLocaleString('pt-PT', { maximumFractionDigits: 2 })}€ estimados nos últimos 30 dias). Programar a compra grande antes deste pico evita compras de emergência mais caras.`,
    })
  }

  const forecastPoint = spendTrend.find((p) => p.forecast)
  if (forecastPoint) {
    insights.push({
      id: 'forecast',
      type: 'tendencia',
      title: 'Previsão do próximo mês',
      text: `A IA projeta um gasto de ≈ ${forecastPoint.spent.toLocaleString('pt-PT', { maximumFractionDigits: 2 })}€ e uma poupança de ≈ ${forecastPoint.saved.toLocaleString('pt-PT', { maximumFractionDigits: 2 })}€ para o próximo mês, com base no ciclo de compra dos últimos meses.`,
    })
  }

  return {
    generatedAt: new Date().toISOString(),
    household: {
      name: household.name,
      residents: household.residents.length,
      pantryItems: pantryCount,
      daysOfHistory,
    },
    kpis: {
      monthlySpend,
      monthlySavings,
      savingsPct,
      wastePercent,
      trackedProducts: new Set(logs.map((l) => l.ingredientName)).size,
      pantryItems: pantryCount,
      residents: household.residents.length,
      daysOfHistory,
    },
    spendTrend,
    categoryShare,
    marketIndex,
    elasticity,
    weeklyCycle,
    radar,
    insights,
  }
}

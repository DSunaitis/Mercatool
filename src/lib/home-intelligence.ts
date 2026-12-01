// ============================================================================
// MercaTool Home Intelligence Platform — Motor Copilot Doméstico (apenas servidor)
// Transforma faturas/compras/consumo em conhecimento acionável:
//   · Motor de Inventário Inteligente (stock, consumo, validade, localização)
//   · Motor de Validade Preditiva (Validade Efetiva de Consumo + risco €)
//   · Perfil de Consumo Familiar (favoritos, raros, desperdiçados)
//   · IA de Receitas (imediatas, parciais, prioridade por validade)
//   · Planeador Automático de Compras (data prevista de rutura)
//   · Motor Financeiro (previsões 7/30/90/365, inflação, impacto desperdício)
//   · KPI Dashboard Executivo + Índices 0-100
// ============================================================================
import { db } from '@/lib/db'
import { effectivePrice } from '@/lib/weekly'

// ---------- Helpers ----------

function round2(n: number): number {
  return Math.round(n * 100) / 100
}

function round1(n: number): number {
  return Math.round(n * 10) / 10
}

export interface AvgPriceInfo {
  avgPrice: number
  minPrice: number
  maxPrice: number
  minMarket: string | null
  maxMarket: string | null
}

/** Preço médio efetivo (promo incluída) por ingrediente + extremos de mercado */
export async function getAvgPriceMap(ingredientIds: string[]): Promise<Map<string, AvgPriceInfo>> {
  const map = new Map<string, AvgPriceInfo>()
  if (ingredientIds.length === 0) return map
  const rows = await db.price.findMany({
    where: { ingredientId: { in: ingredientIds } },
    include: { supermarket: { select: { name: true } } },
  })
  const acc = new Map<string, { sum: number; n: number; min: number; max: number; minM: string | null; maxM: string | null }>()
  for (const r of rows) {
    const eff = effectivePrice(r)
    const cur = acc.get(r.ingredientId) ?? { sum: 0, n: 0, min: eff, max: eff, minM: null, maxM: null }
    cur.sum += eff
    cur.n += 1
    if (eff < cur.min) {
      cur.min = eff
      cur.minM = r.supermarket.name
    }
    if (eff > cur.max) {
      cur.max = eff
      cur.maxM = r.supermarket.name
    }
    acc.set(r.ingredientId, cur)
  }
  for (const [ingId, a] of acc) {
    map.set(ingId, {
      avgPrice: a.n > 0 ? round2(a.sum / a.n) : 0,
      minPrice: round2(a.min),
      maxPrice: round2(a.max),
      minMarket: a.minM,
      maxMarket: a.maxM,
    })
  }
  return map
}

// ---------- Histórico de Compras (secção 1) ----------

export interface PurchaseStatsInfo {
  paidAvg: number // preço médio pago (ponderado pela quantidade)
  paidLast: number | null // último preço pago
  lastPurchasedAt: string | null
  timesPurchased: number
  totalSpent: number
}

/** Preço médio pago e último preço por ingrediente, a partir do histórico real de compras */
export async function getPurchaseStatsMap(
  householdId: string,
  ingredientIds?: string[],
): Promise<Map<string, PurchaseStatsInfo>> {
  const map = new Map<string, PurchaseStatsInfo>()
  const rows = await db.purchaseItem.findMany({
    where: {
      ingredientId: ingredientIds ? { in: ingredientIds } : { not: null },
      purchase: { householdId },
    },
    include: { purchase: { select: { purchasedAt: true } } },
    orderBy: { purchase: { purchasedAt: 'asc' } },
  })
  for (const r of rows) {
    if (!r.ingredientId || r.unitPrice == null) continue
    const cur = map.get(r.ingredientId) ?? {
      paidAvg: 0,
      paidLast: null,
      lastPurchasedAt: null,
      timesPurchased: 0,
      totalSpent: 0,
      _sumQty: 0,
      _sumVal: 0,
    }
    cur._sumQty += r.quantity
    cur._sumVal += r.unitPrice * r.quantity
    cur.timesPurchased += 1
    cur.totalSpent += r.lineTotal ?? r.unitPrice * r.quantity
    cur.paidLast = r.unitPrice
    cur.lastPurchasedAt = r.purchase.purchasedAt.toISOString()
    map.set(r.ingredientId, cur)
  }
  const out = new Map<string, PurchaseStatsInfo>()
  for (const [ingId, s] of map) {
    out.set(ingId, {
      paidAvg: s._sumQty > 0 ? round2(s._sumVal / s._sumQty) : 0,
      paidLast: s.paidLast != null ? round2(s.paidLast) : null,
      lastPurchasedAt: s.lastPurchasedAt,
      timesPurchased: s.timesPurchased,
      totalSpent: round2(s.totalSpent),
    })
  }
  return out
}

// ---------- Evolução de Preços por produto (secções 9 e 13) ----------

export interface PriceEvolutionRowDTO {
  ingredientId: string
  name: string
  firstPrice: number
  lastPrice: number
  deltaPct: number
  firstCapturedAt: string
  lastCapturedAt: string
}

/** Evolução real de preços por produto a partir da série temporal PriceHistory */
export async function computePriceEvolution(householdId: string | null, limit = 5): Promise<PriceEvolutionRowDTO[]> {
  const rows = await db.priceHistory.findMany({
    where: householdId ? { ingredient: { pantryItems: { some: { householdId } } } } : {},
    orderBy: { capturedAt: 'asc' },
    include: { ingredient: { select: { id: true, name: true } } },
  })
  const series = new Map<string, { name: string; first: number; last: number; firstAt: Date; lastAt: Date }>()
  for (const r of rows) {
    const eff = r.promoPrice != null && r.promoPrice > 0 ? r.promoPrice : r.price
    const cur = series.get(r.ingredientId)
    if (!cur) {
      series.set(r.ingredientId, { name: r.ingredient.name, first: eff, last: eff, firstAt: r.capturedAt, lastAt: r.capturedAt })
    } else {
      cur.last = eff
      cur.lastAt = r.capturedAt
    }
  }
  return [...series.entries()]
    .filter(([, s]) => s.first > 0 && s.last > 0)
    .map(([ingId, s]) => ({
      ingredientId: ingId,
      name: s.name,
      firstPrice: round2(s.first),
      lastPrice: round2(s.last),
      deltaPct: round1(((s.last - s.first) / s.first) * 100),
      firstCapturedAt: s.firstAt.toISOString(),
      lastCapturedAt: s.lastAt.toISOString(),
    }))
    .sort((a, b) => b.deltaPct - a.deltaPct)
    .slice(0, limit)
}

// ---------- Perfil de Consumo Familiar (secção 4) ----------

export interface ConsumptionProfileDTO {
  daysOfHistory: number
  residents: number
  monthlyConsumption: { category: string; total: number; unit: string; percent: number; value: number }[]
  favorites: { name: string; qtyPerWeek: number; unit: string }[]
  rarelyUsed: { name: string; qtyPerMonth: number; unit: string }[]
  frequentlyWasted: { name: string; qty: number; unit: string; value: number }[]
  wasteRatePct: number
  wastedValueMonth: number
  monthlySpendValue: number
  purchaseHabits: { name: string; timesPerMonth: number; avgSpend: number; lastPurchasedAt: string | null }[]
  wasteHistory6m: { label: string; value: number }[]
}

export async function computeConsumptionProfile(householdId: string, residents: number): Promise<ConsumptionProfileDTO> {
  const since30 = new Date(Date.now() - 30 * 86400000)
  const [logs, ingredients] = await Promise.all([
    db.consumptionLog.findMany({ where: { householdId, createdAt: { gte: since30 } } }),
    db.ingredient.findMany({ select: { id: true, name: true, unit: true } }),
  ])

  const priceMap = await getAvgPriceMap(ingredients.map((i) => i.id))
  const priceByName = new Map<string, number>()
  for (const ing of ingredients) priceByName.set(ing.name, priceMap.get(ing.id)?.avgPrice ?? 0)

  const firstLog = await db.consumptionLog.findFirst({ where: { householdId }, orderBy: { createdAt: 'asc' } })
  const daysOfHistory = firstLog
    ? Math.max(1, Math.ceil((Date.now() - firstLog.createdAt.getTime()) / 86400000))
    : 0

  // Consumo mensal por categoria (quantidade + valor)
  const catTotals = new Map<string, { total: number; units: Map<string, number>; value: number }>()
  const prodTotals = new Map<string, { total: number; unit: string; value: number }>()
  const wasteTotals = new Map<string, { qty: number; unit: string; value: number }>()
  let totalLogs = 0
  let wasteLogs = 0
  let spendValue = 0

  for (const log of logs) {
    totalLogs++
    const price = priceByName.get(log.ingredientName) ?? 0
    const value = price * log.quantity
    if (log.type === 'consumo') {
      spendValue += value
      const cat = catTotals.get(log.category ?? 'Outros') ?? { total: 0, units: new Map<string, number>(), value: 0 }
      cat.total += log.quantity
      cat.units.set(log.unit, (cat.units.get(log.unit) ?? 0) + 1)
      cat.value += value
      catTotals.set(log.category ?? 'Outros', cat)
      const p = prodTotals.get(log.ingredientName) ?? { total: 0, unit: log.unit, value: 0 }
      p.total += log.quantity
      p.value += value
      prodTotals.set(log.ingredientName, p)
    } else {
      wasteLogs++
      const w = wasteTotals.get(log.ingredientName) ?? { qty: 0, unit: log.unit, value: 0 }
      w.qty += log.quantity
      w.value += value
      wasteTotals.set(log.ingredientName, w)
    }
  }

  const grandTotal = [...catTotals.values()].reduce((a, c) => a + c.total, 0) || 1
  const monthlyConsumption = [...catTotals.entries()]
    .map(([category, v]) => {
      let unit = ''
      let maxCount = 0
      for (const [u, c] of v.units) if (c > maxCount) {
        maxCount = c
        unit = u
      }
      return {
        category,
        total: round1(v.total),
        unit,
        percent: Math.round((v.total / grandTotal) * 100),
        value: round2(v.value),
      }
    })
    .sort((a, b) => b.percent - a.percent)

  const favorites = [...prodTotals.entries()]
    .map(([name, v]) => ({ name, qtyPerWeek: round1(v.total / (30 / 7)), unit: v.unit }))
    .sort((a, b) => b.qtyPerWeek - a.qtyPerWeek)
    .slice(0, 5)

  const rarelyUsed = [...prodTotals.entries()]
    .map(([name, v]) => ({ name, qtyPerMonth: round1(v.total), unit: v.unit }))
    .sort((a, b) => a.qtyPerMonth - b.qtyPerMonth)
    .slice(0, 5)

  const frequentlyWasted = [...wasteTotals.entries()]
    .map(([name, v]) => ({ name, qty: round1(v.qty), unit: v.unit, value: round2(v.value) }))
    .sort((a, b) => b.value - a.value)
    .slice(0, 5)

  // Hábitos de compra reais (últimos 90 dias): frequência + gasto médio por produto
  const since90 = new Date(Date.now() - 90 * 86400000)
  const [purchaseItems, ingredientsAll, waste6mLogs] = await Promise.all([
    db.purchaseItem.findMany({
      where: { purchase: { householdId, purchasedAt: { gte: since90 } }, ingredientId: { not: null } },
      include: { purchase: { select: { purchasedAt: true } } },
    }),
    db.ingredient.findMany({ select: { id: true, name: true } }),
    db.consumptionLog.findMany({ where: { householdId, type: 'desperdicio' } }),
  ])
  const nameById = new Map(ingredientsAll.map((i) => [i.id, i.name]))
  const pAcc = new Map<string, { count: number; spend: number; last: Date | null }>()
  for (const p of purchaseItems) {
    if (!p.ingredientId) continue
    const cur = pAcc.get(p.ingredientId) ?? { count: 0, spend: 0, last: null }
    cur.count += 1
    cur.spend += p.lineTotal ?? p.unitPrice ?? 0
    const at = p.purchase.purchasedAt
    if (!cur.last || at > cur.last) cur.last = at
    pAcc.set(p.ingredientId, cur)
  }
  const purchaseHabits = [...pAcc.entries()]
    .map(([ingId, v]) => ({
      name: nameById.get(ingId) ?? '?',
      timesPerMonth: round1(v.count / 3),
      avgSpend: round2(v.spend / 3),
      lastPurchasedAt: v.last ? v.last.toISOString() : null,
    }))
    .sort((a, b) => b.timesPerMonth - a.timesPerMonth)
    .slice(0, 6)

  // Histórico de desperdício nos últimos 6 meses (valor € por mês)
  const wasteByMonth = new Map<string, number>()
  for (let i = 5; i >= 0; i--) {
    const d = new Date()
    d.setMonth(d.getMonth() - i, 1)
    wasteByMonth.set(`${d.getFullYear()}-${d.getMonth()}`, 0)
  }
  for (const log of waste6mLogs) {
    const price = priceByName.get(log.ingredientName) ?? 0
    const d = log.createdAt
    const key = `${d.getFullYear()}-${d.getMonth()}`
    if (wasteByMonth.has(key)) wasteByMonth.set(key, (wasteByMonth.get(key) ?? 0) + price * log.quantity)
  }
  const monthNames = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']
  const wasteHistory6m = [...wasteByMonth.entries()].map(([key, value]) => {
    const [y, m] = key.split('-')
    return { label: `${monthNames[Number(m)]}/${y.slice(2)}`, value: round2(value) }
  })

  return {
    daysOfHistory,
    residents,
    monthlyConsumption,
    favorites,
    rarelyUsed,
    frequentlyWasted,
    wasteRatePct: totalLogs > 0 ? Math.round((wasteLogs / totalLogs) * 100) : 0,
    wastedValueMonth: round2([...wasteTotals.values()].reduce((a, w) => a + w.value, 0)),
    monthlySpendValue: round2(spendValue),
    purchaseHabits,
    wasteHistory6m,
  }
}

// ---------- Motor de Validade Preditiva (secção 3) ----------

export interface ExpiryAlertDTO {
  pantryItemId: string
  ingredientId: string
  name: string
  unit: string
  location: string
  quantity: number
  expirationDate: string | null
  officialDays: number | null
  dailyRate: number // consumo médio/dia aprendido
  depletionDays: number | null // dias para consumir todo o stock ao ritmo atual
  effectiveDays: number | null // Validade Efetiva de Consumo = min(official, depletion)
  atRiskQty: number // quantidade que se perderá antes da validade
  atRiskValue: number
  level: 'critico' | 'atencao' | 'ok'
}

export async function computeExpiryAlerts(
  householdId: string,
  priceMap: Map<string, AvgPriceInfo>,
): Promise<{ alerts: ExpiryAlertDTO[]; criticalCount: number; atRiskValue: number }> {
  const since30 = new Date(Date.now() - 30 * 86400000)
  const [pantry, logs] = await Promise.all([
    db.pantryItem.findMany({
      where: { householdId },
      include: { ingredient: { include: { category: true } } },
      orderBy: { expirationDate: 'asc' },
    }),
    db.consumptionLog.findMany({
      where: { householdId, type: 'consumo', createdAt: { gte: since30 } },
    }),
  ])

  // taxa de consumo por nome de ingrediente (últimos 30 dias)
  const totals = new Map<string, number>()
  for (const log of logs) totals.set(log.ingredientName, (totals.get(log.ingredientName) ?? 0) + log.quantity)

  const alerts: ExpiryAlertDTO[] = []
  for (const p of pantry) {
    if (!p.expirationDate) continue
    const officialDays = Math.ceil((p.expirationDate.getTime() - Date.now()) / 86400000)
    const rate30 = totals.get(p.ingredient.name) ?? 0
    const dailyRate = round2(rate30 / 30)
    const depletionDays = dailyRate > 0 ? Math.floor(p.quantity / dailyRate) : null
    // Validade Efetiva de Consumo: o stock caduca na data oficial, mas se o
    // consumo for lento, o produto perde-se antes — risco = o que não é consumido
    const effectiveDays = officialDays !== null && depletionDays !== null ? Math.min(officialDays, depletionDays) : officialDays
    const consumableUntil = Math.max(0, Math.min(officialDays, depletionDays ?? officialDays ?? 0))
    const atRiskQty = Math.max(0, p.quantity - dailyRate * consumableUntil)
    const price = priceMap.get(p.ingredientId)?.avgPrice ?? 0
    const atRiskValue = round2(atRiskQty * price)
    const level: ExpiryAlertDTO['level'] =
      officialDays <= 0 || atRiskValue > 3 ? 'critico' : officialDays <= 3 || atRiskValue > 0 ? 'atencao' : 'ok'
    alerts.push({
      pantryItemId: p.id,
      ingredientId: p.ingredientId,
      name: p.ingredient.name,
      unit: p.unit,
      location: p.location,
      quantity: round2(p.quantity),
      expirationDate: p.expirationDate.toISOString(),
      officialDays,
      dailyRate,
      depletionDays,
      effectiveDays,
      atRiskQty: round2(atRiskQty),
      atRiskValue,
      level,
    })
  }

  alerts.sort((a, b) => {
    const rank = { critico: 0, atencao: 1, ok: 2 } as const
    if (rank[a.level] !== rank[b.level]) return rank[a.level] - rank[b.level]
    return (a.officialDays ?? 999) - (b.officialDays ?? 999)
  })

  return {
    alerts,
    criticalCount: alerts.filter((a) => a.level === 'critico').length,
    atRiskValue: round2(alerts.reduce((a, x) => a + x.atRiskValue, 0)),
  }
}

// ---------- Planeador Automático de Compras (secção 7) ----------

export interface StockoutPredictionDTO {
  ingredientId: string
  name: string
  unit: string
  currentStock: number
  perWeek: number
  perDay: number
  daysToStockout: number
  stockoutDate: string // Data Prevista de Rutura
  suggestedQuantity: number
  level: 'urgente' | 'atencao' | 'ok'
  avgPrice: number
  estimatedCost: number
}

export async function computeReplenishment(
  householdId: string,
  priceMap: Map<string, AvgPriceInfo>,
): Promise<StockoutPredictionDTO[]> {
  const since30 = new Date(Date.now() - 30 * 86400000)
  const [pantry, logs] = await Promise.all([
    db.pantryItem.findMany({ where: { householdId }, include: { ingredient: { select: { id: true, name: true, unit: true } } } }),
    db.consumptionLog.findMany({
      where: { householdId, type: 'consumo', createdAt: { gte: since30 } },
    }),
  ])

  const totals = new Map<string, number>()
  for (const log of logs) totals.set(log.ingredientName, (totals.get(log.ingredientName) ?? 0) + log.quantity)

  // agrupa stock por ingrediente (pode haver várias entradas)
  const stockByIng = new Map<string, { name: string; unit: string; qty: number }>()
  for (const p of pantry) {
    const cur = stockByIng.get(p.ingredientId) ?? { name: p.ingredient.name, unit: p.ingredient.unit, qty: 0 }
    cur.qty += p.quantity
    stockByIng.set(p.ingredientId, cur)
  }

  const predictions: StockoutPredictionDTO[] = []
  for (const [ingId, s] of stockByIng) {
    const rate30 = totals.get(s.name) ?? 0
    if (rate30 <= 0) continue
    const perDay = rate30 / 30
    const perWeek = perDay * 7
    const daysToStockout = perDay > 0 ? Math.floor(s.qty / perDay) : 999
    const price = priceMap.get(ingId)?.avgPrice ?? 0
    predictions.push({
      ingredientId: ingId,
      name: s.name,
      unit: s.unit,
      currentStock: round2(s.qty),
      perWeek: round1(perWeek),
      perDay: round2(perDay),
      daysToStockout,
      stockoutDate: new Date(Date.now() + Math.min(daysToStockout, 365) * 86400000).toISOString(),
      suggestedQuantity: round2(Math.max(perWeek * 1.5, 1)),
      level: daysToStockout <= 3 ? 'urgente' : daysToStockout <= 7 ? 'atencao' : 'ok',
      avgPrice: price,
      estimatedCost: round2(Math.max(perWeek * 1.5, 1) * price),
    })
  }

  predictions.sort((a, b) => a.daysToStockout - b.daysToStockout)
  return predictions
}

// ---------- IA de Receitas (secções 5, 6, 10) ----------

export interface RecipeIntelDTO {
  recipeId: string
  name: string
  timeMinutes: number
  calories: number
  availabilityPct: number
  ingredients: { name: string; qty: number; unit: string }[] // lista completa (para o diálogo de receita)
  missing: { ingredientId: string; name: string; qty: number; unit: string; price: number }[]
  missingCost: number
  expiringUsed: string[] // ingredientes ≤3 dias usados pela receita
  wasteAvoided: number // valor de desperdício evitado ao cozinhar esta receita
  totalValue: number // custo total dos ingredientes da receita
}

async function computeRecipeIntel(
  householdId: string,
  priceMap: Map<string, AvgPriceInfo>,
): Promise<{
  immediate: RecipeIntelDTO[]
  partial: RecipeIntelDTO[]
  expiryPriority: RecipeIntelDTO[]
  potentialSavings: number
  wasteAvoidedTotal: number
  immediateCount: number
  partialCount: number
}> {
  const [recipes, pantry, alerts] = await Promise.all([
    db.recipe.findMany({ include: { ingredients: { include: { ingredient: true } } } }),
    db.pantryItem.findMany({ where: { householdId } }),
    computeExpiryAlerts(householdId, priceMap),
  ])

  const stockByIng = new Map<string, number>()
  for (const p of pantry) stockByIng.set(p.ingredientId, (stockByIng.get(p.ingredientId) ?? 0) + p.quantity)

  // ingredientes críticos (validade efetiva ≤3 dias ou já expirados) e o seu valor em risco
  const criticalByName = new Map<string, number>() // name -> atRiskValue
  const criticalNames = new Set<string>()
  for (const a of alerts.alerts) {
    if (a.level !== 'ok') {
      criticalByName.set(a.name, (criticalByName.get(a.name) ?? 0) + a.atRiskValue)
      if (a.effectiveDays !== null && a.effectiveDays <= 3) criticalNames.add(a.name)
    }
  }

  // ingredientes em stock usados por receitas imediatas → poupança potencial
  const usedInImmediate = new Set<string>()

  const all: { r: (typeof recipes)[number]; dto: RecipeIntelDTO }[] = []
  for (const r of recipes) {
    let have = 0
    const missing: RecipeIntelDTO['missing'] = []
    let missingCost = 0
    let totalValue = 0
    const expiringUsed: string[] = []
    for (const ri of r.ingredients) {
      const stock = stockByIng.get(ri.ingredientId) ?? 0
      const price = priceMap.get(ri.ingredientId)?.avgPrice ?? 0
      totalValue += price * ri.quantity
      if (stock + 0.001 >= ri.quantity) {
        have++
        usedInImmediate.add(ri.ingredientId)
        if (criticalNames.has(ri.ingredient.name)) expiringUsed.push(ri.ingredient.name)
      } else {
        const qty = round2(ri.quantity - stock)
        missing.push({ ingredientId: ri.ingredientId, name: ri.ingredient.name, qty, unit: ri.unit, price })
        missingCost += qty * price
      }
    }
    const availabilityPct = r.ingredients.length > 0 ? Math.round((have / r.ingredients.length) * 100) : 0
    const wasteAvoided = round2(expiringUsed.reduce((a, n) => a + (criticalByName.get(n) ?? 0), 0))
    all.push({
      r,
      dto: {
        recipeId: r.id,
        name: r.name,
        timeMinutes: r.timeMinutes,
        calories: r.calories,
        availabilityPct,
        ingredients: r.ingredients.map((ri) => ({ name: ri.ingredient.name, qty: round2(ri.quantity), unit: ri.unit })),
        missing,
        missingCost: round2(missingCost),
        expiringUsed,
        wasteAvoided,
        totalValue: round2(totalValue),
      },
    })
  }

  const immediate = all.filter((x) => x.dto.availabilityPct >= 100).map((x) => x.dto)
  const partial = all
    .filter((x) => x.dto.availabilityPct >= 40 && x.dto.availabilityPct < 100)
    .sort((a, b) => b.availabilityPct - a.availabilityPct || a.missingCost - b.missingCost)
    .map((x) => x.dto)

  const expiryPriority = [...immediate, ...partial]
    .filter((x) => x.expiringUsed.length > 0)
    .sort((a, b) => b.wasteAvoided - a.wasteAvoided)

  // Poupança potencial: valor dos ingredientes em stock usados por receitas executáveis
  let potentialSavings = 0
  for (const p of pantry) {
    if (usedInImmediate.has(p.ingredientId)) {
      potentialSavings += (priceMap.get(p.ingredientId)?.avgPrice ?? 0) * p.quantity
    }
  }

  return {
    immediate: immediate.slice(0, 12),
    partial: partial.slice(0, 12),
    expiryPriority: expiryPriority.slice(0, 8),
    potentialSavings: round2(potentialSavings),
    wasteAvoidedTotal: round2(expiryPriority.reduce((a, x) => a + x.wasteAvoided, 0)),
    immediateCount: immediate.length,
    partialCount: partial.length,
  }
}

// ---------- Motor Financeiro (secções 9, 13) ----------

export interface FinanceDTO {
  weeklyActual: number
  monthlyActual: number
  forecasts: { days: number; amount: number }[]
  inflationPct: number // evolução de preços da despesa alimentar
  promoSavings6m: number
  cumulativeSavings: number
  wasteImpactMonth: number
  wasteImpactAnnual: number
  spendHistory: { label: string; spent: number; saved: number }[]
}

export async function computeFinance(householdId: string, monthlySpendValue: number, wasteValueMonth: number): Promise<FinanceDTO> {
  const records = await db.savingsRecord.findMany({
    where: { householdId },
    orderBy: [{ year: 'asc' }, { month: 'asc' }],
  })

  // Gasto real: usa o histórico de poupança se existir; caso contrário, o valor do consumo
  const monthlyActual = records.length > 0 ? records[records.length - 1].totalSpent : monthlySpendValue
  const weeklyActual = round2((monthlyActual / 30) * 7)
  const dailySpend = monthlyActual / 30

  // Inflação da despesa alimentar: variação entre os dois últimos meses registados
  let inflationPct = 0
  if (records.length >= 2) {
    const last = records[records.length - 1].totalSpent
    const prev = records[records.length - 2].totalSpent
    if (prev > 0) inflationPct = round1(((last - prev) / prev) * 100)
  }

  const promoSavings6m = round2(records.slice(-6).reduce((a, r) => a + r.totalSaved, 0))
  const cumulativeSavings = round2(records.reduce((a, r) => a + r.totalSaved, 0))

  const spendHistory = records.slice(-6).map((r) => ({
    label: `${String(r.month).padStart(2, '0')}/${String(r.year).slice(2)}`,
    spent: round2(r.totalSpent),
    saved: round2(r.totalSaved),
  }))

  return {
    weeklyActual: weeklyActual,
    monthlyActual: round2(monthlyActual),
    forecasts: [
      { days: 7, amount: round2(dailySpend * 7) },
      { days: 30, amount: round2(dailySpend * 30) },
      { days: 90, amount: round2(dailySpend * 90) },
      { days: 365, amount: round2(dailySpend * 365) },
    ],
    inflationPct,
    promoSavings6m,
    cumulativeSavings,
    wasteImpactMonth: wasteValueMonth,
    wasteImpactAnnual: round2(wasteValueMonth * 12),
    spendHistory,
  }
}

// ---------- Modelos Preditivos — séries por horizonte (secção 13) ----------

export interface ForecastSeriesDTO {
  consumo: { days: number; value: number }[]
  reposicao: { days: number; value: number }[]
  despesa: { days: number; value: number }[]
  desperdicio: { days: number; value: number }[]
}

const HORIZONS = [7, 30, 90, 365] as const

/**
 * 4 famílias de forecast (consumo / reposição / despesa / desperdício) nos
 * horizontes 7 / 30 / 90 / 365 dias, em valor €. Modelos heurísticos com base
 * nas taxas diárias aprendidas (Feature Store pronta para substituição por ML).
 */
export function computeForecastSeries(
  dailyConsumedValue: number,
  dailyRestockValue: number,
  dailySpendValue: number,
  dailyWasteValue: number,
): ForecastSeriesDTO {
  const series = (daily: number) =>
    HORIZONS.map((days) => ({ days, value: round2(daily * days) }))
  return {
    consumo: series(dailyConsumedValue),
    reposicao: series(dailyRestockValue),
    despesa: series(dailySpendValue),
    desperdicio: series(dailyWasteValue),
  }
}

// ---------- Índices Executivos (secção 14) ----------

export interface ExecutiveIndicesDTO {
  efficiency: number // Índice de Eficiência Alimentar 0-100
  sustainability: number // Índice de Sustentabilidade Alimentar 0-100
  waste: number // Índice de Desperdício 0-100 (mais alto = pior)
}

function clamp100(n: number): number {
  return Math.max(0, Math.min(100, Math.round(n)))
}

// ---------- Agregador principal ----------

export interface HomeIntelligenceDTO {
  generatedAt: string
  householdName: string
  residents: number
  inventory: {
    productCount: number
    stockValue: number
    coverageDays: number // dias de cobertura alimentar
    expiringCount: number
  }
  expiry: {
    alerts: ExpiryAlertDTO[]
    criticalCount: number
    atRiskValue: number
  }
  consumptionProfile: ConsumptionProfileDTO
  replenishment: StockoutPredictionDTO[]
  recipes: {
    immediate: RecipeIntelDTO[]
    partial: RecipeIntelDTO[]
    expiryPriority: RecipeIntelDTO[]
    potentialSavings: number
    wasteAvoidedTotal: number
    immediateCount: number
    partialCount: number
  }
  finance: FinanceDTO
  forecastSeries: ForecastSeriesDTO
  priceEvolution: PriceEvolutionRowDTO[]
  indices: ExecutiveIndicesDTO
}

export async function computeHomeIntelligence(householdId: string): Promise<HomeIntelligenceDTO | null> {
  const household = await db.household.findUnique({
    where: { id: householdId },
    include: { residents: { select: { id: true } } },
  })
  if (!household) return null

  const [pantry, ingredients, profile] = await Promise.all([
    db.pantryItem.findMany({ where: { householdId }, include: { ingredient: true } }),
    db.ingredient.findMany({ select: { id: true } }),
    computeConsumptionProfile(householdId, household.residents.length),
  ])

  const priceMap = await getAvgPriceMap(ingredients.map((i) => i.id))

  const [expiry, replenishment, recipeIntel] = await Promise.all([
    computeExpiryAlerts(householdId, priceMap),
    computeReplenishment(householdId, priceMap),
    computeRecipeIntel(householdId, priceMap),
  ])

  const finance = await computeFinance(householdId, profile.monthlySpendValue, profile.wastedValueMonth)

  // Valor do stock atual
  let stockValue = 0
  for (const p of pantry) stockValue += (priceMap.get(p.ingredientId)?.avgPrice ?? 0) * p.quantity
  stockValue = round2(stockValue)

  // Dias de cobertura alimentar: valor do stock / gasto diário médio
  const dailySpendValue = finance.monthlyActual / 30
  const coverageDays = dailySpendValue > 0 ? Math.max(0, Math.round(stockValue / dailySpendValue)) : 0

  // Séries preditivas (secção 13): valor diário aprendido por família
  const dailyConsumedValue = profile.monthlySpendValue / 30
  const dailyRestockValue =
    replenishment.reduce((a, p) => a + p.suggestedQuantity * p.avgPrice, 0) / 7
  const dailyWasteValue = profile.wastedValueMonth / 30
  const forecastSeries = computeForecastSeries(
    dailyConsumedValue,
    dailyRestockValue,
    dailySpendValue,
    dailyWasteValue,
  )

  // Evolução real de preços dos produtos em stock (top subidas)
  const priceEvolution = await computePriceEvolution(householdId, 5)

  const wasteRate = profile.wasteRatePct
  const recipeRatio = recipeIntel.immediateCount + recipeIntel.partialCount > 0
    ? recipeIntel.immediateCount / (recipeIntel.immediateCount + recipeIntel.partialCount)
    : 0
  const coverageScore = coverageDays >= 4 && coverageDays <= 21 ? 100 : coverageDays < 4 ? (coverageDays / 4) * 100 : Math.max(0, 100 - (coverageDays - 21) * 6)
  const efficiency = clamp100(0.4 * recipeRatio * 100 + 0.3 * coverageScore + 0.3 * (100 - Math.min(100, wasteRate * 2.5)))
  const atRiskShare = stockValue > 0 ? (expiry.atRiskValue / stockValue) * 100 : 0
  const sustainability = clamp100(100 - Math.min(60, wasteRate * 2) - Math.min(40, atRiskShare * 1.5))
  const wasteIndex = clamp100(Math.min(100, wasteRate * 1.8 + atRiskShare * 1.2))

  return {
    generatedAt: new Date().toISOString(),
    householdName: household.name,
    residents: household.residents.length,
    inventory: {
      productCount: pantry.length,
      stockValue,
      coverageDays,
      expiringCount: expiry.alerts.filter((a) => a.officialDays !== null && a.officialDays <= 7).length,
    },
    expiry,
    consumptionProfile: profile,
    replenishment: replenishment.slice(0, 12),
    recipes: recipeIntel,
    finance,
    forecastSeries,
    priceEvolution,
    indices: { efficiency, sustainability, waste: wasteIndex },
  }
}

// ---------- Plano de Compra por Receita (secção 10) ----------

export interface RecipePurchasePlanDTO {
  ok: boolean
  reason?: string
  recipe: { id: string; name: string; timeMinutes: number }
  available: { ingredientId: string; name: string; qty: number; unit: string }[]
  missing: { ingredientId: string; name: string; qty: number; unit: string; avgPrice: number; lineTotal: number }[]
  totalCost: number
  preferredMarket: { marketId: string; name: string; total: number; coveragePct: number } | null
  markets: { marketId: string; name: string; total: number; coveragePct: number }[]
}

export async function buildRecipePurchasePlan(householdId: string, recipeId: string): Promise<RecipePurchasePlanDTO> {
  const recipe = await db.recipe.findUnique({
    where: { id: recipeId },
    include: { ingredients: { include: { ingredient: true } } },
  })
  if (!recipe) return { ok: false, reason: 'Receita não encontrada', recipe: { id: recipeId, name: '?', timeMinutes: 0 }, available: [], missing: [], totalCost: 0, preferredMarket: null, markets: [] }

  const [pantry, prefs] = await Promise.all([
    db.pantryItem.findMany({ where: { householdId } }),
    db.userPreferences.findUnique({ where: { householdId }, include: { preferredMarket: { select: { id: true, name: true } } } }),
  ])

  const stockByIng = new Map<string, number>()
  for (const p of pantry) stockByIng.set(p.ingredientId, (stockByIng.get(p.ingredientId) ?? 0) + p.quantity)

  const ingredientIds = recipe.ingredients.map((ri) => ri.ingredientId)
  const priceMap = await getAvgPriceMap(ingredientIds)

  const available: RecipePurchasePlanDTO['available'] = []
  const missing: RecipePurchasePlanDTO['missing'] = []
  let totalCost = 0
  for (const ri of recipe.ingredients) {
    const stock = stockByIng.get(ri.ingredientId) ?? 0
    if (stock + 0.001 >= ri.quantity) {
      available.push({ ingredientId: ri.ingredientId, name: ri.ingredient.name, qty: round2(ri.quantity), unit: ri.unit })
    } else {
      const qty = round2(ri.quantity - stock)
      const avgPrice = priceMap.get(ri.ingredientId)?.avgPrice ?? 0
      const lineTotal = round2(qty * avgPrice)
      totalCost += lineTotal
      missing.push({ ingredientId: ri.ingredientId, name: ri.ingredient.name, qty, unit: ri.unit, avgPrice, lineTotal })
    }
  }
  totalCost = round2(totalCost)

  // Supermercado preferencial para os ingredientes em falta
  const priceRows = missing.length > 0
    ? await db.price.findMany({
        where: { ingredientId: { in: missing.map((m) => m.ingredientId) } },
        include: { supermarket: { select: { id: true, name: true } } },
      })
    : []

  const perMarket = new Map<string, { name: string; total: number; covered: number }>()
  for (const row of priceRows) {
    const cur = perMarket.get(row.supermarket.id) ?? { name: row.supermarket.name, total: 0, covered: 0 }
    cur.total += effectivePrice(row)
    cur.covered += 1
    perMarket.set(row.supermarket.id, cur)
  }

  const markets = [...perMarket.entries()]
    .map(([marketId, m]) => ({
      marketId,
      name: m.name,
      total: round2(m.total),
      coveragePct: missing.length > 0 ? Math.round((m.covered / missing.length) * 100) : 0,
    }))
    .filter((m) => m.coveragePct >= 60)
    .sort((a, b) => a.total - b.total)

  const preferredMarket = markets[0] ?? null

  return {
    ok: true,
    recipe: { id: recipe.id, name: recipe.name, timeMinutes: recipe.timeMinutes },
    available,
    missing,
    totalCost,
    preferredMarket,
    markets: markets.slice(0, 4),
  }
}

// ---------- Contexto compacto para o Assistente IA (secção 12) ----------

export async function buildAssistantContext(householdId: string): Promise<string> {
  try {
    const hi = await computeHomeIntelligence(householdId)
    if (!hi) return ''
    const topExpiry = hi.expiry.alerts
      .filter((a) => a.level !== 'ok')
      .slice(0, 8)
      .map((a) => `- ${a.name}: ${a.quantity} ${a.unit}, validade efetiva ${a.effectiveDays ?? '?'} dias${a.atRiskValue > 0 ? `, risco de desperdício ${a.atRiskQty} ${a.unit} (~${a.atRiskValue}€)` : ''}`)
      .join('\n')
    const topRupture = hi.replenishment
      .filter((p) => p.level !== 'ok')
      .slice(0, 6)
      .map((p) => `- ${p.name}: rutura prevista em ${p.daysToStockout} dias (${new Date(p.stockoutDate).toLocaleDateString('pt-PT')})`)
      .join('\n')
    const stock = hi.inventory
    const finance = hi.finance
    const topPriceRise = hi.priceEvolution
      .slice(0, 3)
      .map((p) => `- ${p.name}: ${p.firstPrice}€ → ${p.lastPrice}€ (${p.deltaPct > 0 ? '+' : ''}${p.deltaPct}%)`)
      .join('\n')
    const waste6m = hi.consumptionProfile.wasteHistory6m
      .map((w) => `${w.label}: ${w.value}€`)
      .join(' | ')
    const waste6mTotal = round2(hi.consumptionProfile.wasteHistory6m.reduce((a, w) => a + w.value, 0))
    const topPurchases = hi.consumptionProfile.purchaseHabits
      .slice(0, 4)
      .map((p) => `- ${p.name}: ~${p.timesPerMonth}×/mês, gasto médio ${p.avgSpend}€/mês`)
      .join('\n')
    return `
INTELIGÊNCIA PREDITIVA (calculada agora pelo motor MercaTool):
- Stock: ${stock.productCount} produtos, valor ${stock.stockValue}€, cobertura ${stock.coverageDays} dias
- Índices: Eficiência ${hi.indices.efficiency}/100, Sustentabilidade ${hi.indices.sustainability}/100, Desperdício ${hi.indices.waste}/100
- Receitas imediatas: ${hi.recipes.immediateCount} | Parciais: ${hi.recipes.partialCount} | Poupança potencial: ${hi.recipes.potentialSavings}€ | Desperdício evitado: ${hi.recipes.wasteAvoidedTotal}€
- Previsão de gasto: ${finance.forecasts.find((f) => f.days === 7)?.amount}€/semana, ${finance.forecasts.find((f) => f.days === 30)?.amount}€/mês, ${finance.forecasts.find((f) => f.days === 365)?.amount}€/ano | Inflação alimentar: ${finance.inflationPct}%
- Desperdício: taxa ${hi.consumptionProfile.wasteRatePct}% (~${finance.wasteImpactMonth}€/mês, ${finance.wasteImpactAnnual}€/ano)
- Desperdício últimos 6 meses (total ${waste6mTotal}€): ${waste6m || 'sem dados'}
- Poupança acumulada com promoções: ${finance.cumulativeSavings}€
PRODUTOS COM RISCO DE EXPIRAR/RUTURA:
${topExpiry || '- nenhum alerta crítico'}
${topRupture ? `RUTURA PREVISTA:\n${topRupture}` : ''}
${topPriceRise ? `SUBIDAS DE PREÇO MAIORES (histórico real):\n${topPriceRise}` : ''}
${topPurchases ? `HÁBITOS DE COMPRA:\n${topPurchases}` : ''}
RECEITAS POR VALIDADE (usar primeiro): ${hi.recipes.expiryPriority.slice(0, 4).map((r) => `${r.name} (evita ${r.wasteAvoided}€)`).join('; ') || 'não aplicável'}`.trim()
  } catch {
    return ''
  }
}

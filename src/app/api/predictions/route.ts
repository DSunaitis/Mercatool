// GET /api/predictions — Previsão de Consumo (motor IA)
// Dado que existem pelo menos 30 dias de histórico
// Quando a IA calcula previsões
// Então é estimada a data de reposição necessária
import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { llm } from '@/lib/ai'
import { formatQty } from '@/lib/api'
import { getPortalSettings } from '@/lib/settings'
import { computeForecastSeries, computePriceEvolution } from '@/lib/home-intelligence'

const REQUIRED_HISTORY_DAYS = 30

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url)
    const householdId = searchParams.get('householdId')
    if (!householdId) return NextResponse.json({ error: 'householdId obrigatório' }, { status: 400 })

    // Gate de inteligência: previsões podem ser desativadas pelo admin
    if (!(await getPortalSettings()).predictionsEnabled) {
      return NextResponse.json(
        { error: 'As previsões de consumo estão temporariamente desativadas pelo administrador.', code: 'AI_DISABLED' },
        { status: 403 },
      )
    }

    const household = await db.household.findUnique({
      where: { id: householdId },
      include: { user: true },
    })
    if (!household) return NextResponse.json({ error: 'Agregado não encontrado' }, { status: 404 })

    const [logs, pantry] = await Promise.all([
      db.consumptionLog.findMany({
        where: { householdId, type: 'consumo' },
        orderBy: { createdAt: 'asc' },
      }),
      db.pantryItem.findMany({
        where: { householdId },
        include: { ingredient: { include: { category: true } } },
      }),
    ])

    if (logs.length === 0) {
      return NextResponse.json({
        status: 'insuficiente',
        daysOfHistory: 0,
        requiredDays: REQUIRED_HISTORY_DAYS,
      })
    }

    const firstLog = logs[0].createdAt
    const daysOfHistory = Math.max(1, Math.ceil((Date.now() - firstLog.getTime()) / 86_400_000))
    if (daysOfHistory < REQUIRED_HISTORY_DAYS) {
      return NextResponse.json({
        status: 'insuficiente',
        daysOfHistory,
        requiredDays: REQUIRED_HISTORY_DAYS,
      })
    }

    // Taxa de consumo por ingrediente nos últimos 30 dias
    const since30 = Date.now() - 30 * 86_400_000
    const totals = new Map<string, { qty: number; unit: string; name: string }>()
    for (const log of logs) {
      if (log.createdAt.getTime() < since30) continue
      const cur = totals.get(log.ingredientName) ?? { qty: 0, unit: log.unit, name: log.ingredientName }
      cur.qty += log.quantity
      totals.set(log.ingredientName, cur)
    }

    // Stock atual por nome de ingrediente
    const stockByName = new Map<string, { id: string; qty: number; unit: string }>()
    for (const p of pantry) {
      const cur = stockByName.get(p.ingredient.name)
      if (cur) cur.qty += p.quantity
      else stockByName.set(p.ingredient.name, { id: p.ingredient.id, qty: p.quantity, unit: p.unit })
    }

    const predictions = []
    for (const [, t] of totals) {
      const perDay = t.qty / 30
      if (perDay <= 0) continue
      const stock = stockByName.get(t.name)
      const currentStock = stock?.qty ?? 0
      const daysLeft = Math.floor(currentStock / perDay)
      const restockDate = new Date(Date.now() + daysLeft * 86_400_000)
      const suggestedQuantity = Math.max(perDay * 14, 1) // reabastecer 2 semanas
      predictions.push({
        ingredientId: stock?.id ?? null,
        ingredientName: t.name,
        unit: t.unit,
        currentStock: Math.round(currentStock * 100) / 100,
        perWeek: Math.round(perDay * 7 * 100) / 100,
        daysLeft,
        restockDate: restockDate.toISOString(),
        suggestedQuantity: Math.round(suggestedQuantity * 100) / 100,
        level: daysLeft <= 3 ? 'urgente' : daysLeft <= 7 ? 'atencao' : 'ok',
      })
    }

    predictions.sort((a, b) => a.daysLeft - b.daysLeft)
    const top = predictions.slice(0, 8)

    // Modelos Preditivos (secção 13): séries em valor € aprendidas dos últimos 30 dias
    const since30d = new Date(Date.now() - 30 * 86400000)
    const [recentLogs, allIngredients] = await Promise.all([
      db.consumptionLog.findMany({ where: { householdId, createdAt: { gte: since30d } } }),
      db.ingredient.findMany({ select: { id: true, name: true, prices: true } }),
    ])
    const avgPriceByName = new Map<string, number>()
    for (const ing of allIngredients) {
      if (ing.prices.length === 0) continue
      const effs = ing.prices.map((p) => (p.promoPrice != null && p.promoPrice > 0 && p.promoPrice < p.price ? p.promoPrice : p.price))
      avgPriceByName.set(ing.name, effs.reduce((a, b) => a + b, 0) / effs.length)
    }
    let consumedValue30 = 0
    let wasteValue30 = 0
    for (const log of recentLogs) {
      const value = (avgPriceByName.get(log.ingredientName) ?? 0) * log.quantity
      if (log.type === 'desperdicio') wasteValue30 += value
      else consumedValue30 += value
    }
    const dailyConsumed = consumedValue30 / 30
    const dailyWaste = wasteValue30 / 30
    const dailyRestock = top.reduce((a, p) => a + p.suggestedQuantity, 0) > 0
      ? top.reduce((a, p) => {
          const price = avgPriceByName.get(p.ingredientName) ?? 0
          return a + price * p.suggestedQuantity
        }, 0) / 14
      : 0
    const dailySpend = dailyConsumed + dailyWaste
    const forecastSeries = computeForecastSeries(dailyConsumed, dailyRestock, dailySpend, dailyWaste)
    const priceEvolution = await computePriceEvolution(householdId, 5)

    // Resumo interpretado pela IA (não bloqueante)
    let insight: string | null = null
    try {
      const summary = top
        .map(
          (p) =>
            `${p.ingredientName}: ${formatQty(p.currentStock)} ${p.unit} em stock, consumo ~${formatQty(p.perWeek)}/semana, repor em ${p.daysLeft} dias.`,
        )
        .join(' | ')
      insight = await llm([
        {
          role: 'user',
          content: `És o assistente MercaTool de uma casa em Portugal. Com base nas previsões de reposição dos próximos 14 dias, escreve 2 frases curtas (máximo 40 palavras) em português de Portugal com o resumo prático: o que corre mais risco de esgotar primeiro e a recomendação principal. Sem listas, sem markdown.\nPrevisões: ${summary}`,
        },
      ])
    } catch {
      insight = null
    }

    return NextResponse.json({
      status: 'ok',
      daysOfHistory,
      requiredDays: REQUIRED_HISTORY_DAYS,
      predictions: top,
      insight,
      forecasts: forecastSeries,
      priceEvolution,
    })
  } catch (e) {
    console.error('[predictions]', e)
    return NextResponse.json({ error: 'Erro ao calcular previsões' }, { status: 500 })
  }
}

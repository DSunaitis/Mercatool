// FASE 2.3 — Lista de Compras da Semana (agregação de planos de refeição + stock mínimo)
import { db } from '@/lib/db'
import type { WeeklyListDTO, WeeklyItemDTO } from '@/lib/types'

// ---------- Semana ISO ----------
export function isoWeek(date: Date): { week: number; year: number } {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()))
  const dayNum = d.getUTCDay() || 7
  d.setUTCDate(d.getUTCDate() + 4 - dayNum)
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1))
  const week = Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7)
  return { week, year: d.getUTCFullYear() }
}

export function startOfIsoWeek(date: Date): Date {
  const d = new Date(date)
  d.setHours(0, 0, 0, 0)
  const day = d.getDay()
  const diff = day === 0 ? -6 : 1 - day
  d.setDate(d.getDate() + diff)
  return d
}

// ---------- Agregação das necessidades semanais ----------
const REASON_PRIORITY: Record<string, number> = {
  'Stock abaixo do mínimo': 3,
  'Plano da semana': 2,
}

function roundQty(q: number, unit: string): number {
  if (unit === 'un') return Math.max(1, Math.ceil(q))
  return Math.max(0.05, Math.round(q * 100) / 100)
}

async function aggregateWeeklyNeeds(
  householdId: string,
): Promise<Map<string, { quantity: number; unit: string; reason: string }>> {
  const weekStart = startOfIsoWeek(new Date())
  const [pantry, plans] = await Promise.all([
    db.pantryItem.findMany({ where: { householdId }, include: { ingredient: true } }),
    db.mealPlan.findMany({
      where: {
        householdId,
        date: { gte: weekStart, lt: new Date(weekStart.getTime() + 7 * 86400000) },
      },
      include: {
        meals: {
          include: { recipe: { include: { ingredients: { include: { ingredient: true } } } } },
        },
      },
    }),
  ])

  const pantryMap = new Map<string, number>()
  for (const p of pantry) {
    pantryMap.set(p.ingredientId, (pantryMap.get(p.ingredientId) ?? 0) + p.quantity)
  }

  // candidatos: ingredientId -> { qty bruto, unit, contribuições }
  const cand = new Map<
    string,
    { planQty: number; lowStockQty: number; unit: string }
  >()

  const ensure = (ing: { id: string; unit: string }) => {
    let c = cand.get(ing.id)
    if (!c) {
      c = { planQty: 0, lowStockQty: 0, unit: ing.unit }
      cand.set(ing.id, c)
    }
    return c
  }

  // 1) Plano de refeições da semana (segunda a domingo)
  for (const plan of plans) {
    for (const meal of plan.meals) {
      for (const ri of meal.recipe.ingredients) {
        ensure(ri.ingredient).planQty += ri.quantity
      }
    }
  }

  // 2) Stock abaixo do mínimo
  for (const p of pantry) {
    if (p.quantity <= p.minQuantity) {
      const buy = Math.max(2 * p.minQuantity - p.quantity, p.minQuantity || 1)
      ensure(p.ingredient).lowStockQty += buy
    }
  }

  // 3) Necessidade líquida = (plano + reposição) − stock
  const result = new Map<string, { quantity: number; unit: string; reason: string }>()
  for (const [ingId, c] of cand) {
    const total = c.planQty + c.lowStockQty
    const net = total - (pantryMap.get(ingId) ?? 0)
    if (net <= 0.04) continue
    const reason =
      c.lowStockQty > 0 && c.lowStockQty >= net
        ? 'Stock abaixo do mínimo'
        : c.planQty > 0 && c.planQty >= net
          ? 'Plano da semana'
          : c.lowStockQty > 0
            ? 'Stock abaixo do mínimo'
            : 'Plano da semana'
    result.set(ingId, { quantity: roundQty(net, c.unit), unit: c.unit, reason })
  }
  return result
}

// ---------- Lista semanal (get-or-create + regeneração) ----------
const WEEK_INCLUDE = {
  items: { include: { ingredient: { include: { category: true } } } },
} as const

async function createItems(listId: string, householdId: string, replaceUnchecked: boolean) {
  if (replaceUnchecked) {
    await db.shoppingItem.deleteMany({ where: { listId, checked: false } })
  }
  const existing = await db.shoppingItem.findMany({ where: { listId } })
  const existingIds = new Set(existing.map((i) => i.ingredientId))
  const needs = await aggregateWeeklyNeeds(householdId)
  for (const [ingId, c] of needs) {
    if (existingIds.has(ingId)) continue
    await db.shoppingItem.create({
      data: { listId, ingredientId: ingId, quantity: c.quantity, unit: c.unit, reason: c.reason },
    })
  }
}

export async function getOrCreateWeeklyList(householdId: string) {
  const { week, year } = isoWeek(new Date())
  let list = await db.shoppingList.findFirst({
    where: { householdId, weekNumber: week, year },
    include: WEEK_INCLUDE,
  })
  if (!list) {
    list = await db.shoppingList.create({
      data: { householdId, weekNumber: week, year, status: 'semanal' },
      include: WEEK_INCLUDE,
    })
    await createItems(list.id, householdId, false)
    list = await db.shoppingList.findUniqueOrThrow({
      where: { id: list.id },
      include: WEEK_INCLUDE,
    })
  }
  return list
}

export async function regenerateWeeklyList(householdId: string) {
  const list = await getOrCreateWeeklyList(householdId)
  await createItems(list.id, householdId, true)
  return db.shoppingList.findUniqueOrThrow({
    where: { id: list.id },
    include: WEEK_INCLUDE,
  })
}

// ---------- Serialização com preços ----------
export function effectivePrice(p: { price: number; promoPrice: number | null }): number {
  return p.promoPrice != null && p.promoPrice < p.price ? p.promoPrice : p.price
}

export async function serializeWeeklyList(list: {
  id: string
  weekNumber: number | null
  year: number | null
  marketId: string | null
  items: {
    id: string
    quantity: number
    unit: string
    reason: string
    checked: boolean
    ingredientId: string
    ingredient: { id: string; name: string; unit: string }
  }[]
}): Promise<WeeklyListDTO> {
  const ids = [...new Set(list.items.map((i) => i.ingredientId))]
  const priceRows = ids.length
    ? await db.price.findMany({
        where: { ingredientId: { in: ids } },
        include: { supermarket: { select: { id: true, name: true } } },
      })
    : []
  const pricesByIng = new Map<string, typeof priceRows>()
  for (const p of priceRows) {
    const arr = pricesByIng.get(p.ingredientId) ?? []
    arr.push(p)
    pricesByIng.set(p.ingredientId, arr)
  }

  const marketId = list.marketId
  const items: WeeklyItemDTO[] = list.items.map((i) => {
    const rows = (pricesByIng.get(i.ingredientId) ?? []).slice().sort(
      (a, b) => effectivePrice(a) - effectivePrice(b),
    )
    const best = rows[0] ?? null
    const atMarket = marketId ? rows.find((r) => r.supermarket.id === marketId) : undefined
    const unitPrice = atMarket
      ? effectivePrice(atMarket)
      : best
        ? effectivePrice(best)
        : null
    const priceSource: WeeklyItemDTO['priceSource'] = atMarket
      ? 'mercado'
      : best
        ? 'melhor'
        : 'nenhum'
    return {
      id: i.id,
      quantity: i.quantity,
      unit: i.unit,
      reason: i.reason,
      checked: i.checked,
      ingredient: { id: i.ingredient.id, name: i.ingredient.name, unit: i.ingredient.unit },
      unitPrice,
      lineTotal: unitPrice != null ? Math.round(unitPrice * i.quantity * 100) / 100 : null,
      priceSource,
      bestPrice: best
        ? { supermarketId: best.supermarket.id, supermarket: best.supermarket.name, price: effectivePrice(best) }
        : null,
    }
  })

  const priced = items.filter((i) => i.lineTotal != null)
  const estimatedTotal = Math.round(priced.reduce((a, i) => a + (i.lineTotal ?? 0), 0) * 100) / 100
  const bestTotal =
    Math.round(
      items.reduce((a, i) => a + (i.bestPrice ? i.bestPrice.price * i.quantity : 0), 0) * 100,
    ) / 100
  const market = marketId
    ? await db.supermarket.findUnique({ where: { id: marketId }, select: { name: true } })
    : null

  return {
    id: list.id,
    weekNumber: list.weekNumber ?? isoWeek(new Date()).week,
    year: list.year ?? isoWeek(new Date()).year,
    marketId,
    marketName: market?.name ?? null,
    items,
    estimatedTotal,
    bestTotal,
    missingCount: items.filter((i) => i.unitPrice == null).length,
    itemCount: items.length,
  }
}

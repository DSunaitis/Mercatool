// Lógica de negócio central MercaTool AI (apenas servidor)
import { Prisma } from '@prisma/client'
import { db } from '@/lib/db'
import type {
  HouseholdDTO,
  ListMarketTotalDTO,
  MealDTO,
  MealPlanDTO,
  PantryItemDTO,
  RecipeDTO,
  ShoppingItemDTO,
  ShoppingListDTO,
  ShoppingListTotalsDTO,
  StatsDTO,
  UserDTO,
  UserRole,
  ResidentDTO,
} from '@/lib/types'
import { effectivePrice } from '@/lib/weekly'
import { getPurchaseStatsMap } from '@/lib/home-intelligence'

// ---------- Tipos Prisma ----------
export type HouseholdWithResidents = Prisma.HouseholdGetPayload<{ include: { residents: true } }>
export type PantryWithIngredient = Prisma.PantryItemGetPayload<{
  include: { ingredient: { include: { category: true } } }
}>
export type RecipeWithIngredients = Prisma.RecipeGetPayload<{
  include: { ingredients: { include: { ingredient: true } } }
}> & {
  creator?: { handle: string; displayName: string; verified: boolean } | null
}
export type MealWithRecipe = Prisma.MealGetPayload<{
  include: { recipe: { include: { ingredients: { include: { ingredient: true } } } } }
}>
export type ShoppingItemWithIngredient = Prisma.ShoppingItemGetPayload<{
  include: { ingredient: { include: { category: true } } }
}>
export type ShoppingListWithItems = Prisma.ShoppingListGetPayload<{
  include: { items: { include: { ingredient: { include: { category: true } } } } }
}>

// ---------- Helpers ----------
export function startOfToday(): Date {
  const d = new Date()
  d.setHours(0, 0, 0, 0)
  return d
}

export function parseJsonArray(s?: string | null): string[] {
  try {
    const v = JSON.parse(s || '[]')
    return Array.isArray(v) ? v.map(String) : []
  } catch {
    return []
  }
}

// ---------- Serialização ----------
export function serializeUser(u: {
  id: string
  email: string
  name: string | null
  role?: string
  image?: string | null
  provider?: string
}): UserDTO {
  return {
    id: u.id,
    email: u.email,
    name: u.name,
    role: u.role === 'admin' ? 'admin' : 'user',
    image: u.image ?? null,
    provider: u.provider ?? 'email',
  }
}

export function serializeResident(r: {
  id: string
  name: string
  age: number | null
  height: number | null
  weight: number | null
  preferences: string
  restrictions: string
  allergies: string
  bannedFoods: string
  objective?: string | null
}): ResidentDTO {
  return {
    id: r.id,
    name: r.name,
    age: r.age,
    height: r.height,
    weight: r.weight,
    preferences: parseJsonArray(r.preferences),
    restrictions: parseJsonArray(r.restrictions),
    allergies: parseJsonArray(r.allergies),
    bannedFoods: parseJsonArray(r.bannedFoods),
    objective: r.objective ?? null,
  }
}

export function serializeHousehold(h: HouseholdWithResidents): HouseholdDTO {
  return {
    id: h.id,
    name: h.name,
    composition: h.composition,
    objective: h.objective ?? null,
    residents: h.residents.map(serializeResident),
  }
}

export function serializePantryItem(p: PantryWithIngredient): PantryItemDTO {
  return {
    id: p.id,
    quantity: p.quantity,
    unit: p.unit,
    minQuantity: p.minQuantity,
    expirationDate: p.expirationDate ? p.expirationDate.toISOString() : null,
    location: p.location,
    ingredient: {
      id: p.ingredient.id,
      name: p.ingredient.name,
      unit: p.ingredient.unit,
      barcode: p.ingredient.barcode,
      category: p.ingredient.category
        ? { id: p.ingredient.category.id, name: p.ingredient.category.name, icon: p.ingredient.category.icon }
        : null,
    },
  }
}

export function serializeRecipe(r: RecipeWithIngredients): RecipeDTO {
  return {
    id: r.id,
    name: r.name,
    description: r.description,
    steps: parseJsonArray(r.steps),
    mealType: r.mealType,
    timeMinutes: r.timeMinutes,
    calories: r.calories,
    isPremium: r.isPremium,
    source: r.source,
    creatorName: r.creator?.displayName ?? null,
    creatorHandle: r.creator?.handle ?? null,
    creatorVerified: r.creator?.verified ?? false,
    ingredients: r.ingredients.map((ri) => ({
      id: ri.id,
      quantity: ri.quantity,
      unit: ri.unit,
      ingredient: { id: ri.ingredient.id, name: ri.ingredient.name, unit: ri.ingredient.unit },
    })),
  }
}

export function serializeMeal(m: MealWithRecipe, pantryMap?: Map<string, number>): MealDTO {
  const recipe = serializeRecipe(m.recipe)
  const availability =
    pantryMap && recipe.ingredients.length > 0
      ? Math.round(
          (recipe.ingredients.reduce((acc, ri) => {
            const stock = pantryMap.get(ri.ingredient.id) ?? 0
            return acc + Math.min(1, stock > 0 ? stock / Math.max(ri.quantity, 0.0001) : 0)
          }, 0) /
            recipe.ingredients.length) *
            100,
        )
      : 100
  return { id: m.id, mealType: m.mealType, status: m.status, recipe, availability }
}

export function serializeMealPlan(plan: { id: string; date: Date; meals: MealWithRecipe[] }, pantryMap?: Map<string, number>): MealPlanDTO {
  return {
    id: plan.id,
    date: plan.date.toISOString(),
    meals: plan.meals.map((m) => serializeMeal(m, pantryMap)),
  }
}

// ---------- Stock ----------
export async function getPantryMap(householdId: string): Promise<Map<string, number>> {
  const items = await db.pantryItem.findMany({
    where: { householdId },
    select: { ingredientId: true, quantity: true },
  })
  const map = new Map<string, number>()
  for (const i of items) map.set(i.ingredientId, (map.get(i.ingredientId) ?? 0) + i.quantity)
  return map
}

export async function getBannedNames(householdId: string): Promise<string[]> {
  const residents = await db.resident.findMany({ where: { householdId } })
  const banned = new Set<string>()
  for (const r of residents) {
    for (const a of [...parseJsonArray(r.allergies), ...parseJsonArray(r.bannedFoods)]) {
      const t = a.trim().toLowerCase()
      if (t) banned.add(t)
    }
  }
  return [...banned]
}

function isRecipeBlocked(recipe: RecipeWithIngredients, banned: string[]): boolean {
  if (banned.length === 0) return false
  return recipe.ingredients.some((ri) => {
    const name = ri.ingredient.name.toLowerCase()
    return banned.some((b) => name.includes(b) || b.includes(name))
  })
}

/**
 * Acesso a receitas: plataforma participativa — todos os utilizadores
 * registados (user comum e admin) têm acesso a todo o catálogo.
 */
export function canAccessRecipe(_recipe: { source: string; isPremium: boolean }): boolean {
  return true
}

// ---------- Plano de refeições ----------
export const MEAL_TYPES = ['pequeno-almoco', 'almoco', 'jantar'] as const

export async function pickPlanRecipes(
  householdId: string,
  excludeIds: string[],
  mealTypes: string[],
): Promise<{ mealType: string; recipeId: string }[]> {
  const [recipes, banned, pantryMap] = await Promise.all([
    db.recipe.findMany({ include: { ingredients: { include: { ingredient: true } } } }),
    getBannedNames(householdId),
    getPantryMap(householdId),
  ])

  const candidates = recipes.filter((r) => !isRecipeBlocked(r, banned))

  const chosen = new Set(excludeIds)
  const picks: { mealType: string; recipeId: string }[] = []

  for (const mealType of mealTypes) {
    const pool = candidates
      .filter((r) => r.mealType === mealType && !chosen.has(r.id))
      .map((r) => ({ r, availability: availabilityFor(r, pantryMap) }))
      .sort(
        (a, b) =>
          b.availability - a.availability ||
          (a.r.source === 'sistema' ? 1 : 0) - (b.r.source === 'sistema' ? 1 : 0),
      )
    let pick = pool[0]
    if (!pick) {
      // fallback: melhor disponibilidade de qualquer tipo ainda não escolhido
      const fallback = candidates
        .filter((r) => !chosen.has(r.id))
        .map((r) => ({ r, availability: availabilityFor(r, pantryMap) }))
        .sort((a, b) => b.availability - a.availability)
      pick = fallback[0]
    }
    if (pick) {
      chosen.add(pick.r.id)
      picks.push({ mealType, recipeId: pick.r.id })
    }
  }
  return picks
}

export function availabilityFor(recipe: RecipeWithIngredients, pantryMap: Map<string, number>): number {
  if (recipe.ingredients.length === 0) return 100
  const sum = recipe.ingredients.reduce((acc, ri) => {
    const stock = pantryMap.get(ri.ingredientId) ?? 0
    return acc + (stock > 0 ? Math.min(1, stock / Math.max(ri.quantity, 0.0001)) : 0)
  }, 0)
  return Math.round((sum / recipe.ingredients.length) * 100)
}

export async function generateMealPlan(
  householdId: string,
  date: Date = startOfToday(),
  regenerate = false,
): Promise<MealPlanDTO> {
  const household = await db.household.findUnique({
    where: { id: householdId },
    include: { user: true },
  })
  if (!household) throw new Error('Agregado não encontrado')

  let plan = await db.mealPlan.findFirst({
    where: { householdId, date },
    include: { meals: { include: { recipe: { include: { ingredients: { include: { ingredient: true } } } } } } },
  })
  if (!plan) {
    plan = await db.mealPlan.create({
      data: { householdId, date },
      include: { meals: { include: { recipe: { include: { ingredients: { include: { ingredient: true } } } } } } },
    })
  }

  if (regenerate) {
    await db.meal.deleteMany({ where: { mealPlanId: plan.id, status: 'pendente' } })
    plan.meals = plan.meals.filter((m) => m.status !== 'pendente')
  }

  const existingTypes = new Set(plan.meals.map((m) => m.mealType))
  const missingTypes = MEAL_TYPES.filter((t) => !existingTypes.has(t))
  const pantryMap = await getPantryMap(householdId)

  if (missingTypes.length > 0) {
    const picks = await pickPlanRecipes(
      householdId,
      plan.meals.map((m) => m.recipeId),
      missingTypes,
    )
    for (const p of picks) {
      await db.meal.create({
        data: { mealPlanId: plan.id, recipeId: p.recipeId, mealType: p.mealType, status: 'pendente' },
      })
    }
  }

  const fresh = await db.mealPlan.findUnique({
    where: { id: plan.id },
    include: { meals: { include: { recipe: { include: { ingredients: { include: { ingredient: true } } } } } } },
  })
  const mealOrder: Record<string, number> = { 'pequeno-almoco': 0, almoco: 1, jantar: 2, lanche: 3 }
  const meals = (fresh?.meals ?? []).sort(
    (a, b) => (mealOrder[a.mealType] ?? 9) - (mealOrder[b.mealType] ?? 9),
  )
  return serializeMealPlan({ id: plan.id, date: plan.date, meals }, pantryMap)
}

// ---------- Lista de compras ----------
const REASON_PRIORITY: Record<string, number> = {
  'Stock abaixo do mínimo': 3,
  'Plano de refeições': 2,
  'Previsão IA': 1,
}

function roundQty(q: number, unit: string): number {
  if (unit === 'un') return Math.max(1, Math.ceil(q))
  return Math.round(q * 100) / 100
}

export async function generateShoppingList(householdId: string): Promise<ShoppingListDTO> {
  const [pantry, plans, logs, list0] = await Promise.all([
    db.pantryItem.findMany({ where: { householdId }, include: { ingredient: true } }),
    db.mealPlan.findMany({
      where: {
        householdId,
        date: { gte: startOfToday(), lte: new Date(Date.now() + 3 * 86400000) },
      },
      include: { meals: { include: { recipe: { include: { ingredients: { include: { ingredient: true } } } } } } },
    }),
    db.consumptionLog.findMany({
      where: { householdId, createdAt: { gte: new Date(Date.now() - 14 * 86400000) } },
    }),
    (async () => {
      let l = await db.shoppingList.findFirst({ where: { householdId, status: 'ativa' } })
      if (!l) l = await db.shoppingList.create({ data: { householdId, status: 'ativa' } })
      return l
    })(),
  ])

  // Remove itens não verificados da lista ativa (mantém verificados)
  await db.shoppingItem.deleteMany({ where: { listId: list0.id, checked: false } })
  const checkedItems = await db.shoppingItem.findMany({ where: { listId: list0.id, checked: true } })
  const checkedIds = new Set(checkedItems.map((i) => i.ingredientId))

  // candidatos: ingredientId -> { quantity, unit, reason }
  const cand = new Map<string, { quantity: number; unit: string; reason: string }>()

  const addCandidate = (ing: { id: string; unit: string }, q: number, reason: string) => {
    if (q <= 0) return
    const unit = ing.unit
    const rq = roundQty(q, unit)
    const prev = cand.get(ing.id)
    if (!prev) {
      cand.set(ing.id, { quantity: rq, unit, reason })
    } else {
      prev.quantity = Math.max(prev.quantity, rq)
      if ((REASON_PRIORITY[reason] ?? 0) > (REASON_PRIORITY[prev.reason] ?? 0)) prev.reason = reason
    }
  }

  // 1) Stock abaixo do mínimo
  for (const p of pantry) {
    if (p.quantity <= p.minQuantity) {
      const buy = Math.max(2 * p.minQuantity - p.quantity, p.minQuantity || 1)
      addCandidate(p.ingredient, buy, 'Stock abaixo do mínimo')
    }
  }

  // 2) Plano de refeições próximos 3 dias
  const pantryMap = new Map<string, number>()
  for (const p of pantry) pantryMap.set(p.ingredientId, (pantryMap.get(p.ingredientId) ?? 0) + p.quantity)
  const need = new Map<string, { total: number; ing: { id: string; unit: string } }>()
  for (const plan of plans) {
    for (const meal of plan.meals) {
      for (const ri of meal.recipe.ingredients) {
        const cur = need.get(ri.ingredientId)
        if (cur) cur.total += ri.quantity
        else need.set(ri.ingredientId, { total: ri.quantity, ing: ri.ingredient })
      }
    }
  }
  for (const [ingId, { total, ing }] of need) {
    const stock = pantryMap.get(ingId) ?? 0
    const missing = total - stock
    if (missing > 0.05) addCandidate(ing, missing, 'Plano de refeições')
  }

  // 3) Previsão IA com base em hábitos (últimos 14 dias -> média semanal)
  const habitTotals = new Map<string, number>()
  const habitIng = new Map<string, { id: string; unit: string; name: string }>()
  for (const log of logs) {
    habitTotals.set(log.ingredientName, (habitTotals.get(log.ingredientName) ?? 0) + log.quantity)
  }
  const allIngredients = await db.ingredient.findMany()
  for (const ing of allIngredients) {
    const total = habitTotals.get(ing.name)
    if (total !== undefined) habitIng.set(ing.name, { id: ing.id, unit: ing.unit, name: ing.name })
  }
  for (const [, info] of habitIng) {
    if (cand.has(info.id) || checkedIds.has(info.id)) continue
    const perWeek = (habitTotals.get(info.name) ?? 0) / 2
    const stock = pantryMap.get(info.id) ?? 0
    const daily = perWeek / 7
    if (daily > 0 && stock / daily <= 7 && perWeek - stock > 0.3) {
      addCandidate(info, perWeek - stock, 'Previsão IA')
    }
  }

  // 4) Criar itens
  for (const [ingId, c] of cand) {
    if (checkedIds.has(ingId)) continue
    await db.shoppingItem.create({
      data: { listId: list0.id, ingredientId: ingId, quantity: c.quantity, unit: c.unit, reason: c.reason },
    })
  }

  return getActiveShoppingList(householdId) as Promise<ShoppingListDTO>
}

function shoppingBestPriceMap(ingredientIds: string[]) {
  return db.price.findMany({
    where: { ingredientId: { in: ingredientIds } },
    include: { supermarket: true },
  })
}

export async function serializeShoppingList(
  list: ShoppingListWithItems,
  householdId?: string,
): Promise<ShoppingListDTO> {
  const ids = [...new Set(list.items.map((i) => i.ingredientId))]
  const priceRows = ids.length > 0 ? await shoppingBestPriceMap(ids) : []

  // Preço efetivo (promo quando menor) — melhor preço por ingrediente e tabela por mercado
  const bestByIng = new Map<string, { supermarket: string; price: number }>()
  const perIngMarket = new Map<string, Map<string, number>>() // ingredientId -> marketId -> preço efetivo
  const marketsInfo = new Map<string, { name: string; slug: string | null; color: string | null }>()
  for (const p of priceRows) {
    const eff = effectivePrice(p)
    const cur = bestByIng.get(p.ingredientId)
    if (!cur || eff < cur.price) {
      bestByIng.set(p.ingredientId, { supermarket: p.supermarket.name, price: eff })
    }
    if (!marketsInfo.has(p.supermarketId)) {
      marketsInfo.set(p.supermarketId, { name: p.supermarket.name, slug: p.supermarket.slug, color: p.supermarket.color })
    }
    let mm = perIngMarket.get(p.ingredientId)
    if (!mm) {
      mm = new Map()
      perIngMarket.set(p.ingredientId, mm)
    }
    mm.set(p.supermarketId, eff)
  }

  // Preço médio de mercado por ingrediente (coluna "Preço Médio" da secção 8)
  const avgAcc = new Map<string, { sum: number; n: number }>()
  for (const p of priceRows) {
    const eff = effectivePrice(p)
    const cur = avgAcc.get(p.ingredientId) ?? { sum: 0, n: 0 }
    cur.sum += eff
    cur.n += 1
    avgAcc.set(p.ingredientId, cur)
  }
  const avgByIng = new Map<string, number>()
  for (const [ingId, a] of avgAcc) avgByIng.set(ingId, round2(a.sum / a.n))

  // Histórico de compras real: último preço pago por ingrediente
  const purchaseStats = householdId ? await getPurchaseStatsMap(householdId, ids) : new Map()

  const items: ShoppingItemDTO[] = list.items.map((i) => ({
    id: i.id,
    quantity: i.quantity,
    unit: i.unit,
    reason: i.reason,
    checked: i.checked,
    ingredient: {
      id: i.ingredient.id,
      name: i.ingredient.name,
      unit: i.ingredient.unit,
      barcode: i.ingredient.barcode,
      category: i.ingredient.category
        ? { id: i.ingredient.category.id, name: i.ingredient.category.name, icon: i.ingredient.category.icon }
        : null,
    },
    bestPrice: bestByIng.get(i.ingredientId) ?? null,
    avgPrice: avgByIng.get(i.ingredientId) ?? null,
    lastPaidPrice: purchaseStats.get(i.ingredientId)?.paidLast ?? null,
  }))

  const totals = await computeListTotals(list.items, bestByIng, perIngMarket, marketsInfo, householdId)

  // Comparação histórica (secção 8): total da última compra real desta casa
  let lastPurchaseTotal: number | null = null
  let lastPurchaseDate: string | null = null
  let lastPurchaseStore: string | null = null
  if (householdId) {
    const lastPurchase = await db.purchase.findFirst({
      where: { householdId },
      orderBy: { purchasedAt: 'desc' },
      select: { total: true, purchasedAt: true, storeName: true, market: { select: { name: true } } },
    })
    if (lastPurchase) {
      lastPurchaseTotal = round2(lastPurchase.total)
      lastPurchaseDate = lastPurchase.purchasedAt.toISOString()
      lastPurchaseStore = lastPurchase.storeName ?? lastPurchase.market?.name ?? null
    }
  }
  // Total pela coluna "Preço Médio"
  const avgTotal = round2(
    list.items.reduce((a, i) => a + (avgByIng.get(i.ingredientId) ?? 0) * i.quantity, 0),
  )

  return {
    id: list.id,
    status: list.status,
    createdAt: list.createdAt.toISOString(),
    items,
    totals,
    avgTotal,
    lastPurchaseTotal,
    lastPurchaseDate,
    lastPurchaseStore,
  }
}

function round2(n: number): number {
  return Math.round(n * 100) / 100
}

// Totalizador de preço total + comparação nos 3 principais mercados da lista:
// soma os preços por mercado, ordena pelo custo total e destaca o mercado
// com maior vantagem de preço para esta lista.
async function computeListTotals(
  items: { ingredientId: string; quantity: number }[],
  bestByIng: Map<string, { supermarket: string; price: number }>,
  perIngMarket: Map<string, Map<string, number>>,
  marketsInfo: Map<string, { name: string; slug: string | null; color: string | null }>,
  householdId?: string,
): Promise<ShoppingListTotalsDTO | null> {
  const itemCount = items.length
  if (itemCount === 0) return null

  const bestTotal = round2(
    items.reduce((a, i) => {
      const b = bestByIng.get(i.ingredientId)
      return b ? a + b.price * i.quantity : a
    }, 0),
  )
  const pricedItems = items.filter((i) => bestByIng.has(i.ingredientId)).length

  // Total da lista por mercado + cobertura de artigos
  const totalsByMarket = new Map<string, { total: number; covered: number }>()
  for (const i of items) {
    const mm = perIngMarket.get(i.ingredientId)
    if (!mm) continue
    for (const [marketId, eff] of mm) {
      const cur = totalsByMarket.get(marketId) ?? { total: 0, covered: 0 }
      cur.total += eff * i.quantity
      cur.covered += 1
      totalsByMarket.set(marketId, cur)
    }
  }

  const allRows: ListMarketTotalDTO[] = [...totalsByMarket.entries()].map(([marketId, t]) => {
    const info = marketsInfo.get(marketId)
    const coveragePct = Math.round((t.covered / itemCount) * 100)
    return {
      marketId,
      name: info?.name ?? 'Mercado',
      slug: info?.slug ?? null,
      color: info?.color ?? null,
      total: round2(t.total),
      covered: t.covered,
      missing: itemCount - t.covered,
      coveragePct,
      diffFromBest: 0,
      best: false,
    }
  })

  // Ranking: mercados com cobertura >= 50% ordenados pelo custo total;
  // depois os restantes por cobertura. Top 3 = "os 3 principais mercados" da lista.
  const eligible = allRows.filter((r) => r.coveragePct >= 50).sort((a, b) => a.total - b.total)
  const rest = allRows
    .filter((r) => r.coveragePct < 50)
    .sort((a, b) => b.coveragePct - a.coveragePct || a.total - b.total)
  const topMarkets = [...eligible, ...rest].slice(0, 3)
  const bestMarket = topMarkets[0] ?? null
  if (bestMarket) bestMarket.best = true
  for (const r of topMarkets) {
    r.diffFromBest = bestMarket ? round2(r.total - bestMarket.total) : 0
  }
  const top3Avg = topMarkets.length > 0 ? topMarkets.reduce((a, r) => a + r.total, 0) / topMarkets.length : 0
  const savingVsTop3Avg = bestMarket ? round2(top3Avg - bestMarket.total) : 0

  // Total no mercado preferido do agregado (se definido e com preços)
  let preferredTotal: number | null = null
  let preferredMarketName: string | null = null
  if (householdId) {
    const prefs = await db.userPreferences.findUnique({
      where: { householdId },
      include: { preferredMarket: { select: { id: true, name: true } } },
    })
    if (prefs?.preferredMarket) {
      preferredMarketName = prefs.preferredMarket.name
      const t = totalsByMarket.get(prefs.preferredMarket.id)
      preferredTotal = t ? round2(t.total) : null
    }
  }

  return {
    itemCount,
    pricedItems,
    bestTotal,
    preferredTotal,
    preferredMarketName,
    topMarkets,
    savingVsTop3Avg,
  }
}

export async function getActiveShoppingList(householdId: string): Promise<ShoppingListDTO | null> {
  const list = await db.shoppingList.findFirst({
    where: { householdId, status: 'ativa' },
    include: { items: { include: { ingredient: { include: { category: true } } } } },
  })
  if (!list) return null
  return serializeShoppingList(list, householdId)
}

// ---------- Estatísticas ----------
export async function computeStats(householdId: string): Promise<StatsDTO> {
  const since30 = new Date(Date.now() - 30 * 86400000)
  const since28 = new Date(Date.now() - 28 * 86400000)
  const [logs, ingredientsWithPrices, pantry] = await Promise.all([
    db.consumptionLog.findMany({ where: { householdId, createdAt: { gte: since30 } } }),
    db.ingredient.findMany({ include: { prices: true } }),
    db.pantryItem.findMany({ where: { householdId } }),
  ])

  // Consumo mensal por categoria
  const catTotals = new Map<string, { total: number; units: Map<string, number> }>()
  for (const log of logs) {
    const key = log.category ?? 'Outros'
    const cur = catTotals.get(key) ?? { total: 0, units: new Map<string, number>() }
    cur.total += log.quantity
    cur.units.set(log.unit, (cur.units.get(log.unit) ?? 0) + 1)
    catTotals.set(key, cur)
  }
  const grandTotal = [...catTotals.values()].reduce((a, c) => a + c.total, 0) || 1
  const monthlyConsumption = [...catTotals.entries()]
    .map(([category, v]) => {
      let unit = ''
      let maxCount = 0
      for (const [u, c] of v.units) if (c > maxCount) { maxCount = c; unit = u }
      return { category, total: Math.round(v.total * 10) / 10, unit, percent: Math.round((v.total / grandTotal) * 100) }
    })
    .sort((a, b) => b.percent - a.percent)
    .slice(0, 6)

  // Desperdício
  const totalLogs = logs.length || 1
  const wasteLogs = logs.filter((l) => l.type === 'desperdicio').length
  const wastePercent = Math.round((wasteLogs / totalLogs) * 100)

  // Poupança estimada: spread (max-min) por unidade consumida
  const spreadMap = new Map<string, number>()
  for (const ing of ingredientsWithPrices) {
    if (ing.prices.length >= 2) {
      const prices = ing.prices.map((p) => p.price)
      spreadMap.set(ing.name, Math.max(...prices) - Math.min(...prices))
    }
  }
  let savings = 0
  for (const log of logs) {
    if (log.type !== 'consumo') continue
    const spread = spreadMap.get(log.ingredientName) ?? 0
    savings += spread * log.quantity * 0.6 // assume ~60% comprado ao preço mais caro
  }
  savings = Math.round(savings * 10) / 10

  // Top produtos (30 dias)
  const prodTotals = new Map<string, { total: number; unit: string }>()
  for (const log of logs) {
    const cur = prodTotals.get(log.ingredientName) ?? { total: 0, unit: log.unit }
    cur.total += log.quantity
    prodTotals.set(log.ingredientName, cur)
  }
  const topProducts = [...prodTotals.entries()]
    .map(([name, v]) => ({ name, quantity: Math.round(v.total * 10) / 10, unit: v.unit }))
    .sort((a, b) => b.quantity - a.quantity)
    .slice(0, 5)

  // Hábitos semanais (28 dias -> média semanal) + previsão de compra
  const pantryByName = new Map<string, { quantity: number; unit: string }>()
  const ingNameById = new Map(ingredientsWithPrices.map((i) => [i.id, i.name]))
  for (const p of pantry) {
    const name = ingNameById.get(p.ingredientId)
    if (!name) continue
    const cur = pantryByName.get(name) ?? { quantity: 0, unit: p.unit }
    cur.quantity += p.quantity
    pantryByName.set(name, cur)
  }
  const habit28 = new Map<string, number>()
  for (const log of logs) {
    if (log.createdAt < since28) continue
    if (!pantryByName.has(log.ingredientName)) continue
    habit28.set(log.ingredientName, (habit28.get(log.ingredientName) ?? 0) + log.quantity)
  }
  const weeklyHabits = [...habit28.entries()]
    .map(([name, total]) => {
      const perWeek = total / 4
      const stock = pantryByName.get(name)?.quantity ?? 0
      const daily = perWeek / 7
      const nextBuyDays = daily > 0 ? Math.max(0, Math.floor(stock / daily)) : 30
      return { name, quantityPerWeek: Math.round(perWeek * 10) / 10, unit: pantryByName.get(name)?.unit ?? 'un', nextBuyDays }
    })
    .sort((a, b) => b.quantityPerWeek - a.quantityPerWeek)
    .slice(0, 5)

  return { monthlyConsumption, wastePercent, savings, topProducts, weeklyHabits }
}

// ---------- Dashboard ----------
export async function computeDashboard(householdId: string): Promise<{
  productCount: number
  expiringSoon: number
  nextShoppingDays: number
  savings: number
  mealsPlanned: number
  suggestion: RecipeDTO | null
  expiringItems: PantryItemDTO[]
  lowStock: PantryItemDTO[]
  meals: MealDTO[]
}> {
  const [pantry, stats, activeList, plans, todayPlan] = await Promise.all([
    db.pantryItem.findMany({ where: { householdId }, include: { ingredient: { include: { category: true } } } }),
    computeStats(householdId),
    db.shoppingList.findFirst({ where: { householdId, status: 'ativa' }, include: { items: true } }),
    db.mealPlan.findMany({
      where: { householdId, date: { gte: startOfToday(), lte: new Date(Date.now() + 7 * 86400000) } },
      include: { meals: true },
    }),
    db.mealPlan.findFirst({
      where: { householdId, date: startOfToday() },
      include: { meals: { include: { recipe: { include: { ingredients: { include: { ingredient: true } } } } } } },
    }),
  ])

  const expiringItems = pantry
    .filter((p) => p.expirationDate && p.expirationDate.getTime() <= Date.now() + 3 * 86400000)
    .sort((a, b) => (a.expirationDate?.getTime() ?? 0) - (b.expirationDate?.getTime() ?? 0))
    .slice(0, 5)
    .map(serializePantryItem)

  const lowStock = pantry
    .filter((p) => p.quantity <= p.minQuantity)
    .slice(0, 5)
    .map(serializePantryItem)

  const pantryMap = await getPantryMap(householdId)
  const meals = (todayPlan?.meals ?? []).map((m) => serializeMeal(m, pantryMap))

  // Sugestão do dia: melhor receita não planeada hoje
  const [recipes, banned] = await Promise.all([
    db.recipe.findMany({ include: { ingredients: { include: { ingredient: true } } } }),
    getBannedNames(householdId),
  ])
  const usedIds = new Set(meals.map((m) => m.recipe.id))
  const suggestion = recipes
    .filter((r) => !usedIds.has(r.id) && (banned.length === 0 || !isRecipeBlocked(r, banned)))
    .map((r) => ({ r, a: availabilityFor(r, pantryMap) }))
    .sort((x, y) => y.a - x.a)[0]?.r
  const suggestionDTO = suggestion ? serializeRecipe(suggestion) : null

  // Próxima compra: baseado em hábitos
  const habitDays = stats.weeklyHabits.length > 0 ? Math.min(...stats.weeklyHabits.map((h) => h.nextBuyDays)) : 7
  const listHasItems = (activeList?.items.filter((i) => !i.checked).length ?? 0) > 0
  const nextShoppingDays = listHasItems ? Math.max(1, Math.min(habitDays, 4)) : Math.min(habitDays, 7)

  const mealsPlanned = plans.reduce((acc, p) => acc + p.meals.length, 0)

  return {
    productCount: pantry.length,
    expiringSoon: pantry.filter((p) => p.expirationDate && p.expirationDate.getTime() <= Date.now() + 3 * 86400000).length,
    nextShoppingDays,
    savings: stats.savings,
    mealsPlanned,
    suggestion: suggestionDTO,
    expiringItems,
    lowStock,
    meals,
  }
}

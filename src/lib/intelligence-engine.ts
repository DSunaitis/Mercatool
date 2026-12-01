// ============================================================================
// FASE 3.0 — Intelligence Engine (apenas servidor)
// Fundação do ativo de dados: os 4 pilares do posicionamento
// Consumer + Food + Retail Intelligence:
//   1. Event Sourcing parcial   → recordDomainEvent (append-only)
//   2. Household Knowledge Graph → refreshKnowledgeGraph (arestas materializadas)
//   3. 4 Scores (Financial, Food, Sustainability, Resilience) → computeScores
//   4. Feature Store            → refreshFeatures (features materializadas p/ ML)
// Estes pilares alimentam recomendações, segmentação, relatórios premium,
// Data Products, APIs e o futuro Observatório Nacional.
// ============================================================================
import { db } from '@/lib/db'
import type {
  DomainEventDTO,
  EventStreamDTO,
  FeatureStoreDTO,
  GraphDTO,
  ScoreComponentDTO,
  ScoresDTO,
} from '@/lib/types'

const clamp = (v: number, min = 0, max = 100) => Math.max(min, Math.min(max, Math.round(v)))
const round2 = (v: number) => Math.round(v * 100) / 100

// ---------- 1) EVENT SOURCING PARCIAL ----------

export type DomainEventType =
  | 'purchase_registered'
  | 'price_changed'
  | 'recipe_cooked'
  | 'pantry_consumed'
  | 'waste_registered'
  | 'shopping_completed'
  | 'list_generated'

export const DOMAIN_EVENT_LABELS: Record<DomainEventType, string> = {
  purchase_registered: 'Compra registada',
  price_changed: 'Preço alterado',
  recipe_cooked: 'Refeição cozinhada',
  pantry_consumed: 'Consumo de despensa',
  waste_registered: 'Desperdício registado',
  shopping_completed: 'Compra concluída',
  list_generated: 'Lista gerada',
}

interface DomainEventInput {
  householdId?: string | null // null = evento ao nível da plataforma (ex.: price_changed)
  userId?: string | null
  type: DomainEventType
  aggregateType?: string
  aggregateId?: string
  payload?: Record<string, unknown>
  occurredAt?: Date
}

/** Append-only: nunca atualiza nem apaga eventos (imutabilidade p/ auditoria e replay). */
export async function recordDomainEvent(input: DomainEventInput): Promise<void> {
  try {
    await db.domainEvent.create({
      data: {
        householdId: input.householdId,
        userId: input.userId ?? null,
        type: input.type,
        aggregateType: input.aggregateType ?? null,
        aggregateId: input.aggregateId ?? null,
        payload: JSON.stringify(input.payload ?? {}),
        occurredAt: input.occurredAt ?? new Date(),
      },
    })
  } catch (e) {
    // Event sourcing nunca deve quebrar o fluxo transacional do utilizador
    console.error('[domain-event]', input.type, e)
  }
}

// ---------- 2) HOUSEHOLD KNOWLEDGE GRAPH ----------

interface EdgeRow {
  householdId: string
  fromType: string
  fromId: string
  toType: string
  toId: string
  relation: string
  weight: number
}

/** Materializa as arestas do grafo Família→Produto→Categoria→Receita→Despesa→Mercado→Promoção. */
export async function refreshKnowledgeGraph(householdId: string): Promise<number> {
  const [household, residents, pantry, logs, mealPlans, lists, prices] = await Promise.all([
    db.household.findUnique({ where: { id: householdId } }),
    db.resident.findMany({ where: { householdId } }),
    db.pantryItem.findMany({ where: { householdId }, include: { ingredient: { include: { category: true } } } }),
    db.consumptionLog.findMany({ where: { householdId } }),
    db.mealPlan.findMany({
      where: { householdId },
      include: { meals: { include: { recipe: { include: { ingredients: true } } } } },
    }),
    db.shoppingList.findMany({ where: { householdId }, include: { items: true, market: true } }),
    db.price.findMany({ include: { supermarket: true, ingredient: true } }),
  ])
  if (!household) throw new Error('Agregado não encontrado')

  const edges: EdgeRow[] = []
  const push = (e: EdgeRow) => {
    if (!e.fromId || !e.toId) return
    edges.push(e)
  }

  // Família → residentes (nó resident)
  for (const r of residents) push({ householdId, fromType: 'household', fromId: householdId, toType: 'resident', toId: r.id, relation: 'tem_membro', weight: 1 })
  // Família → armazena → produtos (despensa) ; produto → pertence_a → categoria
  for (const p of pantry) {
    push({ householdId, fromType: 'household', fromId: householdId, toType: 'ingredient', toId: p.ingredientId, relation: 'armazena', weight: p.quantity })
    if (p.ingredient.categoryId) push({ householdId, fromType: 'ingredient', fromId: p.ingredientId, toType: 'category', toId: p.ingredient.categoryId, relation: 'pertence_a', weight: 1 })
  }
  // Família → consome → produtos (logs 30d; desperdício separado pela relação)
  for (const l of logs) {
    const ing = await db.ingredient.findFirst({ where: { name: l.ingredientName }, select: { id: true, categoryId: true } })
    if (!ing) continue
    push({
      householdId,
      fromType: 'household',
      fromId: householdId,
      toType: 'ingredient',
      toId: ing.id,
      relation: l.type === 'desperdicio' ? 'desperdica' : 'consome',
      weight: l.quantity,
    })
  }
  // Família → planeia → receitas ; receita → utiliza → produtos
  for (const plan of mealPlans) {
    for (const meal of plan.meals) {
      push({ householdId, fromType: 'household', fromId: householdId, toType: 'recipe', toId: meal.recipeId, relation: 'planeia', weight: 1 })
      for (const ri of meal.recipe.ingredients) {
        push({ householdId, fromType: 'recipe', fromId: meal.recipeId, toType: 'ingredient', toId: ri.ingredientId, relation: 'utiliza', weight: ri.quantity })
      }
    }
  }
  // Família → gera_despesa → despesa (mês) ; despesa → compra_em → mercado
  for (const list of lists) {
    const d = new Date(list.createdAt)
    const expenseKey = `expense:${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
    push({ householdId, fromType: 'household', fromId: householdId, toType: 'expense', toId: expenseKey, relation: 'gera_despesa', weight: list.items.filter((i) => i.checked).length })
    if (list.marketId && list.status === 'concluida') {
      push({ householdId, fromType: 'household', fromId: householdId, toType: 'market', toId: list.marketId, relation: 'compra_em', weight: 1 })
    }
  }
  // Mercado → tem_promocao → promoção (nó promoção = ingrediente@mercado com promo,
  // com id scoped ao agregado para manter a restrição única (fromId,toId,relation))
  for (const p of prices) {
    if (!p.promotion && p.promoPrice == null) continue
    const promoId = `promo:${householdId}:${p.ingredientId}@${p.supermarketId}`
    push({ householdId, fromType: 'market', fromId: p.supermarketId, toType: 'promotion', toId: promoId, relation: 'tem_promocao', weight: 1 })
    push({ householdId, fromType: 'promotion', fromId: promoId, toType: 'ingredient', toId: p.ingredientId, relation: 'afeta', weight: (p.promoPrice ?? p.price) })
  }

  // Materializar (idempotente): limpa e recria
  await db.knowledgeEdge.deleteMany({ where: { householdId } })
  const unique = new Map<string, EdgeRow>()
  for (const e of edges) {
    const key = `${e.fromId}|${e.toId}|${e.relation}`
    const cur = unique.get(key)
    if (cur) cur.weight += e.weight
    else unique.set(key, { ...e })
  }
  const rows = [...unique.values()]
  if (rows.length > 0) {
    await db.knowledgeEdge.createMany({ data: rows.map((r) => ({ ...r, weight: round2(r.weight) })) })
  }
  return rows.length
}

/** DTO do grafo para visualização: contagens por camada + arestas agregadas + top arestas. */
export async function buildKnowledgeGraphDTO(householdId: string): Promise<GraphDTO> {
  const [household, edges, prices] = await Promise.all([
    db.household.findUnique({ where: { id: householdId } }),
    db.knowledgeEdge.findMany({ where: { householdId } }),
    db.price.findMany({
      include: { supermarket: true, ingredient: true },
      where: { OR: [{ promotion: { not: null } }, { promoPrice: { not: null } }] },
    }),
  ])
  if (!household) throw new Error('Agregado não encontrado')

  // Resolver labels dos nós referenciados
  const ingredientIds = new Set<string>()
  const categoryIds = new Set<string>()
  const recipeIds = new Set<string>()
  const marketIds = new Set<string>()
  const residentIds = new Set<string>()
  for (const e of edges) {
    if (e.fromType === 'ingredient') ingredientIds.add(e.fromId)
    if (e.toType === 'ingredient') ingredientIds.add(e.toId)
    if (e.fromType === 'category') categoryIds.add(e.fromId)
    if (e.toType === 'category') categoryIds.add(e.toId)
    if (e.fromType === 'recipe') recipeIds.add(e.fromId)
    if (e.toType === 'recipe') recipeIds.add(e.toId)
    if (e.fromType === 'market') marketIds.add(e.fromId)
    if (e.toType === 'market') marketIds.add(e.toId)
    if (e.fromType === 'resident') residentIds.add(e.fromId)
    if (e.toType === 'resident') residentIds.add(e.toId)
  }
  const [ingredients, categories, recipes, markets, residents] = await Promise.all([
    ingredientIds.size > 0 ? db.ingredient.findMany({ where: { id: { in: [...ingredientIds] } }, select: { id: true, name: true } }) : [],
    categoryIds.size > 0 ? db.category.findMany({ where: { id: { in: [...categoryIds] } }, select: { id: true, name: true } }) : [],
    recipeIds.size > 0 ? db.recipe.findMany({ where: { id: { in: [...recipeIds] } }, select: { id: true, name: true } }) : [],
    marketIds.size > 0 ? db.supermarket.findMany({ where: { id: { in: [...marketIds] } }, select: { id: true, name: true, color: true } }) : [],
    residentIds.size > 0 ? db.resident.findMany({ where: { id: { in: [...residentIds] } }, select: { id: true, name: true } }) : [],
  ])
  const labelOf = (type: string, id: string): string => {
    if (type === 'household') return household.name
    if (type === 'resident') return residents.find((r) => r.id === id)?.name ?? 'Membro'
    if (type === 'ingredient') return ingredients.find((i) => i.id === id)?.name ?? 'Produto'
    if (type === 'category') return categories.find((c) => c.id === id)?.name ?? 'Categoria'
    if (type === 'recipe') return recipes.find((r) => r.id === id)?.name ?? 'Receita'
    if (type === 'market') return markets.find((m) => m.id === id)?.name ?? 'Mercado'
    if (type === 'expense') return id.replace('expense:', 'Despesa ')
    if (type === 'promotion') return 'Promoção'
    return id
  }

  // Contagens por camada (a cadeia de valor do grafo)
  const layerTypes = ['household', 'resident', 'ingredient', 'category', 'recipe', 'expense', 'market', 'promotion'] as const
  const nodeIds = new Map<string, Set<string>>()
  for (const t of layerTypes) nodeIds.set(t, new Set())
  for (const e of edges) {
    nodeIds.get(e.fromType)?.add(e.fromId)
    nodeIds.get(e.toType)?.add(e.toId)
  }
  const layers = [
    { type: 'household', label: 'Família', nodeType: 'household', icon: 'Home' },
    { type: 'resident', label: 'Membros', nodeType: 'resident', icon: 'Users' },
    { type: 'ingredient', label: 'Produtos', nodeType: 'ingredient', icon: 'Apple' },
    { type: 'category', label: 'Categorias', nodeType: 'category', icon: 'LayoutGrid' },
    { type: 'recipe', label: 'Receitas', nodeType: 'recipe', icon: 'UtensilsCrossed' },
    { type: 'expense', label: 'Despesas', nodeType: 'expense', icon: 'Wallet' },
    { type: 'market', label: 'Mercados', nodeType: 'market', icon: 'Store' },
    { type: 'promotion', label: 'Promoções', nodeType: 'promotion', icon: 'Tag' },
  ].map((l) => ({ ...l, nodes: nodeIds.get(l.type)?.size ?? 0 }))

  // Arestas por relação
  const relAgg = new Map<string, { count: number; weight: number }>()
  for (const e of edges) {
    const cur = relAgg.get(e.relation) ?? { count: 0, weight: 0 }
    cur.count += 1
    cur.weight += e.weight
    relAgg.set(e.relation, cur)
  }
  const edgeTypes = [...relAgg.entries()]
    .map(([relation, v]) => ({ relation, label: RELATION_LABELS[relation] ?? relation, count: v.count, weight: round2(v.weight) }))
    .sort((a, b) => b.count - a.count)

  // Top arestas por relação principal (para o painel)
  const topBy = (relation: string, n: number) =>
    edges
      .filter((e) => e.relation === relation)
      .sort((a, b) => b.weight - a.weight)
      .slice(0, n)
      .map((e) => ({
        from: labelOf(e.fromType, e.fromId),
        to: labelOf(e.toType, e.toId),
        weight: round2(e.weight),
        relation,
      }))

  const promotions = prices.slice(0, 12).map((p) => ({
    market: p.supermarket.name,
    ingredient: p.ingredient.name,
    label: p.promotion ?? '',
    price: round2(p.promoPrice ?? p.price),
  }))

  const density =
    edges.length > 1 ? round2((2 * edges.length) / ([...nodeIds.values()].reduce((a, s) => a + s.size, 0) || 1)) : 0

  return {
    generatedAt: new Date().toISOString(),
    householdName: household.name,
    totalNodes: [...nodeIds.values()].reduce((a, s) => a + s.size, 0),
    totalEdges: edges.length,
    density,
    layers,
    edgeTypes,
    topConsumed: topBy('consome', 8),
    topStored: topBy('armazena', 8),
    topWasted: topBy('desperdica', 5),
    topMarkets: topBy('compra_em', 6),
    topRecipes: topBy('planeia', 6),
    promotions,
  }
}

const RELATION_LABELS: Record<string, string> = {
  tem_membro: 'tem membro',
  armazena: 'armazena',
  consome: 'consome',
  desperdica: 'desperdiça',
  pertence_a: 'pertence a',
  planeia: 'planeia',
  utiliza: 'utiliza',
  gera_despesa: 'gera despesa',
  compra_em: 'compra em',
  tem_promocao: 'tem promoção',
  afeta: 'afeta preço',
}

// ---------- 3) OS 4 SCORES ----------

function stdev(values: number[]): number {
  if (values.length < 2) return 0
  const mean = values.reduce((a, v) => a + v, 0) / values.length
  const variance = values.reduce((a, v) => a + (v - mean) ** 2, 0) / (values.length - 1)
  return Math.sqrt(variance)
}

const HEALTHY_CATEGORIES = ['Frutas e Vegetais', 'Frutas & Vegetais', 'Frutas', 'Vegetais', 'Peixes e Carnes', 'Carnes', 'Peixes', 'Laticínios e Ovos', 'Laticínios', 'Ovos']
const PROCESSING_CATEGORIES = ['Snacks e Doces', 'Snacks', 'Doces', 'Bebidas', 'Ultracongelados', 'Processados']
const CATEGORY_ALIASES: Record<string, string[]> = {
  healthy: ['frut', 'veget', 'verdur', 'peix', 'carn', 'latic', 'ovo', 'legume', 'salada'],
  processing: ['snack', 'doce', 'bebida', 'ultracongel', 'processad', 'sugar', 'refriger'],
}

function categoryHealthTone(category: string | null): 'healthy' | 'neutral' | 'processing' {
  const c = (category ?? '').toLowerCase()
  if (CATEGORY_ALIASES.processing.some((k) => c.includes(k))) return 'processing'
  if (CATEGORY_ALIASES.healthy.some((k) => c.includes(k))) return 'healthy'
  return 'neutral'
}

export async function computeScores(householdId: string): Promise<ScoresDTO> {
  const since30 = new Date(Date.now() - 30 * 86400000)
  const [household, logs, savings, pantry, mealPlans, lists, prices, residents] = await Promise.all([
    db.household.findUnique({ where: { id: householdId } }),
    db.consumptionLog.findMany({ where: { householdId, createdAt: { gte: since30 } } }),
    db.savingsRecord.findMany({ where: { householdId }, orderBy: [{ year: 'asc' }, { month: 'asc' }] }),
    db.pantryItem.findMany({ where: { householdId }, include: { ingredient: { include: { category: true } } } }),
    db.mealPlan.findMany({
      where: { householdId, date: { gte: new Date(Date.now() - 60 * 86400000) } },
      include: { meals: { include: { recipe: { include: { ingredients: { include: { ingredient: { include: { category: true } } } } } } } } },
    }),
    db.shoppingList.findMany({ where: { householdId }, include: { items: true, market: true } }),
    db.price.findMany({ include: { supermarket: true } }),
    db.resident.findMany({ where: { householdId } }),
  ])
  if (!household) throw new Error('Agregado não encontrado')

  const totalLogs = logs.length
  const wasteLogs = logs.filter((l) => l.type === 'desperdicio')
  const wastePct = totalLogs > 0 ? (wasteLogs.length / totalLogs) * 100 : 0
  const residentCount = Math.max(1, residents.length)

  // ----- Financial Health Score -----
  // gasto mensal por residente (benchmark PT ≈ 45€/mês/residente alimentação casa)
  const monthlySpents = savings.filter((s) => s.totalSpent > 0).map((s) => s.totalSpent)
  const avgMonthlySpend = monthlySpents.length > 0 ? monthlySpents.reduce((a, v) => a + v, 0) / monthlySpents.length : 0
  const spendPerResident = avgMonthlySpend > 0 ? avgMonthlySpend / residentCount : 0
  const spendEfficiency = avgMonthlySpend > 0 ? clamp(100 - Math.max(0, spendPerResident - 45) * 1.4) : 50
  const meanSpend = avgMonthlySpend
  const cv = meanSpend > 0 ? stdev(monthlySpents) / meanSpend : 0
  const volatilityScore = monthlySpents.length >= 2 ? clamp(100 - cv * 220) : 65
  const wasteScore = clamp(100 - wastePct * 5)
  const financial = Math.round(spendEfficiency * 0.4 + volatilityScore * 0.35 + wasteScore * 0.25)

  // ----- Food Health Score -----
  // nutrição (peso de categorias saudáveis vs processadas nos logs) + variedade alimentar
  const healthyValue = logs.filter((l) => categoryHealthTone(l.category) === 'healthy').length
  const processingValue = logs.filter((l) => categoryHealthTone(l.category) === 'processing').length
  const nutritionShare = totalLogs > 0 ? healthyValue / totalLogs : 0
  const processingShare = totalLogs > 0 ? processingValue / totalLogs : 0
  const nutritionScore = totalLogs > 0 ? clamp(nutritionShare * 145 - processingShare * 90) : 50
  const distinctCategories = new Set(logs.map((l) => l.category ?? 'Outros')).size
  const distinctIngredients = new Set(logs.map((l) => l.ingredientName)).size
  const varietyScore = clamp((distinctCategories / 8) * 55 + (Math.min(distinctIngredients, 30) / 30) * 45)
  const food = totalLogs > 0 ? Math.round(nutritionScore * 0.5 + varietyScore * 0.5) : 50

  // ----- Sustainability Score -----
  // desperdício + quilómetros alimentares (distância média dos mercados usados)
  const usedMarketIds = new Set<string>()
  for (const list of lists) {
    if (list.status === 'concluida') {
      if (list.marketId) usedMarketIds.add(list.marketId)
      for (const item of list.items) if (item.checked) usedMarketIds.add(list.marketId ?? '')
    }
  }
  usedMarketIds.delete('')
  const usedMarkets = usedMarketIds.size > 0
    ? await db.supermarket.findMany({ where: { id: { in: [...usedMarketIds] } } })
    : []
  const avgDistance = usedMarkets.length > 0 ? usedMarkets.reduce((a, m) => a + m.distanceKm, 0) / usedMarkets.length : 0
  const distanceScore = clamp(100 - Math.max(0, avgDistance - 3) * 3.7)
  const sustainability = Math.round(clamp(100 - wastePct * 5) * 0.6 + distanceScore * 0.4)

  // ----- Resilience Score -----
  // capacidade de planeamento + dependência promocional (inversa) + profundidade de stock
  const meals = mealPlans.flatMap((p) => p.meals)
  const mealsDone = meals.filter((m) => m.status === 'concluida').length
  const mealsMissed = meals.filter((m) => m.status === 'nao_fez').length
  const planningRate = meals.length > 0 ? clamp(((mealsDone + 0.5 * (meals.length - mealsDone - mealsMissed)) / meals.length) * 100) : 45
  const concludedLists = lists.filter((l) => l.status === 'concluida')
  const plannedLists = concludedLists.filter((l) => l.weekNumber != null).length
  const planningLists = concludedLists.length > 0 ? clamp((plannedLists / concludedLists.length) * 100) : 45
  // dependência promocional: % de itens comprados cujo mercado tinha promo ativa no ingrediente
  const checkedItems = concludedLists.flatMap((l) => l.items.filter((i) => i.checked))
  let promoItems = 0
  for (const item of checkedItems) {
    const hasPromo = prices.some((p) => p.ingredientId === item.ingredientId && (p.promotion != null || p.promoPrice != null))
    if (hasPromo) promoItems++
  }
  const promoDependence = checkedItems.length > 0 ? promoItems / checkedItems.length : 0
  const promoScore = clamp(100 - promoDependence * 110)
  const pantryDepth = pantry.length > 0
    ? clamp((pantry.filter((p) => p.quantity > p.minQuantity).length / pantry.length) * 100)
    : 30
  const resilience = Math.round(planningRate * 0.3 + planningLists * 0.2 + promoScore * 0.25 + pantryDepth * 0.25)

  const avg = Math.round((financial + food + sustainability + resilience) / 4)
  const band = avg >= 85 ? 'elite' : avg >= 70 ? 'forte' : avg >= 55 ? 'equilibrado' : avg >= 40 ? 'emergente' : 'critico'

  const financialComponents: ScoreComponentDTO[] = [
    { key: 'spend_efficiency', label: 'Eficiência de gasto', value: spendEfficiency, detail: spendPerResident > 0 ? `${round2(spendPerResident)}€/mês por residente (benchmark 45€)` : 'Sem histórico de despesa mensal' },
    { key: 'volatility', label: 'Estabilidade (volatilidade)', value: volatilityScore, detail: `CV de ${round2(cv)} nos últimos meses registados` },
    { key: 'waste_control', label: 'Controlo de desperdício', value: wasteScore, detail: `${Math.round(wastePct)}% de registos são desperdício (30 dias)` },
  ]
  const foodComponents: ScoreComponentDTO[] = [
    { key: 'nutrition', label: 'Perfil nutricional', value: nutritionScore, detail: `${Math.round(nutritionShare * 100)}% saudável vs ${Math.round(processingShare * 100)}% processado` },
    { key: 'variety', label: 'Variedade alimentar', value: varietyScore, detail: `${distinctCategories} categorias e ${distinctIngredients} produtos distintos` },
  ]
  const sustainabilityComponents: ScoreComponentDTO[] = [
    { key: 'waste', label: 'Desperdício evitado', value: clamp(100 - wastePct * 5), detail: `${Math.round(wastePct)}% de desperdício nos registos` },
    { key: 'food_miles', label: 'Quilómetros alimentares', value: distanceScore, detail: `Distância média dos mercados usados: ${round2(avgDistance)} km` },
  ]
  const resilienceComponents: ScoreComponentDTO[] = [
    { key: 'planning_meals', label: 'Planeamento de refeições', value: planningRate, detail: `${mealsDone} refeições concluídas, ${mealsMissed} falhadas (60 dias)` },
    { key: 'planning_lists', label: 'Listas planeadas', value: planningLists, detail: `${plannedLists}/${concludedLists.length} listas concluídas eram planeadas (semanais)` },
    { key: 'promo_dependence', label: 'Independência promocional', value: promoScore, detail: `${Math.round(promoDependence * 100)}% das compras em produtos em promoção` },
    { key: 'pantry_depth', label: 'Profundidade de stock', value: pantryDepth, detail: `${pantry.filter((p) => p.quantity > p.minQuantity).length}/${pantry.length} produtos acima do mínimo` },
  ]

  return {
    generatedAt: new Date().toISOString(),
    householdName: household.name,
    financial,
    food,
    sustainability,
    resilience,
    average: avg,
    band,
    components: {
      financial: financialComponents,
      food: foodComponents,
      sustainability: sustainabilityComponents,
      resilience: resilienceComponents,
    },
    metrics: {
      monthlySpend: round2(avgMonthlySpend),
      spendPerResident: round2(spendPerResident),
      volatilityCv: round2(cv),
      wastePct: Math.round(wastePct),
      nutritionSharePct: Math.round(nutritionShare * 100),
      processingSharePct: Math.round(processingShare * 100),
      distinctCategories,
      distinctIngredients,
      avgMarketDistanceKm: round2(avgDistance),
      promoDependencePct: Math.round(promoDependence * 100),
      planningRatePct: planningRate,
      pantryDepthPct: pantryDepth,
      mealsCompleted30d: mealsDone,
      residents: residentCount,
    },
  }
}

/** Persiste um snapshot no histórico de scores (relatórios premium + evolução temporal). */
export async function saveScoreSnapshot(householdId: string): Promise<ScoresDTO> {
  const scores = await computeScores(householdId)
  await db.scoreSnapshot.create({
    data: {
      householdId,
      financial: scores.financial,
      food: scores.food,
      sustainability: scores.sustainability,
      resilience: scores.resilience,
      band: scores.band,
      components: JSON.stringify({
        financial: scores.components.financial,
        food: scores.components.food,
        sustainability: scores.components.sustainability,
        resilience: scores.components.resilience,
      }),
    },
  })
  return scores
}

// ---------- 4) FEATURE STORE ----------

/** Recalcula e materializa as features do agregado, ingredientes e mercados (upsert). */
export async function refreshFeatures(householdId: string): Promise<number> {
  const scores = await computeScores(householdId)
  const m = scores.metrics
  const now = new Date()

  const householdFeatures: { key: string; value?: number; text?: string }[] = [
    { key: 'monthly_spend', value: m.monthlySpend, text: '€' },
    { key: 'monthly_spend_per_resident', value: m.spendPerResident, text: '€/residente' },
    { key: 'spend_volatility_cv', value: m.volatilityCv },
    { key: 'waste_rate', value: m.wastePct, text: '%' },
    { key: 'nutrition_share', value: m.nutritionSharePct, text: '%' },
    { key: 'processing_share', value: m.processingSharePct, text: '%' },
    { key: 'category_variety', value: m.distinctCategories },
    { key: 'ingredient_variety', value: m.distinctIngredients },
    { key: 'avg_market_distance', value: m.avgMarketDistanceKm, text: 'km' },
    { key: 'promo_dependence', value: m.promoDependencePct, text: '%' },
    { key: 'planning_rate', value: m.planningRatePct, text: '%' },
    { key: 'pantry_depth', value: m.pantryDepthPct, text: '%' },
    { key: 'meals_completed_30d', value: m.mealsCompleted30d },
    { key: 'score_financial', value: scores.financial },
    { key: 'score_food', value: scores.food },
    { key: 'score_sustainability', value: scores.sustainability },
    { key: 'score_resilience', value: scores.resilience },
    { key: 'score_band', text: scores.band },
  ]

  const ops: ReturnType<typeof db.featureSnapshot.upsert>[] = []
  for (const f of householdFeatures) {
    ops.push(
      db.featureSnapshot.upsert({
        where: { entityType_entityId_featureKey: { entityType: 'household', entityId: householdId, featureKey: f.key } },
        create: { entityType: 'household', entityId: householdId, householdId, featureKey: f.key, featureValue: f.value ?? null, featureText: f.text ?? null, computedAt: now },
        update: { featureValue: f.value ?? null, featureText: f.text ?? null, computedAt: now },
      }),
    )
  }

  // Features de produto: consumo semanal dos top ingredientes (sinal p/ forecasting)
  const since30 = new Date(Date.now() - 30 * 86400000)
  const logs = await db.consumptionLog.findMany({ where: { householdId, createdAt: { gte: since30 } } })
  const perIngredient = new Map<string, { qty: number; waste: number; total: number; unit: string }>()
  for (const l of logs) {
    const cur = perIngredient.get(l.ingredientName) ?? { qty: 0, waste: 0, total: 0, unit: l.unit }
    cur.total += 1
    if (l.type === 'desperdicio') cur.waste += 1
    else cur.qty += l.quantity
    cur.unit = l.unit
    perIngredient.set(l.ingredientName, cur)
  }
  const namedIngredients = await db.ingredient.findMany({
    where: { name: { in: [...perIngredient.keys()] } },
    select: { id: true, name: true },
  })
  for (const ing of namedIngredients) {
    const stats = perIngredient.get(ing.name)
    if (!stats) continue
    ops.push(
      db.featureSnapshot.upsert({
        where: { entityType_entityId_featureKey: { entityType: 'ingredient', entityId: ing.id, featureKey: 'consumption_per_week' } },
        create: { entityType: 'ingredient', entityId: ing.id, householdId, featureKey: 'consumption_per_week', featureValue: round2((stats.qty / 30) * 7), featureText: stats.unit, computedAt: now },
        update: { featureValue: round2((stats.qty / 30) * 7), featureText: stats.unit, computedAt: now },
      }),
    )
    ops.push(
      db.featureSnapshot.upsert({
        where: { entityType_entityId_featureKey: { entityType: 'ingredient', entityId: ing.id, featureKey: 'waste_ratio' } },
        create: { entityType: 'ingredient', entityId: ing.id, householdId, featureKey: 'waste_ratio', featureValue: round2(stats.total > 0 ? stats.waste / stats.total : 0), computedAt: now },
        update: { featureValue: round2(stats.total > 0 ? stats.waste / stats.total : 0), computedAt: now },
      }),
    )
  }

  await Promise.all(ops)
  return ops.length
}

/** Lista as features materializadas de um agregado (Feature Store view). */
export async function listFeatures(householdId: string): Promise<FeatureStoreDTO> {
  const [household, rows] = await Promise.all([
    db.household.findUnique({ where: { id: householdId } }),
    db.featureSnapshot.findMany({
      where: { OR: [{ householdId }, { entityType: { in: ['ingredient', 'market'] } }] },
      orderBy: [{ entityType: 'asc' }, { featureKey: 'asc' }],
    }),
  ])
  if (!household) throw new Error('Agregado não encontrado')

  const features = rows.map((r) => ({
    entityType: r.entityType,
    entityId: r.entityId,
    entityLabel: r.entityType === 'household' ? household.name : r.entityType === 'ingredient' ? r.featureText ?? r.entityId : r.entityId,
    featureKey: r.featureKey,
    value: r.featureValue,
    text: r.featureText,
    computedAt: r.computedAt.toISOString(),
  }))

  // Resolver labels dos ingredientes
  const ingredientIds = features.filter((f) => f.entityType === 'ingredient').map((f) => f.entityId)
  if (ingredientIds.length > 0) {
    const ings = await db.ingredient.findMany({ where: { id: { in: ingredientIds } }, select: { id: true, name: true } })
    for (const f of features) {
      if (f.entityType === 'ingredient') f.entityLabel = ings.find((i) => i.id === f.entityId)?.name ?? f.entityId
    }
  }

  const oldest = rows.length > 0 ? Math.min(...rows.map((r) => r.computedAt.getTime())) : Date.now()
  const newest = rows.length > 0 ? Math.max(...rows.map((r) => r.computedAt.getTime())) : Date.now()
  return {
    generatedAt: new Date().toISOString(),
    totalFeatures: features.length,
    lastComputedAt: new Date(newest).toISOString(),
    freshnessMinutes: Math.round((Date.now() - newest) / 60000),
    byEntity: {
      household: features.filter((f) => f.entityType === 'household').length,
      ingredient: features.filter((f) => f.entityType === 'ingredient').length,
      market: features.filter((f) => f.entityType === 'market').length,
    },
    features,
    mlReadiness: {
      note: 'Features prontas para consumo por modelos de forecasting, segmentação e scoring — contrato estável entre fluxos transacionais e analytics.',
      readyFor: ['Forecasting de consumo', 'Segmentação de agregados', 'Scoring de risco alimentar', 'Benchmarking de mercados'],
    },
    _oldestIso: new Date(oldest).toISOString(),
  }
}

// ---------- Event Stream ----------

export async function listDomainEvents(householdId: string | null, limit = 60): Promise<EventStreamDTO> {
  const where = householdId ? { householdId } : {}
  const [events, grouped] = await Promise.all([
    db.domainEvent.findMany({ where, orderBy: { occurredAt: 'desc' }, take: limit }),
    db.domainEvent.groupBy({ by: ['type'], where, _count: { _all: true } }),
  ])

  const byType = grouped
    .map((g) => ({
      type: g.type as DomainEventType,
      label: DOMAIN_EVENT_LABELS[g.type as DomainEventType] ?? g.type,
      count: g._count._all,
    }))
    .sort((a, b) => b.count - a.count)

  const total = byType.reduce((a, t) => a + t.count, 0)
  const dto: DomainEventDTO[] = events.map((e) => {
    let payload: Record<string, unknown> = {}
    try {
      payload = JSON.parse(e.payload)
    } catch {
      payload = {}
    }
    return {
      id: e.id,
      type: e.type as DomainEventType,
      label: DOMAIN_EVENT_LABELS[e.type as DomainEventType] ?? e.type,
      aggregateType: e.aggregateType,
      aggregateId: e.aggregateId,
      payload,
      version: e.version,
      occurredAt: e.occurredAt.toISOString(),
    }
  })

  return {
    generatedAt: new Date().toISOString(),
    total,
    byType,
    events: dto,
    sourcing: {
      note: 'Event Sourcing parcial: eventos de domínio imutáveis (append-only) que alimentam analytics, forecasting, ML e o Observatório — sem retrabalho futuro.',
      guarantees: ['Imutabilidade (append-only)', 'Auditoria completa', 'Replay para reconstrução de estado', 'Base para ML e forecasting'],
    },
  }
}

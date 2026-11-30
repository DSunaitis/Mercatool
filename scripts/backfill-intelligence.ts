// ============================================================================
// Backfill FASE 3.0 — Popula os 4 pilares do ativo de dados a partir dos dados
// transacionais existentes:
//   1. DomainEvents (event sourcing) a partir de listas, refeições, consumos e preços
//   2. Knowledge Graph (arestas materializadas)
//   3. Score Snapshots (4 scores)
//   4. Feature Store (features materializadas)
// Execução: bun /home/z/my-project/scripts/backfill-intelligence.ts
// ============================================================================
import { PrismaClient } from '@prisma/client'

const db = new PrismaClient()

async function backfillEvents(): Promise<Record<string, number>> {
  const counts: Record<string, number> = {}
  const bump = (t: string) => (counts[t] = (counts[t] ?? 0) + 1)

  const existing = await db.domainEvent.count()
  if (existing > 0) {
    console.log(`[events] já existem ${existing} eventos — a saltar backfill de eventos`)
    return counts
  }

  const households = await db.household.findMany({ select: { id: true, userId: true, name: true } })

  for (const hh of households) {
    // Listas concluídas → shopping_completed + purchase_registered por artigo
    const lists = await db.shoppingList.findMany({
      where: { householdId: hh.id, status: 'concluida' },
      include: { items: true, market: true },
    })
    for (const list of lists) {
      const checked = list.items.filter((i) => i.checked)
      for (const item of checked) {
        const ing = await db.ingredient.findUnique({ where: { id: item.ingredientId }, select: { name: true } })
        await db.domainEvent.create({
          data: {
            householdId: hh.id,
            userId: hh.userId,
            type: 'purchase_registered',
            aggregateType: 'pantry_item',
            aggregateId: item.ingredientId,
            payload: JSON.stringify({ ingredient: ing?.name ?? '?', quantity: item.quantity, unit: item.unit, reason: item.reason, source: 'seed' }),
            occurredAt: list.createdAt,
          },
        })
        bump('purchase_registered')
      }
      await db.domainEvent.create({
        data: {
          householdId: hh.id,
          userId: hh.userId,
          type: 'shopping_completed',
          aggregateType: 'shopping_list',
          aggregateId: list.id,
          payload: JSON.stringify({ household: hh.name, itemsPurchased: checked.length, itemsTotal: list.items.length, market: list.market?.name ?? null, weekNumber: list.weekNumber ?? null, source: 'seed' }),
          occurredAt: list.createdAt,
        },
      })
      bump('shopping_completed')
    }

    // Listas ativas → list_generated
    const activeLists = await db.shoppingList.findMany({
      where: { householdId: hh.id, status: 'ativa' },
      include: { items: true },
    })
    for (const list of activeLists) {
      await db.domainEvent.create({
        data: {
          householdId: hh.id,
          userId: hh.userId,
          type: 'list_generated',
          aggregateType: 'shopping_list',
          aggregateId: list.id,
          payload: JSON.stringify({ itemCount: list.items.length, source: 'auto', weekNumber: list.weekNumber ?? null, eventSource: 'seed' }),
          occurredAt: list.createdAt,
        },
      })
      bump('list_generated')
    }

    // Refeições concluídas → recipe_cooked
    const meals = await db.meal.findMany({
      where: { mealPlan: { householdId: hh.id }, status: 'concluida' },
      include: { mealPlan: true, recipe: { include: { ingredients: { include: { ingredient: true } } } } },
    })
    for (const meal of meals) {
      await db.domainEvent.create({
        data: {
          householdId: hh.id,
          userId: hh.userId,
          type: 'recipe_cooked',
          aggregateType: 'meal',
          aggregateId: meal.id,
          payload: JSON.stringify({ recipe: meal.recipe.name, mealType: meal.mealType, calories: meal.recipe.calories, timeMinutes: meal.recipe.timeMinutes, source: 'seed' }),
          occurredAt: meal.completedAt ?? meal.createdAt,
        },
      })
      bump('recipe_cooked')
      for (const ri of meal.recipe.ingredients) {
        await db.domainEvent.create({
          data: {
            householdId: hh.id,
            userId: hh.userId,
            type: 'pantry_consumed',
            aggregateType: 'pantry_item',
            payload: JSON.stringify({ ingredient: ri.ingredient.name, quantity: ri.quantity, unit: ri.unit, source: 'recipe_cooked', eventSource: 'seed' }),
            occurredAt: meal.completedAt ?? meal.createdAt,
          },
        })
        bump('pantry_consumed')
      }
    }

    // Logs de consumo/desperdício → pantry_consumed / waste_registered
    const logs = await db.consumptionLog.findMany({ where: { householdId: hh.id } })
    for (const log of logs) {
      const type = log.type === 'desperdicio' ? 'waste_registered' : 'pantry_consumed'
      await db.domainEvent.create({
        data: {
          householdId: hh.id,
          userId: hh.userId,
          type,
          aggregateType: 'pantry_item',
          payload: JSON.stringify({ ingredient: log.ingredientName, quantity: log.quantity, unit: log.unit, category: log.category ?? null, eventSource: 'seed' }),
          occurredAt: log.createdAt,
        },
      })
      bump(type)
    }
  }

  // price_changed (plataforma) a partir de preços em promoção (delta = preço - promo)
  const promoPrices = await db.price.findMany({
    where: { promoPrice: { not: null } },
    include: { supermarket: true, ingredient: true },
    take: 40,
  })
  for (const p of promoPrices) {
    if (p.promoPrice == null || p.promoPrice >= p.price) continue
    await db.domainEvent.create({
      data: {
        householdId: null,
        type: 'price_changed',
        aggregateType: 'price',
        aggregateId: p.id,
        payload: JSON.stringify({
          ingredient: p.ingredient.name,
          market: p.supermarket.name,
          oldPrice: p.price,
          newPrice: p.promoPrice,
          delta: Math.round((p.promoPrice - p.price) * 100) / 100,
          promotion: p.promotion ?? null,
          eventSource: 'seed',
        }),
        occurredAt: p.capturedAt,
      },
    })
    bump('price_changed')
  }

  return counts
}

async function main() {
  console.log('=== Backfill FASE 3.0 — Fundação do Ativo de Dados ===')
  const eventCounts = await backfillEvents()
  console.log('[events]', JSON.stringify(eventCounts))

  const households = await db.household.findMany({ select: { id: true, name: true } })
  for (const hh of households) {
    // Import dinâmico do motor (bun resolve o import relativo)
    const { refreshKnowledgeGraph, refreshFeatures, saveScoreSnapshot } = await import('../src/lib/intelligence-engine.ts')
    const edges = await refreshKnowledgeGraph(hh.id)
    const features = await refreshFeatures(hh.id)
    const scores = await saveScoreSnapshot(hh.id)
    console.log(
      `[household] ${hh.name}: grafo=${edges} arestas, features=${features}, scores F${scores.financial}/F${scores.food}/S${scores.sustainability}/R${scores.resilience} (${scores.band})`,
    )
  }

  const totals = await Promise.all([
    db.domainEvent.count(),
    db.knowledgeEdge.count(),
    db.featureSnapshot.count(),
    db.scoreSnapshot.count(),
  ])
  console.log(`=== Resumo: eventos=${totals[0]}, arestas=${totals[1]}, features=${totals[2]}, snapshots=${totals[3]} ===`)
  await db.$disconnect()
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})

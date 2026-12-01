// PATCH /api/meals/[id] — concluir / marcar não fez / substituir receita
import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { serializeMeal, serializeRecipe, pickPlanRecipes, getPantryMap } from '@/lib/mercatool'
import { recordDomainEvent } from '@/lib/intelligence-engine'

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params
    const body = (await req.json()) as { status?: string; replace?: boolean }

    const meal = await db.meal.findUnique({
      where: { id },
      include: {
        mealPlan: true,
        recipe: { include: { ingredients: { include: { ingredient: true } } } },
      },
    })
    if (!meal) return NextResponse.json({ error: 'Refeição não encontrada' }, { status: 404 })
    const householdId = meal.mealPlan.householdId

    // Substituir receita por outra com melhor disponibilidade
    if (body.replace) {
      const picks = await pickPlanRecipes(householdId, [meal.recipeId], [])
      let newRecipeId = picks[0]?.recipeId
      if (!newRecipeId) {
        const alternatives = await db.recipe.findMany({
          where: { mealType: meal.mealType, id: { not: meal.recipeId } },
          take: 1,
        })
        newRecipeId = alternatives[0]?.id
      }
      if (!newRecipeId) {
        return NextResponse.json({ error: 'Sem alternativas disponíveis' }, { status: 400 })
      }
      const updated = await db.meal.update({
        where: { id },
        data: { recipeId: newRecipeId, status: 'pendente', completedAt: null },
        include: { mealPlan: true, recipe: { include: { ingredients: { include: { ingredient: true } } } } },
      })
      const pantryMap = await getPantryMap(householdId)
      return NextResponse.json({ meal: serializeMeal(updated, pantryMap) })
    }

    const status = body.status ?? 'pendente'
    if (!['pendente', 'concluida', 'nao_fez'].includes(status)) {
      return NextResponse.json({ error: 'Estado inválido' }, { status: 400 })
    }

    let stockUpdates: { ingredientName: string; from: number; to: number; unit: string }[] = []

    if (status === 'concluida' && meal.status !== 'concluida') {
      const pantryItems = await db.pantryItem.findMany({ where: { householdId } })
      for (const ri of meal.recipe.ingredients) {
        const item = pantryItems.find((p) => p.ingredientId === ri.ingredientId)
        const from = item?.quantity ?? 0
        const to = Math.max(0, Math.round((from - ri.quantity) * 1000) / 1000)
        if (item) {
          await db.pantryItem.update({
            where: { id: item.id },
            data: {
              quantity: to,
              // Motor de Inventário Inteligente: acumula o consumo real da entrada
              consumedQuantity: item.consumedQuantity + Math.min(from, ri.quantity),
            },
          })
        }
        stockUpdates.push({ ingredientName: ri.ingredient.name, from, to, unit: ri.unit })

        // Registo de consumo (aprendizagem IA)
        await db.consumptionLog.create({
          data: {
            householdId,
            ingredientName: ri.ingredient.name,
            category: ri.ingredient.categoryId
              ? (await db.category.findUnique({ where: { id: ri.ingredient.categoryId } }))?.name ?? null
              : null,
            quantity: ri.quantity,
            unit: ri.unit,
            type: 'consumo',
          },
        })
      }
    }

    const updated = await db.meal.update({
      where: { id },
      data: { status, completedAt: status === 'concluida' ? new Date() : null },
      include: { mealPlan: true, recipe: { include: { ingredients: { include: { ingredient: true } } } } },
    })

    // Event Sourcing: refeição cozinhada (food intelligence) + consumos de despensa
    if (status === 'concluida' && meal.status !== 'concluida') {
      const householdUser = await db.household.findUnique({
        where: { id: householdId },
        select: { userId: true },
      })
      await recordDomainEvent({
        householdId,
        userId: householdUser?.userId ?? null,
        type: 'recipe_cooked',
        aggregateType: 'meal',
        aggregateId: meal.id,
        payload: {
          recipe: meal.recipe.name,
          mealType: meal.mealType,
          calories: meal.recipe.calories,
          timeMinutes: meal.recipe.timeMinutes,
          ingredients: meal.recipe.ingredients.map((ri) => ({ name: ri.ingredient.name, quantity: ri.quantity, unit: ri.unit })),
        },
      })
      for (const s of stockUpdates) {
        await recordDomainEvent({
          householdId,
          userId: householdUser?.userId ?? null,
          type: 'pantry_consumed',
          aggregateType: 'pantry_item',
          payload: { ingredient: s.ingredientName, from: s.from, to: s.to, unit: s.unit, source: 'recipe_cooked' },
        })
      }
    }

    const pantryMap = await getPantryMap(householdId)
    return NextResponse.json({
      meal: { ...serializeMeal(updated, pantryMap), recipe: serializeRecipe(updated.recipe) },
      stockUpdates,
    })
  } catch (e) {
    console.error('[meals PATCH]', e)
    return NextResponse.json({ error: 'Erro ao atualizar refeição' }, { status: 500 })
  }
}

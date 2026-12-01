// GET/POST /api/meals — plano de refeições
import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { generateMealPlan, startOfToday } from '@/lib/mercatool'

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url)
    const householdId = searchParams.get('householdId')
    if (!householdId) return NextResponse.json({ error: 'householdId obrigatório' }, { status: 400 })

    // Vista semanal: próximos 7 dias (aberta a todos os utilizadores)
    if (searchParams.get('week') === '1') {
      const { serializeMealPlan, getPantryMap } = await import('@/lib/mercatool')
      const pantryMap = await getPantryMap(householdId)
      const days: { date: string; plan: ReturnType<typeof serializeMealPlan> | null }[] = []
      for (let i = 0; i < 7; i++) {
        const date = new Date()
        date.setHours(0, 0, 0, 0)
        date.setDate(date.getDate() + i)
        const plan = await db.mealPlan.findFirst({
          where: { householdId, date },
          include: { meals: { include: { recipe: { include: { ingredients: { include: { ingredient: true } } } } } } },
        })
        days.push({
          date: date.toISOString(),
          plan: plan ? serializeMealPlan(plan, pantryMap) : null,
        })
      }
      return NextResponse.json({ days })
    }

    const dateParam = searchParams.get('date')
    const date = dateParam ? new Date(`${dateParam}T00:00:00`) : startOfToday()

    const plan = await db.mealPlan.findFirst({
      where: { householdId, date },
      include: { meals: { include: { recipe: { include: { ingredients: { include: { ingredient: true } } } } } } },
    })
    if (!plan) return NextResponse.json({ plan: null })
    const { serializeMealPlan, getPantryMap } = await import('@/lib/mercatool')
    const pantryMap = await getPantryMap(householdId)
    return NextResponse.json({ plan: serializeMealPlan(plan, pantryMap) })
  } catch (e) {
    console.error('[meals GET]', e)
    return NextResponse.json({ error: 'Erro ao carregar plano' }, { status: 500 })
  }
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      householdId?: string
      regenerate?: boolean
      recipeId?: string
      mealType?: string
    }
    if (!body.householdId) return NextResponse.json({ error: 'householdId obrigatório' }, { status: 400 })

    // Adicionar/colocar receita específica no plano de hoje (ex.: receita IA)
    if (body.recipeId && body.mealType) {
      const { startOfToday } = await import('@/lib/mercatool')
      const today = startOfToday()
      let plan = await db.mealPlan.findFirst({ where: { householdId: body.householdId, date: today } })
      if (!plan) {
        plan = await db.mealPlan.create({ data: { householdId: body.householdId, date: today } })
      }
      await db.meal.deleteMany({ where: { mealPlanId: plan.id, mealType: body.mealType, status: 'pendente' } })
      await db.meal.create({
        data: { mealPlanId: plan.id, recipeId: body.recipeId, mealType: body.mealType, status: 'pendente' },
      })
      const { generateMealPlan } = await import('@/lib/mercatool')
      const full = await generateMealPlan(body.householdId, today, false)
      return NextResponse.json({ plan: full })
    }

    const { generateMealPlan } = await import('@/lib/mercatool')
    const plan = await generateMealPlan(body.householdId, startOfToday(), body.regenerate ?? false)
    return NextResponse.json({ plan })
  } catch (e) {
    console.error('[meals POST]', e)
    return NextResponse.json({ error: 'Erro ao gerar plano de refeições' }, { status: 500 })
  }
}

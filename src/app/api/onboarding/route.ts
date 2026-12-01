// POST /api/onboarding — cria agregado + residentes + stock inicial + plano + lista
import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { serializeHousehold, serializeUser, generateMealPlan, generateShoppingList } from '@/lib/mercatool'
import type { OnboardingPayload } from '@/lib/types'

const STARTER_PANTRY: { name: string; quantity: number; min: number; days: number | null; location: string }[] = [
  { name: 'Arroz Agulha', quantity: 1, min: 0.5, days: null, location: 'Despensa' },
  { name: 'Massa Esparguete', quantity: 0.5, min: 0.5, days: null, location: 'Despensa' },
  { name: 'Ovos', quantity: 12, min: 6, days: 10, location: 'Frigorífico' },
  { name: 'Leite', quantity: 3, min: 2, days: 6, location: 'Frigorífico' },
  { name: 'Peito de Frango', quantity: 1, min: 0.5, days: 2, location: 'Frigorífico' },
  { name: 'Tomate', quantity: 1, min: 0.5, days: 5, location: 'Frigorífico' },
  { name: 'Cebola', quantity: 1, min: 0.5, days: 20, location: 'Despensa' },
  { name: 'Cenoura', quantity: 0.5, min: 0.3, days: 12, location: 'Despensa' },
  { name: 'Brócolos', quantity: 0.4, min: 0.3, days: 3, location: 'Frigorífico' },
  { name: 'Azeite', quantity: 0.5, min: 0.3, days: null, location: 'Despensa' },
  { name: 'Queijo', quantity: 0.2, min: 0.2, days: 14, location: 'Frigorífico' },
  { name: 'Pão', quantity: 4, min: 2, days: 1, location: 'Padaria' },
  { name: 'Maçã', quantity: 1, min: 0.5, days: 8, location: 'Fruitaria' },
  { name: 'Banana', quantity: 1, min: 0.5, days: 3, location: 'Fruitaria' },
  { name: 'Iogurte', quantity: 4, min: 4, days: 9, location: 'Frigorífico' },
  { name: 'Atum (lata)', quantity: 2, min: 2, days: null, location: 'Despensa' },
]

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as OnboardingPayload
    const email = (body.email ?? '').trim().toLowerCase()
    if (!email || !email.includes('@')) {
      return NextResponse.json({ error: 'Email inválido' }, { status: 400 })
    }
    const residents = Array.isArray(body.residents) ? body.residents.slice(0, 10) : []
    if (residents.length === 0) {
      return NextResponse.json({ error: 'Indica pelo menos um residente' }, { status: 400 })
    }

    let user = await db.user.findUnique({ where: { email } })
    if (!user) {
      user = await db.user.create({ data: { email, name: body.name || email.split('@')[0] } })
    }

    let household = await db.household.findUnique({ where: { userId: user.id }, include: { residents: true } })
    if (!household) {
      household = await db.household.create({
        data: {
          userId: user.id,
          name: body.householdName?.trim() || 'A minha casa',
          composition: body.composition || 'familia',
          objective: body.objective || null,
        },
        include: { residents: true },
      })
    } else {
      // reinicia residentes se re-onboarding
      await db.resident.deleteMany({ where: { householdId: household.id } })
      household = await db.household.update({
        where: { id: household.id },
        data: {
          name: body.householdName?.trim() || household.name,
          composition: body.composition || household.composition,
          objective: body.objective || household.objective,
        },
        include: { residents: true },
      })
    }

    await db.resident.createMany({
      data: residents.map((r) => ({
        householdId: household.id,
        name: r.name?.trim() || 'Residente',
        age: r.age ?? null,
        height: r.height ?? null,
        weight: r.weight ?? null,
        preferences: JSON.stringify(r.preferences ?? []),
        restrictions: JSON.stringify(r.restrictions ?? []),
        allergies: JSON.stringify(r.allergies ?? []),
        bannedFoods: JSON.stringify(r.bannedFoods ?? []),
        objective: r.objective ?? body.objective ?? null,
      })),
    })

    // Stock inicial apenas se a despensa estiver vazia
    const pantryCount = await db.pantryItem.count({ where: { householdId: household.id } })
    if (pantryCount === 0) {
      for (const sp of STARTER_PANTRY) {
        const ing = await db.ingredient.findUnique({ where: { name: sp.name } })
        if (!ing) continue
        await db.pantryItem.create({
          data: {
            householdId: household.id,
            ingredientId: ing.id,
            quantity: sp.quantity,
            unit: ing.unit,
            minQuantity: sp.min,
            expirationDate: sp.days === null ? null : new Date(Date.now() + sp.days * 86400000),
            location: sp.location,
          },
        })
      }
    }

    await generateMealPlan(household.id)
    await generateShoppingList(household.id)

    const fresh = await db.household.findUnique({ where: { id: household.id }, include: { residents: true } })
    return NextResponse.json({
      user: serializeUser(user),
      household: fresh ? serializeHousehold(fresh) : null,
    })
  } catch (e) {
    console.error('[onboarding]', e)
    return NextResponse.json({ error: 'Erro ao criar perfil' }, { status: 500 })
  }
}

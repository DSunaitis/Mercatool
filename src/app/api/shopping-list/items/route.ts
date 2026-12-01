// POST /api/shopping-list/items — adicionar artigo manualmente à lista ativa
import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getActiveShoppingList } from '@/lib/mercatool'

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      householdId?: string
      ingredientId?: string
      quantity?: number
      reason?: string
    }
    if (!body.householdId || !body.ingredientId) {
      return NextResponse.json({ error: 'Dados incompletos' }, { status: 400 })
    }
    const ingredient = await db.ingredient.findUnique({ where: { id: body.ingredientId } })
    if (!ingredient) return NextResponse.json({ error: 'Ingrediente não encontrado' }, { status: 404 })

    let list = await db.shoppingList.findFirst({ where: { householdId: body.householdId, status: 'ativa' } })
    if (!list) {
      list = await db.shoppingList.create({ data: { householdId: body.householdId, status: 'ativa' } })
    }

    const existing = await db.shoppingItem.findFirst({
      where: { listId: list.id, ingredientId: body.ingredientId },
    })
    const quantity = typeof body.quantity === 'number' && body.quantity > 0 ? body.quantity : 1
    if (existing) {
      await db.shoppingItem.update({
        where: { id: existing.id },
        data: { quantity: Math.round((existing.quantity + quantity) * 1000) / 1000 },
      })
    } else {
      await db.shoppingItem.create({
        data: {
          listId: list.id,
          ingredientId: body.ingredientId,
          quantity,
          unit: ingredient.unit,
          reason: body.reason || 'Adicionado manualmente',
        },
      })
    }
    const updated = await getActiveShoppingList(body.householdId)
    return NextResponse.json({ list: updated })
  } catch (e) {
    console.error('[shopping-list/items POST]', e)
    return NextResponse.json({ error: 'Erro ao adicionar artigo' }, { status: 500 })
  }
}

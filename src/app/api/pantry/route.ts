// GET/POST /api/pantry — inventário
import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { serializePantryItem } from '@/lib/mercatool'

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url)
    const householdId = searchParams.get('householdId')
    if (!householdId) return NextResponse.json({ error: 'householdId obrigatório' }, { status: 400 })
    const items = await db.pantryItem.findMany({
      where: { householdId },
      include: { ingredient: { include: { category: true } } },
      orderBy: [{ expirationDate: 'asc' }, { createdAt: 'desc' }],
    })
    // itens sem validade para o fim
    const withDate = items.filter((i) => i.expirationDate)
    const withoutDate = items.filter((i) => !i.expirationDate)
    return NextResponse.json({ items: [...withDate, ...withoutDate].map(serializePantryItem) })
  } catch (e) {
    console.error('[pantry GET]', e)
    return NextResponse.json({ error: 'Erro ao carregar inventário' }, { status: 500 })
  }
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      householdId?: string
      ingredientId?: string
      quantity?: number
      minQuantity?: number
      expirationDate?: string | null
      location?: string
    }
    if (!body.householdId || !body.ingredientId) {
      return NextResponse.json({ error: 'Dados incompletos' }, { status: 400 })
    }

    const ingredient = await db.ingredient.findUnique({ where: { id: body.ingredientId } })
    if (!ingredient) return NextResponse.json({ error: 'Ingrediente não encontrado' }, { status: 404 })

    const quantity = typeof body.quantity === 'number' && body.quantity > 0 ? body.quantity : 1

    // Se o ingrediente já existe no stock, soma quantidade
    const existing = await db.pantryItem.findFirst({
      where: { householdId: body.householdId, ingredientId: body.ingredientId },
      include: { ingredient: { include: { category: true } } },
    })

    if (existing) {
      const updated = await db.pantryItem.update({
        where: { id: existing.id },
        data: {
          quantity: Math.round((existing.quantity + quantity) * 1000) / 1000,
          minQuantity: body.minQuantity ?? existing.minQuantity,
          expirationDate: body.expirationDate ? new Date(body.expirationDate) : existing.expirationDate,
          location: body.location || existing.location,
        },
        include: { ingredient: { include: { category: true } } },
      })
      return NextResponse.json({ item: serializePantryItem(updated), merged: true })
    }

    const item = await db.pantryItem.create({
      data: {
        householdId: body.householdId,
        ingredientId: body.ingredientId,
        quantity,
        unit: ingredient.unit,
        minQuantity: body.minQuantity ?? 0,
        expirationDate: body.expirationDate ? new Date(body.expirationDate) : null,
        location: body.location || 'Despensa',
      },
      include: { ingredient: { include: { category: true } } },
    })
    return NextResponse.json({ item: serializePantryItem(item), merged: false })
  } catch (e) {
    console.error('[pantry POST]', e)
    return NextResponse.json({ error: 'Erro ao adicionar produto' }, { status: 500 })
  }
}

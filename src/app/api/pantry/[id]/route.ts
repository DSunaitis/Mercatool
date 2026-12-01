// PATCH/DELETE /api/pantry/[id] — editar/remover/registrar consumo no inventário
import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { serializePantryItem } from '@/lib/mercatool'
import { recordDomainEvent } from '@/lib/intelligence-engine'

// Registrar consumo/desperdício — atualiza stock, quantidade consumida e
// aprendizagem IA (ConsumptionLog) + Event Sourcing (pantry_consumed / waste_registered)
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params
    const body = (await req.json()) as { action?: 'consume' | 'waste'; quantity?: number }
    const qty = typeof body.quantity === 'number' && body.quantity > 0 ? body.quantity : 0
    if (!qty) return NextResponse.json({ error: 'Quantidade obrigatória' }, { status: 400 })

    const item = await db.pantryItem.findUnique({ where: { id }, include: { ingredient: { include: { category: true } } } })
    if (!item) return NextResponse.json({ error: 'Produto não encontrado' }, { status: 404 })

    const used = Math.min(qty, item.quantity)
    const isWaste = body.action === 'waste'

    const [updated] = await Promise.all([
      db.pantryItem.update({
        where: { id },
        data: {
          quantity: Math.max(0, Math.round((item.quantity - used) * 1000) / 1000),
          consumedQuantity: isWaste
            ? item.consumedQuantity
            : Math.round((item.consumedQuantity + used) * 1000) / 1000,
        },
        include: { ingredient: { include: { category: true } } },
      }),
      db.consumptionLog.create({
        data: {
          householdId: item.householdId,
          ingredientName: item.ingredient.name,
          category: item.ingredient.category?.name ?? null,
          quantity: used,
          unit: item.unit,
          type: isWaste ? 'desperdicio' : 'consumo',
        },
      }),
      recordDomainEvent({
        householdId: item.householdId,
        type: isWaste ? 'waste_registered' : 'pantry_consumed',
        aggregateType: 'pantry_item',
        aggregateId: item.id,
        payload: { ingredient: item.ingredient.name, quantity: used, unit: item.unit },
      }),
    ])

    return NextResponse.json({ item: serializePantryItem(updated) })
  } catch (e) {
    console.error('[pantry consume]', e)
    return NextResponse.json({ error: 'Erro ao registrar consumo' }, { status: 500 })
  }
}

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params
    const body = (await req.json()) as {
      quantity?: number
      minQuantity?: number
      expirationDate?: string | null
      location?: string
    }
    const item = await db.pantryItem.update({
      where: { id },
      data: {
        ...(typeof body.quantity === 'number' ? { quantity: Math.max(0, body.quantity) } : {}),
        ...(typeof body.minQuantity === 'number' ? { minQuantity: Math.max(0, body.minQuantity) } : {}),
        ...(body.expirationDate !== undefined
          ? { expirationDate: body.expirationDate ? new Date(body.expirationDate) : null }
          : {}),
        ...(body.location ? { location: body.location } : {}),
      },
      include: { ingredient: { include: { category: true } } },
    })
    return NextResponse.json({ item: serializePantryItem(item) })
  } catch (e) {
    console.error('[pantry PATCH]', e)
    return NextResponse.json({ error: 'Erro ao atualizar produto' }, { status: 500 })
  }
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params
    const item = await db.pantryItem.findUnique({ where: { id }, include: { ingredient: { include: { category: true } } } })
    if (!item) return NextResponse.json({ error: 'Produto não encontrado' }, { status: 404 })

    // Regista desperdício se removido com quantidade positiva e fora da validade
    if (item.quantity > 0 && item.expirationDate && item.expirationDate.getTime() < Date.now()) {
      await db.consumptionLog.create({
        data: {
          householdId: item.householdId,
          ingredientName: item.ingredient.name,
          category: item.ingredient.category?.name ?? null,
          quantity: item.quantity,
          unit: item.unit,
          type: 'desperdicio',
        },
      })
      // Event Sourcing: desperdício registado (sustainability intelligence)
      await recordDomainEvent({
        householdId: item.householdId,
        type: 'waste_registered',
        aggregateType: 'pantry_item',
        aggregateId: item.id,
        payload: {
          ingredient: item.ingredient.name,
          quantity: item.quantity,
          unit: item.unit,
          expiredDaysAgo: Math.round((Date.now() - item.expirationDate.getTime()) / 86400000),
        },
      })
    }
    await db.pantryItem.delete({ where: { id } })
    return NextResponse.json({ ok: true })
  } catch (e) {
    console.error('[pantry DELETE]', e)
    return NextResponse.json({ error: 'Erro ao remover produto' }, { status: 500 })
  }
}

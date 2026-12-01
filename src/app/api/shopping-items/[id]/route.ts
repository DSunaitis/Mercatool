// PATCH/DELETE /api/shopping-items/[id] — marcar/editar/remover artigo
import { NextResponse } from 'next/server'
import { db } from '@/lib/db'

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params
    const body = (await req.json()) as { checked?: boolean; quantity?: number }
    const item = await db.shoppingItem.update({
      where: { id },
      data: {
        ...(typeof body.checked === 'boolean' ? { checked: body.checked } : {}),
        ...(typeof body.quantity === 'number' && body.quantity > 0 ? { quantity: body.quantity } : {}),
      },
    })
    return NextResponse.json({ item: { id: item.id, checked: item.checked, quantity: item.quantity } })
  } catch (e) {
    console.error('[shopping-items PATCH]', e)
    return NextResponse.json({ error: 'Erro ao atualizar artigo' }, { status: 500 })
  }
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params
    await db.shoppingItem.delete({ where: { id } })
    return NextResponse.json({ ok: true })
  } catch (e) {
    console.error('[shopping-items DELETE]', e)
    return NextResponse.json({ error: 'Erro ao remover artigo' }, { status: 500 })
  }
}

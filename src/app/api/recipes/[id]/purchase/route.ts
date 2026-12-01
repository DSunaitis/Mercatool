// GET /api/recipes/[id]/purchase?householdId= — Compras para Receitas
// Mostra: disponíveis, em falta (quantidade a comprar, preço médio histórico,
// preço total) e supermercado preferencial para os ingredientes em falta.
import { NextResponse } from 'next/server'
import { buildRecipePurchasePlan } from '@/lib/home-intelligence'

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params
    const { searchParams } = new URL(req.url)
    const householdId = searchParams.get('householdId')
    if (!householdId) return NextResponse.json({ error: 'householdId obrigatório' }, { status: 400 })
    const plan = await buildRecipePurchasePlan(householdId, id)
    return NextResponse.json(plan)
  } catch (e) {
    console.error('[recipes/purchase]', e)
    return NextResponse.json({ error: 'Erro ao gerar plano de compra da receita' }, { status: 500 })
  }
}

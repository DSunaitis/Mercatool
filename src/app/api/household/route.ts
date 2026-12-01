// PATCH /api/household — FASE 2.5: editar a casa (nome, composição, objetivo)
import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { serializeHousehold } from '@/lib/mercatool'
import { HOUSEHOLD_COMPOSITIONS, type HouseholdUpdateDTO } from '@/lib/types'

export async function PATCH(req: Request) {
  try {
    const body = (await req.json()) as HouseholdUpdateDTO
    if (!body.householdId) return NextResponse.json({ error: 'householdId obrigatório' }, { status: 400 })

    const data: Record<string, unknown> = {}
    if (body.name !== undefined) {
      const name = body.name.trim()
      if (name.length < 2) return NextResponse.json({ error: 'O nome da casa precisa de pelo menos 2 caracteres' }, { status: 400 })
      data.name = name
    }
    if (body.composition !== undefined) {
      const valid = HOUSEHOLD_COMPOSITIONS.some((c) => c.id === body.composition)
      if (!valid) return NextResponse.json({ error: 'Composição inválida' }, { status: 400 })
      data.composition = body.composition
    }
    if (body.objective !== undefined) {
      data.objective = body.objective?.trim() || null
    }

    const household = await db.household.update({
      where: { id: body.householdId },
      data,
      include: { residents: true },
    })
    return NextResponse.json({ household: serializeHousehold(household) })
  } catch (e) {
    console.error('[household PATCH]', e)
    return NextResponse.json({ error: 'Erro ao atualizar a casa' }, { status: 500 })
  }
}

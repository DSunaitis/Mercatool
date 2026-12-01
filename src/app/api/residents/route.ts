// POST /api/residents — FASE 2.5: adicionar componente da casa
import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { serializeResident } from '@/lib/mercatool'
import type { ResidentInputDTO } from '@/lib/types'

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as ResidentInputDTO & { householdId?: string }
    if (!body.householdId) return NextResponse.json({ error: 'householdId obrigatório' }, { status: 400 })

    const household = await db.household.findUnique({ where: { id: body.householdId } })
    if (!household) return NextResponse.json({ error: 'Agregado não encontrado' }, { status: 404 })

    const count = await db.resident.count({ where: { householdId: body.householdId } })
    if (count >= 10) return NextResponse.json({ error: 'Máximo de 10 componentes por casa' }, { status: 400 })

    const name = body.name?.trim()
    if (!name || name.length < 2) return NextResponse.json({ error: 'O nome precisa de pelo menos 2 caracteres' }, { status: 400 })

    const resident = await db.resident.create({
      data: {
        householdId: body.householdId,
        name,
        age: typeof body.age === 'number' ? Math.max(0, Math.min(120, body.age)) : null,
        height: typeof body.height === 'number' ? Math.max(0, body.height) : null,
        weight: typeof body.weight === 'number' ? Math.max(0, body.weight) : null,
        objective: body.objective?.trim() || null,
        preferences: JSON.stringify(body.preferences ?? []),
        restrictions: JSON.stringify(body.restrictions ?? []),
        allergies: JSON.stringify(body.allergies ?? []),
        bannedFoods: JSON.stringify(body.bannedFoods ?? []),
      },
    })
    return NextResponse.json({ resident: serializeResident(resident) })
  } catch (e) {
    console.error('[residents POST]', e)
    return NextResponse.json({ error: 'Erro ao adicionar componente' }, { status: 500 })
  }
}

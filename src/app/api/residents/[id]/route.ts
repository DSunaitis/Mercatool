// PATCH/DELETE /api/residents/[id] — FASE 2.5: editar/remover componente da casa
import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { serializeResident } from '@/lib/mercatool'
import type { ResidentInputDTO } from '@/lib/types'

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params
    const body = (await req.json()) as ResidentInputDTO

    const data: Record<string, unknown> = {}
    if (body.name !== undefined) {
      const name = body.name.trim()
      if (name.length < 2) return NextResponse.json({ error: 'O nome precisa de pelo menos 2 caracteres' }, { status: 400 })
      data.name = name
    }
    if (body.age !== undefined) data.age = body.age === null ? null : Math.max(0, Math.min(120, body.age))
    if (body.height !== undefined) data.height = body.height === null ? null : Math.max(0, body.height)
    if (body.weight !== undefined) data.weight = body.weight === null ? null : Math.max(0, body.weight)
    if (body.objective !== undefined) data.objective = body.objective?.trim() || null
    for (const key of ['preferences', 'restrictions', 'allergies', 'bannedFoods'] as const) {
      if (Array.isArray(body[key])) data[key] = JSON.stringify(body[key])
    }

    const resident = await db.resident.update({ where: { id }, data })
    return NextResponse.json({ resident: serializeResident(resident) })
  } catch (e) {
    console.error('[residents PATCH]', e)
    return NextResponse.json({ error: 'Erro ao atualizar componente' }, { status: 500 })
  }
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params
    await db.resident.delete({ where: { id } })
    return NextResponse.json({ ok: true })
  } catch (e) {
    console.error('[residents DELETE]', e)
    return NextResponse.json({ error: 'Erro ao remover componente' }, { status: 500 })
  }
}

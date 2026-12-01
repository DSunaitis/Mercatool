// PATCH /api/profile — FASE 2.5: ajuste de perfil do utilizador (Painel da Família)
import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { serializeUser } from '@/lib/mercatool'
import type { ProfileUpdateDTO } from '@/lib/types'

export async function PATCH(req: Request) {
  try {
    const body = (await req.json()) as ProfileUpdateDTO
    if (!body.userId) return NextResponse.json({ error: 'userId obrigatório' }, { status: 400 })

    const data: Record<string, unknown> = {}
    if (body.name !== undefined) {
      const name = body.name.trim()
      if (name.length < 2) return NextResponse.json({ error: 'O nome precisa de pelo menos 2 caracteres' }, { status: 400 })
      data.name = name
    }

    const user = await db.user.update({ where: { id: body.userId }, data })
    return NextResponse.json({ user: serializeUser(user) })
  } catch (e) {
    console.error('[profile PATCH]', e)
    return NextResponse.json({ error: 'Erro ao atualizar perfil' }, { status: 500 })
  }
}

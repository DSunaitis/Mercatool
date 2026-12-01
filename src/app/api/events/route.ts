// POST /api/events — Event Tracking (módulo Events)
// Regista eventos de produto: login, compare, optimal, recipe_view, chef_recipe_view,
// plan_change, list_generated, meal_completed, view, settings_update...
// A identidade é resolvida no servidor (cookie assinada / NextAuth) quando existe;
// o userId do corpo é usado apenas como fallback anónimo validado.
import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { resolveUserId } from '@/lib/session'

const MAX_DETAIL = 180

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as { userId?: string; type?: string; detail?: string }
    const type = (body.type ?? '').trim().slice(0, 60)
    if (!type) return NextResponse.json({ error: 'type obrigatório' }, { status: 400 })
    const detail = (body.detail ?? '').trim().slice(0, MAX_DETAIL) || null

    // Identidade do servidor tem prioridade (evita eventos atribuídos a terceiros)
    let userId = await resolveUserId(req)

    // Fallback: userId do corpo (validado) — mantém compatibilidade
    if (!userId && body.userId) {
      const user = await db.user.findUnique({ where: { id: body.userId }, select: { id: true } })
      if (!user) return NextResponse.json({ ok: true, stored: false })
      userId = user.id
    }

    await db.event.create({ data: { userId, type, detail } })
    return NextResponse.json({ ok: true, stored: true })
  } catch (e) {
    console.error('[events]', e)
    return NextResponse.json({ error: 'Erro ao registar evento' }, { status: 500 })
  }
}

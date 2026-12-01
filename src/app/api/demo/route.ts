// POST /api/demo — sessão de demonstração (utilizador com dados completos)
// Define também a cookie de sessão assinada para o servidor reconhecer o utilizador.
import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { serializeHousehold, serializeUser } from '@/lib/mercatool'
import { withSessionCookie } from '@/lib/session'

export async function POST() {
  try {
    let user = await db.user.findUnique({ where: { email: 'demo@mercatool.pt' } })
    if (!user) {
      user = await db.user.create({
        data: { email: 'demo@mercatool.pt', name: 'Daniel' },
      })
    }
    const household = await db.household.findUnique({
      where: { userId: user.id },
      include: { residents: true },
    })
    if (!household) {
      return NextResponse.json(
        { error: 'Dados de demonstração não encontrados. Execute o seed.' },
        { status: 500 },
      )
    }
    await db.event
      .create({ data: { userId: user.id, type: 'login', detail: 'demo' } })
      .catch(() => undefined)
    const res = NextResponse.json({
      user: serializeUser(user),
      household: serializeHousehold(household),
      needsOnboarding: false,
    })
    return withSessionCookie(res, user.id)
  } catch (e) {
    console.error('[demo]', e)
    return NextResponse.json({ error: 'Erro ao carregar demonstração' }, { status: 500 })
  }
}

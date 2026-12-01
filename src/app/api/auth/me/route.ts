// GET /api/auth/me — resolve a sessão atual (cookie assinada do login email/
// demo OU NextAuth/Google OAuth) para o contrato do MercaTool (user + household).
// Usado no arranque da app e após OAuth.
import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { serializeHousehold, serializeUser } from '@/lib/mercatool'
import { resolveUserId } from '@/lib/session'

export async function GET(req: Request) {
  try {
    const userId = await resolveUserId(req)
    if (!userId) return NextResponse.json({ user: null, household: null, needsOnboarding: false })

    const user = await db.user.findFirst({ where: { id: userId, deletedAt: null } })
    if (!user) return NextResponse.json({ user: null, household: null, needsOnboarding: false })

    const household = await db.household.findUnique({
      where: { userId: user.id },
      include: { residents: true },
    })

    return NextResponse.json({
      user: serializeUser(user),
      household: household ? serializeHousehold(household) : null,
      needsOnboarding: !household,
    })
  } catch (e) {
    console.error('[auth/me]', e)
    return NextResponse.json({ error: 'Erro ao obter sessão' }, { status: 500 })
  }
}

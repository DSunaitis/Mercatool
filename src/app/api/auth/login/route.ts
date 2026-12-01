// POST /api/auth/login — login por email (MVP) com suporte a palavra-passe
// para contas que a exigem (administradores). Cria o utilizador se não existir.
// Em caso de sucesso define uma cookie de sessão httpOnly assinada (HMAC) que
// passa a ser a única fonte de identidade no servidor.
import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { serializeHousehold, serializeUser } from '@/lib/mercatool'
import { verifyPassword } from '@/lib/password'
import { withSessionCookie } from '@/lib/session'

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as { email?: string; name?: string; password?: string }
    const email = (body.email ?? '').trim().toLowerCase()
    const name = (body.name ?? '').trim()
    const password = body.password ?? ''
    if (!email || !email.includes('@')) {
      return NextResponse.json({ error: 'Email inválido' }, { status: 400 })
    }

    const existing = await db.user.findUnique({ where: { email } })

    // Contas de administrador: palavra-passe SEMPRE obrigatória (mesmo que a
    // conta tenha sido criada via Google sem hash — nesse caso o acesso por
    // email é recusado até existir uma palavra-passe definida).
    if (existing?.role === 'admin') {
      if (!password) {
        return NextResponse.json(
          { error: 'A conta de administrador requer palavra-passe', code: 'PASSWORD_REQUIRED' },
          { status: 401 },
        )
      }
      if (!existing.password || !verifyPassword(password, existing.password)) {
        return NextResponse.json(
          { error: 'Palavra-passe de administrador incorreta', code: 'PASSWORD_INVALID' },
          { status: 401 },
        )
      }
    } else if (existing?.password) {
      // Contas normais que definiram palavra-passe
      if (!password) {
        return NextResponse.json(
          { error: 'Esta conta requer palavra-passe', code: 'PASSWORD_REQUIRED' },
          { status: 401 },
        )
      }
      if (!verifyPassword(password, existing.password)) {
        return NextResponse.json({ error: 'Palavra-passe incorreta', code: 'PASSWORD_INVALID' }, { status: 401 })
      }
    }

    let user = existing
    if (!user) {
      user = await db.user.create({ data: { email, name: name || email.split('@')[0] } })
    } else if (name && name !== user.name) {
      user = await db.user.update({ where: { id: user.id }, data: { name } })
    }

    // Event Tracking: login registado para analytics da plataforma
    await db.event.create({ data: { userId: user.id, type: 'login', detail: 'email' } }).catch(() => undefined)

    const household = await db.household.findUnique({
      where: { userId: user.id },
      include: { residents: true },
    })

    const res = NextResponse.json({
      user: serializeUser(user),
      household: household ? serializeHousehold(household) : null,
      needsOnboarding: !household,
    })
    return withSessionCookie(res, user.id)
  } catch (e) {
    console.error('[auth/login]', e)
    return NextResponse.json({ error: 'Erro ao iniciar sessão' }, { status: 500 })
  }
}

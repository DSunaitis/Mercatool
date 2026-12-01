// POST /api/auth/logout — termina a sessão removendo a cookie assinada.
// (O signOut do NextAuth é feito no cliente para sessões Google.)
import { NextResponse } from 'next/server'
import { withClearedSessionCookie } from '@/lib/session'

export async function POST() {
  return withClearedSessionCookie(NextResponse.json({ ok: true }))
}

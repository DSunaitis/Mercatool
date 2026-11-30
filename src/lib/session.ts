// ============================================================================
// Sessão de servidor MercaTool AI — cookie httpOnly assinada (HMAC-SHA256)
// ----------------------------------------------------------------------------
// Substitui a confiança no `userId` enviado pelo cliente, que permitia
// falsificar a identidade (ex.: acesso admin com o userId de um admin).
//
// Identidade resolvida por ordem de prioridade:
//  1. Cookie 'mt_session' assinada (login email/demo — MVP)
//  2. Sessão NextAuth (Google OAuth real ou sandbox)
// ============================================================================
import { createHmac, timingSafeEqual } from 'node:crypto'
import { NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { db } from '@/lib/db'

export const SESSION_COOKIE = 'mt_session'
const SESSION_MAX_AGE = 30 * 24 * 60 * 60 // 30 dias (igual ao JWT NextAuth)

const SECRET =
  process.env.SESSION_SECRET ?? process.env.NEXTAUTH_SECRET ?? 'mercatool-dev-secret-do-not-use-in-prod'

if (process.env.NODE_ENV === 'production' && SECRET.startsWith('mercatool-dev-secret')) {
  console.warn('[seguranca] SESSION_SECRET/NEXTAUTH_SECRET nao definidos — a usar segredo de desenvolvimento. Configure variaveis de ambiente (ver docs/DEPLOY.md).')
}

function sign(value: string): string {
  return createHmac('sha256', SECRET).update(value).digest('hex')
}

/** Token no formato "<userId>.<hmac>" */
export function createSessionToken(userId: string): string {
  return `${userId}.${sign(userId)}`
}

/** Verifica a assinatura do token e devolve o userId, ou null se inválido. */
export function verifySessionToken(token: string | undefined | null): string | null {
  if (!token) return null
  const idx = token.lastIndexOf('.')
  if (idx <= 0) return null
  const userId = token.slice(0, idx)
  const mac = Buffer.from(token.slice(idx + 1), 'utf8')
  const expected = Buffer.from(sign(userId), 'utf8')
  if (mac.length !== expected.length) return null
  try {
    if (!timingSafeEqual(mac, expected)) return null
  } catch {
    return null
  }
  return userId
}

function cookieAttributes(maxAge: number): string {
  return [
    `${SESSION_COOKIE}=${''}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${maxAge}`,
    process.env.NODE_ENV === 'production' ? 'Secure' : '',
  ]
    .filter(Boolean)
    .join('; ')
}

/** Header Set-Cookie para criar a sessão (anexar à resposta de login). */
export function sessionCookieHeader(userId: string): string {
  const value = createSessionToken(userId)
  return cookieAttributes(SESSION_MAX_AGE).replace(`${SESSION_COOKIE}=`, `${SESSION_COOKIE}=${value}`)
}

/** Header Set-Cookie para terminar a sessão. */
export function clearSessionCookieHeader(): string {
  return cookieAttributes(0)
}

/** Aplica a cookie de sessão a uma resposta existente. */
export function withSessionCookie<T extends NextResponse>(res: T, userId: string): T {
  res.headers.append('Set-Cookie', sessionCookieHeader(userId))
  return res
}

/** Aplica a remoção da cookie de sessão a uma resposta existente. */
export function withClearedSessionCookie<T extends NextResponse>(res: T): T {
  res.headers.append('Set-Cookie', clearSessionCookieHeader())
  return res
}

/**
 * Resolve o utilizador autenticado a partir da cookie assinada OU da sessão
 * NextAuth. Valida sempre contra a base de dados (conta existente, ativa).
 * Devolve null quando não há sessão válida.
 */
export async function resolveUserId(req?: Request): Promise<string | null> {
  // 1. Cookie assinada
  if (req) {
    const cookieHeader = req.headers.get('cookie') ?? ''
    const match = cookieHeader
      .split(';')
      .map((c) => c.trim())
      .find((c) => c.startsWith(`${SESSION_COOKIE}=`))
    if (match) {
      const token = decodeURIComponent(match.slice(SESSION_COOKIE.length + 1))
      const userId = verifySessionToken(token)
      if (userId) {
        const user = await db.user.findFirst({
          where: { id: userId, deletedAt: null },
          select: { id: true },
        })
        if (user) return user.id
      }
    }
  }

  // 2. Sessão NextAuth (Google OAuth)
  try {
    const session = await getServerSession(authOptions)
    const email = session?.user?.email
    if (email) {
      const user = await db.user.findFirst({
        where: { email: email.toLowerCase(), deletedAt: null },
        select: { id: true },
      })
      if (user) return user.id
    }
  } catch {
    // NextAuth indisponível — ignora
  }

  return null
}

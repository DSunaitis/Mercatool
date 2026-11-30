// Guard do painel administrativo (RBAC) — apenas utilizadores role='admin'
// A identidade é SEMPRE resolvida no servidor (cookie assinada / NextAuth);
// o userId enviado pelo cliente é ignorado para evitar falsificação.
import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { resolveUserId } from '@/lib/session'

/**
 * Valida que o utilizador da sessão atual é administrador.
 * Devolve o userId ou uma resposta de erro (401/403) para devolver diretamente.
 */
export async function requireAdmin(
  req: Request,
): Promise<{ ok: true; userId: string } | { ok: false; response: NextResponse }> {
  const userId = await resolveUserId(req)
  if (!userId) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'Sessão inválida. Inicia sessão novamente.', code: 'UNAUTHENTICATED' },
        { status: 401 },
      ),
    }
  }
  const admin = await db.user.findFirst({
    where: { id: userId, role: 'admin', deletedAt: null },
    select: { id: true },
  })
  if (!admin) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'Acesso restrito a administradores', code: 'ADMIN_REQUIRED' },
        { status: 403 },
      ),
    }
  }
  return { ok: true, userId: admin.id }
}

/** Regista evento de auditoria do painel admin (fire-and-forget seguro). */
export function trackAdminAccess(userId: string, path: string) {
  void db.event.create({ data: { userId, type: 'admin_access', detail: path } }).catch(() => undefined)
}

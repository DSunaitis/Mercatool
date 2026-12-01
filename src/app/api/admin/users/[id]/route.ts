// PATCH /api/admin/users/[id] — gestão de utilizadores no dashboard admin (RBAC: admin)
// Permite alterar o papel (user/admin). Plataforma participativa: sem planos.
// Proteções:
//  - valida papel
//  - impede remover o papel admin ao último administrador da plataforma
//  - impede que um admin remova o próprio papel (acidental lockout)
import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { requireAdmin } from '@/lib/admin-guard'
import { serializeUser } from '@/lib/mercatool'

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const guard = await requireAdmin(req)
    if (!guard.ok) return guard.response

    const { id } = await params
    const body = (await req.json()) as { role?: string }

    const target = await db.user.findFirst({ where: { id, deletedAt: null } })
    if (!target) {
      return NextResponse.json({ error: 'Utilizador não encontrado' }, { status: 404 })
    }

    const data: { role?: string } = {}

    if (body.role !== undefined) {
      if (body.role !== 'user' && body.role !== 'admin') {
        return NextResponse.json({ error: 'Papel inválido' }, { status: 400 })
      }
      if (target.id === guard.userId && body.role !== 'admin') {
        return NextResponse.json(
          { error: 'Não podes remover o teu próprio papel de administrador' },
          { status: 400 },
        )
      }
      if (target.role === 'admin' && body.role === 'user') {
        const adminCount = await db.user.count({ where: { role: 'admin', deletedAt: null } })
        if (adminCount <= 1) {
          return NextResponse.json(
            { error: 'Não é possível remover o último administrador da plataforma' },
            { status: 400 },
          )
        }
      }
      data.role = body.role
    }

    if (Object.keys(data).length === 0) {
      return NextResponse.json({ error: 'Nada para atualizar' }, { status: 400 })
    }

    const updated = await db.user.update({ where: { id: target.id }, data })

    // Event Tracking: alterações de papel feitas pelo admin
    await db.event
      .create({
        data: {
          userId: guard.userId,
          type: 'role_change',
          detail: `${updated.email} role=${data.role}`,
        },
      })
      .catch(() => undefined)

    return NextResponse.json({ user: serializeUser(updated) })
  } catch (e) {
    console.error('[admin/users PATCH]', e)
    return NextResponse.json({ error: 'Erro ao atualizar utilizador' }, { status: 500 })
  }
}

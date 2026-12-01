// GET  /api/admin/settings — dados do dashboard de configurações (RBAC: admin)
//   → configurações do portal + lista de utilizadores + mercados
// PATCH /api/admin/settings — atualiza as configurações do portal/inteligência
import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { requireAdmin, trackAdminAccess } from '@/lib/admin-guard'
import { getPortalSettings, updatePortalSettings } from '@/lib/settings'
import type { AdminSettingsPageDTO, MarketManageRowDTO, UserManageRowDTO } from '@/lib/types'
import type { PortalSettings } from '@/lib/settings'

export async function GET(req: Request) {
  try {
    const guard = await requireAdmin(req)
    if (!guard.ok) return guard.response
    trackAdminAccess(guard.userId, '/api/admin/settings')

    const [settings, usersRaw, marketsRaw] = await Promise.all([
      getPortalSettings(),
      db.user.findMany({
        where: { deletedAt: null },
        orderBy: { createdAt: 'asc' },
        select: { id: true, name: true, email: true, role: true },
      }),
      db.supermarket.findMany({ orderBy: { name: 'asc' } }),
    ])

    const users: UserManageRowDTO[] = usersRaw.map((u) => ({
      id: u.id,
      name: u.name,
      email: u.email,
      role: u.role === 'admin' ? 'admin' : 'user',
    }))

    const markets: MarketManageRowDTO[] = marketsRaw.map((m) => ({
      id: m.id,
      name: m.name,
      slug: m.slug,
      color: m.color,
      hasApi: m.hasApi,
      integrationPending: m.integrationPending,
      deliveryFee: m.deliveryFee,
      minOrderValue: m.minOrderValue,
      distanceKm: m.distanceKm,
    }))

    const dto: AdminSettingsPageDTO = { settings, users, markets }
    return NextResponse.json(dto)
  } catch (e) {
    console.error('[admin/settings GET]', e)
    return NextResponse.json({ error: 'Erro ao carregar configurações' }, { status: 500 })
  }
}

export async function PATCH(req: Request) {
  try {
    const guard = await requireAdmin(req)
    if (!guard.ok) return guard.response
    trackAdminAccess(guard.userId, '/api/admin/settings PATCH')

    const body = (await req.json()) as Partial<PortalSettings>
    const settings = await updatePortalSettings(body)

    // Event Tracking: configurações alteradas
    await db.event
      .create({
        data: {
          userId: guard.userId,
          type: 'settings_update',
          detail: Object.keys(body).filter((k) => k in settings).join(', ').slice(0, 180),
        },
      })
      .catch(() => undefined)

    return NextResponse.json({ settings })
  } catch (e) {
    console.error('[admin/settings PATCH]', e)
    return NextResponse.json({ error: 'Erro ao guardar configurações' }, { status: 500 })
  }
}

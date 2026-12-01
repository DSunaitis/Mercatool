// GET /api/admin/analytics — Analíticos da plataforma (RBAC: admin via sessão)
//  - Produtos por utilizador (stock, produtos em listas, registos de consumo)
//  - Distribuição por papel (user / admin)
//  - Event Tracking: contagem por tipo e feed dos eventos recentes
import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { requireAdmin, trackAdminAccess } from '@/lib/admin-guard'
import type { AdminAnalyticsDTO, AdminUserRowDTO, UserRole } from '@/lib/types'

const EVENT_LABELS: Record<string, string> = {
  login: 'Sessões iniciadas',
  compare: 'Comparações de preços',
  optimal: 'Compra Ótima executada',
  recipe_view: 'Receitas abertas',
  chef_recipe_view: 'Receitas de chefs abertas',
  list_generated: 'Listas geradas',
  meal_completed: 'Refeições concluídas',
  admin_access: 'Acessos ao painel admin',
  view: 'Navegação',
  role_change: 'Alterações de papel (admin)',
  settings_update: 'Configurações do portal atualizadas',
  market_update: 'Configurações de mercado atualizadas',
}

export async function GET(req: Request) {
  try {
    const guard = await requireAdmin(req)
    if (!guard.ok) return guard.response
    trackAdminAccess(guard.userId, '/api/admin/analytics')

    const [users, pantryCounts, listIngredientCounts, logCounts, roleCounts, eventCountsRaw, events] =
      await Promise.all([
        db.user.findMany({
          where: { deletedAt: null },
          orderBy: { createdAt: 'desc' },
          include: { household: { include: { _count: { select: { residents: true } } } } },
        }),
        db.pantryItem.groupBy({ by: ['householdId'], _count: { _all: true } }),
        db.shoppingItem.findMany({
          include: { list: { select: { householdId: true } } },
        }),
        db.consumptionLog.groupBy({ by: ['householdId'], _count: { _all: true } }),
        db.user.groupBy({ by: ['role'], _count: { _all: true } }),
        db.event.groupBy({ by: ['type'], _count: { _all: true } }),
        db.event.findMany({ orderBy: { createdAt: 'desc' }, take: 15, include: { user: { select: { name: true, email: true } } } }),
      ])

    // Produtos distintos em listas por agregado
    const listProductsByHousehold = new Map<string, Set<string>>()
    for (const it of listIngredientCounts) {
      const set = listProductsByHousehold.get(it.list.householdId) ?? new Set<string>()
      set.add(it.ingredientId)
      listProductsByHousehold.set(it.list.householdId, set)
    }
    const pantryByHousehold = new Map(pantryCounts.map((p) => [p.householdId, p._count._all]))
    const logsByHousehold = new Map(logCounts.map((l) => [l.householdId, l._count._all]))

    const rows: AdminUserRowDTO[] = users.map((u) => ({
      id: u.id,
      name: u.name,
      email: u.email,
      role: u.role === 'admin' ? 'admin' : 'user',
      provider: u.provider,
      createdAt: u.createdAt.toISOString(),
      householdName: u.household?.name ?? null,
      residents: u.household?._count.residents ?? 0,
      pantryItems: pantryByHousehold.get(u.household?.id ?? '') ?? 0,
      listProducts: listProductsByHousehold.get(u.household?.id ?? '')?.size ?? 0,
      consumptionLogs: logsByHousehold.get(u.household?.id ?? '') ?? 0,
    }))

    const countByRole = new Map(roleCounts.map((r) => [r.role, r._count._all]))
    const roleDistribution: { role: UserRole; label: string; count: number }[] = [
      { role: 'user', label: 'Utilizadores', count: countByRole.get('user') ?? 0 },
      { role: 'admin', label: 'Administradores', count: countByRole.get('admin') ?? 0 },
    ]

    const eventCounts = eventCountsRaw
      .map((e) => ({
        type: e.type,
        label: EVENT_LABELS[e.type] ?? e.type,
        count: e._count._all,
      }))
      .sort((a, b) => b.count - a.count)

    const eventsTotal = eventCounts.reduce((a, e) => a + e.count, 0)

    const dto: AdminAnalyticsDTO = {
      generatedAt: new Date().toISOString(),
      users: rows,
      roleDistribution,
      eventCounts,
      events: events.map((e) => ({
        id: e.id,
        type: e.type,
        detail: e.detail,
        createdAt: e.createdAt.toISOString(),
        userName: e.user?.name ?? null,
        userEmail: e.user?.email ?? null,
      })),
      eventsTotal,
    }
    return NextResponse.json(dto)
  } catch (e) {
    console.error('[admin/analytics]', e)
    return NextResponse.json({ error: 'Erro ao carregar analíticos' }, { status: 500 })
  }
}

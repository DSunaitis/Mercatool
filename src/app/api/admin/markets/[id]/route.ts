// PATCH /api/admin/markets/[id] — gestão de mercados no dashboard admin (RBAC: admin)
// Permite editar: portes de entrega, valor mínimo de encomenda, distância (km),
// disponibilidade de API de carrinho e estado da integração.
// Estes valores alimentam o comparador e o motor "Compra Ótima".
import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { requireAdmin } from '@/lib/admin-guard'

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const guard = await requireAdmin(req)
    if (!guard.ok) return guard.response

    const { id } = await params
    const body = (await req.json()) as {
      deliveryFee?: number
      minOrderValue?: number
      distanceKm?: number
      hasApi?: boolean
      integrationPending?: boolean
    }

    const market = await db.supermarket.findUnique({ where: { id } })
    if (!market) {
      return NextResponse.json({ error: 'Mercado não encontrado' }, { status: 404 })
    }

    const data: {
      deliveryFee?: number
      minOrderValue?: number
      distanceKm?: number
      hasApi?: boolean
      integrationPending?: boolean
    } = {}

    const clampMoney = (v: unknown, max = 50) => {
      const n = Number(v)
      if (!Number.isFinite(n)) return undefined
      return Math.min(max, Math.max(0, Math.round(n * 100) / 100))
    }

    if (body.deliveryFee !== undefined) {
      const v = clampMoney(body.deliveryFee)
      if (v === undefined) return NextResponse.json({ error: 'Portes inválidos' }, { status: 400 })
      data.deliveryFee = v
    }
    if (body.minOrderValue !== undefined) {
      const v = clampMoney(body.minOrderValue, 200)
      if (v === undefined) return NextResponse.json({ error: 'Valor mínimo inválido' }, { status: 400 })
      data.minOrderValue = v
    }
    if (body.distanceKm !== undefined) {
      const n = Number(body.distanceKm)
      if (!Number.isFinite(n) || n < 0 || n > 200) {
        return NextResponse.json({ error: 'Distância inválida' }, { status: 400 })
      }
      data.distanceKm = Math.round(n * 10) / 10
    }
    if (body.hasApi !== undefined) data.hasApi = Boolean(body.hasApi)
    if (body.integrationPending !== undefined) data.integrationPending = Boolean(body.integrationPending)

    if (Object.keys(data).length === 0) {
      return NextResponse.json({ error: 'Nada para atualizar' }, { status: 400 })
    }

    const updated = await db.supermarket.update({ where: { id: market.id }, data })

    // Event Tracking: configurações de mercado alteradas
    await db.event
      .create({
        data: {
          userId: guard.userId,
          type: 'market_update',
          detail: `${updated.name} ${Object.keys(data).join(', ')}`.slice(0, 180),
        },
      })
      .catch(() => undefined)

    return NextResponse.json({
      market: {
        id: updated.id,
        name: updated.name,
        slug: updated.slug,
        color: updated.color,
        hasApi: updated.hasApi,
        integrationPending: updated.integrationPending,
        deliveryFee: updated.deliveryFee,
        minOrderValue: updated.minOrderValue,
        distanceKm: updated.distanceKm,
      },
    })
  } catch (e) {
    console.error('[admin/markets PATCH]', e)
    return NextResponse.json({ error: 'Erro ao atualizar mercado' }, { status: 500 })
  }
}

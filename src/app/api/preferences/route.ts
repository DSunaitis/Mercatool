// GET/PATCH /api/preferences — FASE 2.3: mercado principal + popups de ajuda
import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { serializePreferences } from '@/lib/markets'

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url)
    const householdId = searchParams.get('householdId')
    if (!householdId) return NextResponse.json({ error: 'householdId obrigatório' }, { status: 400 })
    const prefs = await serializePreferences(householdId)
    return NextResponse.json(prefs)
  } catch (e) {
    console.error('[preferences GET]', e)
    return NextResponse.json({ error: 'Erro ao carregar preferências' }, { status: 500 })
  }
}

export async function PATCH(req: Request) {
  try {
    const body = (await req.json()) as {
      householdId?: string
      preferredMarketId?: string | null
      showMarketHelp?: boolean
      showCartHelp?: boolean
      showWeeklyListHelp?: boolean
      showOptimalHelp?: boolean
      showSavingsHelp?: boolean
    }
    if (!body.householdId) return NextResponse.json({ error: 'householdId obrigatório' }, { status: 400 })

    await serializePreferences(body.householdId) // garante linha

    const data: Record<string, unknown> = {}
    if (body.preferredMarketId !== undefined) {
      if (body.preferredMarketId === null) {
        data.preferredMarketId = null
      } else {
        const market = await db.supermarket.findUnique({ where: { id: body.preferredMarketId } })
        if (!market) return NextResponse.json({ error: 'Mercado não encontrado' }, { status: 404 })
        data.preferredMarketId = market.id
      }
    }
    for (const key of ['showMarketHelp', 'showCartHelp', 'showWeeklyListHelp', 'showOptimalHelp', 'showSavingsHelp'] as const) {
      if (typeof body[key] === 'boolean') data[key] = body[key]
    }

    await db.userPreferences.update({ where: { householdId: body.householdId }, data })
    const prefs = await serializePreferences(body.householdId)
    return NextResponse.json(prefs)
  } catch (e) {
    console.error('[preferences PATCH]', e)
    return NextResponse.json({ error: 'Erro ao gravar preferências' }, { status: 500 })
  }
}

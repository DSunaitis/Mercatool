// GET /api/home-intelligence?householdId= — Home Intelligence Platform
// Agrega: inventário inteligente, validade preditiva, perfil de consumo,
// planeador de rutura, IA de receitas, motor financeiro e índices executivos.
import { NextResponse } from 'next/server'
import { computeHomeIntelligence } from '@/lib/home-intelligence'

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url)
    const householdId = searchParams.get('householdId')
    if (!householdId) return NextResponse.json({ error: 'householdId obrigatório' }, { status: 400 })
    const data = await computeHomeIntelligence(householdId)
    if (!data) return NextResponse.json({ error: 'Agregado não encontrado' }, { status: 404 })
    return NextResponse.json(data)
  } catch (e) {
    console.error('[home-intelligence]', e)
    return NextResponse.json({ error: 'Erro ao calcular inteligência doméstica' }, { status: 500 })
  }
}

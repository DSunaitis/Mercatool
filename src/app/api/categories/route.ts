// GET /api/categories — lista de categorias de produtos
import { NextResponse } from 'next/server'
import { db } from '@/lib/db'

export async function GET() {
  try {
    const categories = await db.category.findMany({
      orderBy: { name: 'asc' },
      select: { id: true, name: true, icon: true },
    })
    return NextResponse.json({ categories })
  } catch (e) {
    console.error('[categories]', e)
    return NextResponse.json({ error: 'Erro ao carregar categorias' }, { status: 500 })
  }
}

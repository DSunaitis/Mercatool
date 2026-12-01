// GET /api/settings — configurações do portal (público, sem dados sensíveis)
// Usado pelo cliente para o nome do portal, banner global e estado dos módulos IA.
import { NextResponse } from 'next/server'
import { getPortalSettings } from '@/lib/settings'

export async function GET() {
  const settings = await getPortalSettings()
  return NextResponse.json({ settings })
}

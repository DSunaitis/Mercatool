// GET /api/auth/google/config — indica ao frontend o modo de login Google:
//   mode 'oauth'   → fluxo OAuth real (signIn('google') via next-auth/react)
//   mode 'sandbox' → consentimento simulado dentro da app (provider google-sandbox)
import { NextResponse } from 'next/server'
import { googleOAuthEnabled } from '@/lib/auth'

export async function GET() {
  return NextResponse.json({
    enabled: googleOAuthEnabled,
    mode: googleOAuthEnabled ? 'oauth' : 'sandbox',
  })
}

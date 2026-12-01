// Handler NextAuth v4 para App Router — /api/auth/*
// Rotas: signin, signout, session, providers, callback/google, csrf, etc.
import NextAuth from 'next-auth'
import { authOptions } from '@/lib/auth'

const handler = NextAuth(authOptions)

export { handler as GET, handler as POST }

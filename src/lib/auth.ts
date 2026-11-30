// ============================================================================
// Configuração NextAuth v4 — FASE: Acesso via Google
// ----------------------------------------------------------------------------
// Dois modos de operação:
//  1. OAuth real (produção): GOOGLE_CLIENT_ID + GOOGLE_CLIENT_SECRET definidos
//     no .env → fluxo OAuth 2.0 padrão (redirect URI: {NEXTAUTH_URL}/api/auth/callback/google)
//  2. Sandbox (demonstração): sem credenciais → provider "google-sandbox"
//     simula o consentimento do Google e cria/liga o utilizador com
//     provider='google' na base de dados (mesma lógica de negócio)
// ============================================================================
import type { NextAuthOptions } from 'next-auth'
import type { Provider } from 'next-auth/providers'
import GoogleProvider from 'next-auth/providers/google'
import CredentialsProvider from 'next-auth/providers/credentials'
import { db } from '@/lib/db'

export const googleOAuthEnabled = Boolean(
  process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET,
)

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

interface GoogleProfileLike {
  sub?: string
  email?: string
  email_verified?: boolean
  name?: string
  picture?: string
}

/** Cria ou atualiza o utilizador MercaTool a partir de um perfil Google */
async function upsertGoogleUser(profile: {
  email: string
  name?: string
  picture?: string
  sub?: string
  emailVerified?: boolean
}) {
  const email = profile.email.trim().toLowerCase()
  return db.user.upsert({
    where: { email },
    update: {
      provider: 'google',
      providerAccountId: profile.sub ?? `google:${email}`,
      image: profile.picture ?? null,
      ...(profile.name ? { name: profile.name } : {}),
      ...(profile.emailVerified ? { emailVerified: new Date() } : {}),
    },
    create: {
      email,
      name: profile.name?.trim() || email.split('@')[0],
      provider: 'google',
      providerAccountId: profile.sub ?? `google:${email}`,
      image: profile.picture ?? null,
      emailVerified: profile.emailVerified ? new Date() : null,
    },
  })
}

export const authOptions: NextAuthOptions = {
  secret: process.env.NEXTAUTH_SECRET,
  session: { strategy: 'jwt', maxAge: 30 * 24 * 60 * 60 },
  pages: { signIn: '/' }, // UI de login própria (LoginDialog + GoogleSignInDialog)
  providers: [
    ...(googleOAuthEnabled
      ? [
          GoogleProvider({
            clientId: process.env.GOOGLE_CLIENT_ID as string,
            clientSecret: process.env.GOOGLE_CLIENT_SECRET as string,
            authorization: { params: { prompt: 'select_account' } },
          }),
        ]
      : []),
    CredentialsProvider({
      id: 'google-sandbox',
      name: 'Google (sandbox)',
      credentials: {
        email: { label: 'Email', type: 'email' },
        name: { label: 'Nome', type: 'text' },
        avatar: { label: 'Avatar', type: 'text' },
      },
      async authorize(credentials) {
        // Sandbox desativado quando o OAuth real está configurado
        if (googleOAuthEnabled) return null
        const email = (credentials?.email ?? '').trim().toLowerCase()
        if (!EMAIL_RE.test(email)) return null
        const user = await upsertGoogleUser({
          email,
          name: credentials?.name,
          picture: credentials?.avatar,
          sub: `sandbox:${email}`,
        })
        return { id: user.id, email: user.email, name: user.name, image: user.image, role: user.role, provider: user.provider }
      },
    }),
  ] as Provider[],
  callbacks: {
    async signIn({ user, profile, account }) {
      // Fluxo OAuth real: sincroniza o perfil Google com a tabela users
      if (account?.provider === 'google' && profile) {
        const p = profile as GoogleProfileLike
        if (!p.email || !p.sub) return false
        await upsertGoogleUser({
          email: p.email,
          name: p.name,
          picture: p.picture,
          sub: p.sub,
          emailVerified: p.email_verified,
        })
      }
      return true
    },
    async jwt({ token, user, account }) {
      // Ao autenticar: resolve o utilizador na base de dados e guarda id/role
      if (user?.email) {
        const dbUser = await db.user.findUnique({ where: { email: user.email.toLowerCase() } })
        if (dbUser) {
          token.uid = dbUser.id
          token.role = dbUser.role
          token.provider = dbUser.provider
          if (dbUser.image) token.picture = dbUser.image
        }
      } else if (account?.provider) {
        token.provider = account.provider === 'google' ? 'google' : token.provider
      }
      return token
    },
    async session({ session, token }) {
      if (token.uid) {
        session.user.id = token.uid
        session.user.role = (token.role as string) ?? 'user'
        session.user.provider = (token.provider as string) ?? session.user.provider
      }
      return session
    },
  },
}

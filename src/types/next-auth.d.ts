// Augmentação de tipos NextAuth v4 — sessão com id/role do MercaTool
import { DefaultSession } from 'next-auth'

declare module 'next-auth' {
  interface Session {
    user: DefaultSession['user'] & {
      id: string
      role: string
      provider: string
    }
  }

  interface User {
    role?: string
    provider?: string
  }
}

declare module 'next-auth/jwt' {
  interface JWT {
    uid?: string
    role?: string
    provider?: string
  }
}

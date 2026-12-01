'use client'

// Diálogo de login/criar conta — email + Google (FASE: acesso via Google)
// Contas de administrador exigem palavra-passe (ex.: admin@mercatool.pt / admin2024)
import { useEffect, useRef, useState } from 'react'
import { signIn } from 'next-auth/react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { KeyRound, Loader2, Play, ShoppingBasket, ShieldCheck } from 'lucide-react'
import { api } from '@/lib/api'
import { GoogleIcon } from '@/components/mercatool/google-icon'
import { GoogleSignInDialog } from '@/components/mercatool/google-signin-dialog'
import type { HouseholdDTO, UserDTO } from '@/lib/types'

interface LoginDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  mode: 'login' | 'register'
  onAuthenticated: (user: UserDTO, household: HouseholdDTO | null) => void
  onDemo: () => Promise<void>
  demoLoading: boolean
  /** Abre automaticamente o fluxo Google (botão Google da landing) */
  autoGoogle?: boolean
  onAutoGoogleHandled?: () => void
}

type GoogleMode = 'oauth' | 'sandbox' | 'desconhecido'

/** Avatar SVG local (evita chamadas externas no sandbox) */
function googleAvatar(name: string): string {
  const initial = encodeURIComponent((name || 'U')[0].toUpperCase())
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='96' height='96'><rect width='96' height='96' rx='48' fill='%231a73e8'/><text x='48' y='63' font-family='Arial,Helvetica,sans-serif' font-size='44' fill='white' text-anchor='middle'>${initial}</text></svg>`
  return `data:image/svg+xml,${svg}`
}

interface MeResponse {
  user: UserDTO | null
  household: HouseholdDTO | null
  needsOnboarding: boolean
}

export function LoginDialog({
  open,
  onOpenChange,
  mode,
  onAuthenticated,
  onDemo,
  demoLoading,
  autoGoogle,
  onAutoGoogleHandled,
}: LoginDialogProps) {
  const [email, setEmail] = useState('')
  const [name, setName] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [googleMode, setGoogleMode] = useState<GoogleMode>('desconhecido')
  const [googleOpen, setGoogleOpen] = useState(false)
  const [googleLoading, setGoogleLoading] = useState(false)
  const autoHandled = useRef(false)

  const isRegister = mode === 'register'

  // Descobre o modo Google disponível (OAuth real ou sandbox)
  useEffect(() => {
    if (!open) return
    api
      .get<{ enabled: boolean; mode: 'oauth' | 'sandbox' }>('/api/auth/google/config')
      .then((cfg) => setGoogleMode(cfg.enabled ? 'oauth' : 'sandbox'))
      .catch(() => setGoogleMode('desconhecido'))
  }, [open])

  // Botão Google da landing → inicia o fluxo automaticamente
  useEffect(() => {
    if (open && autoGoogle && !autoHandled.current && googleMode !== 'desconhecido') {
      autoHandled.current = true
      onAutoGoogleHandled?.()
      void handleGoogle()
    }
  }, [open, autoGoogle, googleMode])

  async function handleGoogle() {
    setError(null)
    if (googleMode === 'oauth') {
      // OAuth real: redirect completo para o Google
      await signIn('google', { callbackUrl: '/' })
      return
    }
    if (googleMode === 'sandbox') {
      setGoogleOpen(true)
      return
    }
    setError('Google indisponível neste momento. Usa o email ou a demo.')
  }

  /** Finaliza o login Google (sandbox) e resolve a sessão MercaTool */
  async function completeGoogleSignIn(gmail: string, displayName: string) {
    setGoogleLoading(true)
    setError(null)
    try {
      const fallbackName = displayName || gmail.split('@')[0]
      const res = await signIn('google-sandbox', {
        redirect: false,
        email: gmail,
        name: fallbackName,
        avatar: googleAvatar(fallbackName),
      })
      if (res?.error) throw new Error('Não foi possível autenticar com o Google')
      const me = await api.get<MeResponse>('/api/auth/me')
      if (!me.user) throw new Error('Sessão Google não encontrada')
      onAuthenticated(me.user, me.household)
      setGoogleOpen(false)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro no login com Google')
    } finally {
      setGoogleLoading(false)
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    if (!email.includes('@')) {
      setError('Introduz um email válido')
      return
    }
    setLoading(true)
    try {
      const res = await api.post<{ user: UserDTO; household: HouseholdDTO | null; needsOnboarding: boolean }>(
        '/api/auth/login',
        { email, name, password },
      )
      onAuthenticated(res.user, res.household)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao iniciar sessão')
    } finally {
      setLoading(false)
    }
  }

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <span className="mb-1 flex size-10 items-center justify-center rounded-xl bg-emerald-600 text-white">
              <ShoppingBasket className="size-5" />
            </span>
            <DialogTitle>{isRegister ? 'Criar Conta' : 'Iniciar Sessão'}</DialogTitle>
            <DialogDescription>
              {isRegister
                ? 'Cria a tua conta com Google ou email e responde ao questionário IA para personalizar a tua casa.'
                : 'Entra com Google ou com o teu email MercaTool.'}
            </DialogDescription>
          </DialogHeader>

          {/* Google primeiro — acesso rápido */}
          <Button
            type="button"
            variant="outline"
            className="w-full gap-2.5"
            onClick={() => void handleGoogle()}
            disabled={googleLoading || googleMode === 'desconhecido'}
            aria-label="Continuar com Google"
          >
            {googleLoading ? <Loader2 className="size-4 animate-spin" /> : <GoogleIcon className="size-4.5" />}
            Continuar com Google
          </Button>

          <div className="relative">
            <div className="absolute inset-0 flex items-center">
              <span className="w-full border-t" />
            </div>
            <div className="relative flex justify-center">
              <span className="bg-background px-2 text-xs text-muted-foreground">ou com email</span>
            </div>
          </div>

          <form onSubmit={submit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="login-name">Nome</Label>
              <Input
                id="login-name"
                placeholder="O teu nome"
                value={name}
                onChange={(e) => setName(e.target.value)}
                autoComplete="name"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="login-email">Email</Label>
              <Input
                id="login-email"
                type="email"
                required
                placeholder="tu@email.pt"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="email"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="login-password" className="flex items-center gap-1.5">
                <KeyRound className="size-3.5 text-muted-foreground" /> Palavra-passe
                <span className="font-normal text-muted-foreground">(só para contas admin)</span>
              </Label>
              <Input
                id="login-password"
                type="password"
                placeholder=""
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
              />
            </div>
            {error && <p className="text-sm text-destructive">{error}</p>}
            <Button type="submit" className="w-full" disabled={loading}>
              {loading ? 'A processar...' : isRegister ? 'Criar Conta' : 'Entrar'}
            </Button>
          </form>

          <Button variant="secondary" className="w-full gap-2" onClick={onDemo} disabled={demoLoading}>
            <Play className="size-4" />
            {demoLoading ? 'A carregar...' : 'Experimentar Demo (dados de exemplo)'}
          </Button>

          {/* Contas de demonstração (para testes rápidos do RBAC e das funcionalidades) */}
          <details className="rounded-lg border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
            <summary className="cursor-pointer select-none font-medium text-foreground">Contas de demonstração</summary>
            <ul className="mt-2 space-y-1">
              <li className="flex items-center gap-1.5">
                <ShieldCheck className="size-3.5 text-emerald-600" />
                <span>
                  <span className="font-medium text-foreground">admin@mercatool.pt</span> · palavra-passe{' '}
                  <span className="font-mono text-foreground">admin2024</span> — menu Admin
                </span>
              </li>
              <li>
                <span className="font-medium text-foreground">joao@mercatool.pt</span> — utilizador
              </li>
              <li>
                <span className="font-medium text-foreground">maria@mercatool.pt</span> — utilizadora
              </li>
              <li>Google (sandbox): ana.santos@gmail.com ou joao.costa@gmail.com</li>
            </ul>
          </details>
        </DialogContent>
      </Dialog>

      {/* Consentimento Google simulado (sandbox) */}
      <GoogleSignInDialog
        open={googleOpen}
        onOpenChange={setGoogleOpen}
        onComplete={(gmail, gName) => void completeGoogleSignIn(gmail, gName)}
      />
    </>
  )
}

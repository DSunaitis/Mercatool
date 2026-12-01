'use client'

// Consentimento Google (modo sandbox) — simula accounts.google.com dentro da app.
// Usado apenas quando GOOGLE_CLIENT_ID/SECRET não estão configurados; com OAuth
// real o fluxo passa pelo ecrã oficial do Google e esta janela não é mostrada.
import { useState } from 'react'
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
import { Loader2 } from 'lucide-react'
import { GoogleIcon } from '@/components/mercatool/google-icon'

interface GoogleAccount {
  email: string
  name: string
}

const DEMO_ACCOUNTS: GoogleAccount[] = [
  { email: 'ana.santos@gmail.com', name: 'Ana Santos' },
  { email: 'joao.costa@gmail.com', name: 'João Costa' },
]

interface GoogleSignInDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onComplete: (userEmail: string, userName: string) => void
}

export function GoogleSignInDialog({ open, onOpenChange, onComplete }: GoogleSignInDialogProps) {
  const [busyEmail, setBusyEmail] = useState<string | null>(null)
  const [showOther, setShowOther] = useState(false)
  const [otherEmail, setOtherEmail] = useState('')
  const [otherName, setOtherName] = useState('')
  const [error, setError] = useState<string | null>(null)

  async function signInWith(email: string, name: string) {
    setError(null)
    setBusyEmail(email)
    try {
      onComplete(email, name)
    } finally {
      setBusyEmail(null)
    }
  }

  function submitOther(e: React.FormEvent) {
    e.preventDefault()
    if (!otherEmail.includes('@')) {
      setError('Introduz um email Gmail válido')
      return
    }
    void signInWith(otherEmail, otherName || otherEmail.split('@')[0])
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm rounded-2xl p-0" showCloseButton={false}>
        {/* Cabeçalho estilo accounts.google.com */}
        <div className="rounded-t-2xl border-b bg-white px-8 pb-8 pt-10 text-center dark:bg-white">
          <span className="mx-auto mb-4 flex size-11 items-center justify-center">
            <GoogleIcon className="size-9" />
          </span>
          <DialogHeader className="space-y-2 text-center">
            <DialogTitle className="text-[22px] font-normal text-[#202124]">Iniciar sessão</DialogTitle>
            <DialogDescription className="text-sm text-[#5f6368]">
              para continuar para <span className="font-medium text-[#1a73e8]">MercaTool AI</span>
            </DialogDescription>
          </DialogHeader>
        </div>

        {/* Lista de contas */}
        <div className="space-y-1 px-4 py-4">
          {DEMO_ACCOUNTS.map((acc) => (
            <button
              key={acc.email}
              onClick={() => void signInWith(acc.email, acc.name)}
              disabled={busyEmail !== null}
              className="flex min-h-14 w-full items-center gap-3 rounded-full px-4 py-2 text-left transition-colors hover:bg-muted disabled:opacity-60"
            >
              <span className="flex size-9 items-center justify-center rounded-full bg-[#1a73e8] text-sm font-medium text-white">
                {acc.name[0]}
              </span>
              <span className="min-w-0 flex-1 leading-tight">
                <span className="block truncate text-sm font-medium">{acc.name}</span>
                <span className="block truncate text-xs text-muted-foreground">{acc.email}</span>
              </span>
              {busyEmail === acc.email && <Loader2 className="size-4 animate-spin text-muted-foreground" />}
            </button>
          ))}

          {!showOther ? (
            <button
              onClick={() => setShowOther(true)}
              disabled={busyEmail !== null}
              className="flex min-h-14 w-full items-center gap-3 rounded-full px-4 py-2 text-left transition-colors hover:bg-muted disabled:opacity-60"
            >
              <span className="flex size-9 items-center justify-center rounded-full border border-muted-foreground/40 text-muted-foreground">
                <svg className="size-5" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                  <path d="M12 12a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9Zm0 2c-4 0-8 2-8 5v3h16v-3c0-3-4-5-8-5Z" />
                </svg>
              </span>
              <span className="text-sm text-muted-foreground">Utilizar outra conta</span>
            </button>
          ) : (
            <form onSubmit={submitOther} className="space-y-3 px-2 py-3">
              <div className="space-y-1.5">
                <Label htmlFor="google-other-email">O teu email</Label>
                <Input
                  id="google-other-email"
                  type="email"
                  placeholder="tu@gmail.com"
                  value={otherEmail}
                  onChange={(e) => setOtherEmail(e.target.value)}
                  autoFocus
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="google-other-name">Nome</Label>
                <Input
                  id="google-other-name"
                  placeholder="O teu nome"
                  value={otherName}
                  onChange={(e) => setOtherName(e.target.value)}
                />
              </div>
              {error && <p className="text-sm text-destructive">{error}</p>}
              <div className="flex items-center justify-end gap-2">
                <Button type="button" variant="ghost" size="sm" onClick={() => setShowOther(false)}>
                  Voltar
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  disabled={busyEmail !== null}
                  className="gap-2 bg-[#1a73e8] text-white hover:bg-[#1a73e8]/90"
                >
                  {busyEmail ? <Loader2 className="size-4 animate-spin" /> : null}
                  Entrar
                </Button>
              </div>
            </form>
          )}
        </div>

        <div className="rounded-b-2xl border-t px-6 py-3 text-center text-[11px] text-muted-foreground">
          Ambiente de demonstração — o OAuth real do Google ativa-se ao configurar
          <span className="font-mono"> GOOGLE_CLIENT_ID</span> e
          <span className="font-mono"> GOOGLE_CLIENT_SECRET</span>.
        </div>
      </DialogContent>
    </Dialog>
  )
}

'use client'

// MercaTool AI — orquestrador principal (SPA numa única rota)
import { useEffect, useState } from 'react'
import { signOut } from 'next-auth/react'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { ShoppingBasket } from 'lucide-react'
import { useAppStore, loadSession, saveSession, clearSession } from '@/lib/store'
import { api } from '@/lib/api'
import type { HouseholdDTO, PortalSettingsDTO, UserDTO } from '@/lib/types'
import { LandingView } from '@/components/mercatool/landing-view'
import { LoginDialog } from '@/components/mercatool/login-dialog'
import { OnboardingView } from '@/components/mercatool/onboarding-view'
import { AppShell } from '@/components/mercatool/app-shell'
import { DashboardView } from '@/components/mercatool/dashboard-view'
import { InventoryView } from '@/components/mercatool/inventory-view'
import { MealsView } from '@/components/mercatool/meals-view'
import { ShoppingView } from '@/components/mercatool/shopping-view'
import { StatsView } from '@/components/mercatool/stats-view'
import { IntelligenceView } from '@/components/mercatool/intelligence-view'
import { AssistantView } from '@/components/mercatool/assistant-view'
import { AdminView } from '@/components/mercatool/admin-view'
import { SettingsView } from '@/components/mercatool/settings-view'

export default function Page() {
  const { user, household, view, refreshKey, setUser, setHousehold, setPortalSettings, logout } = useAppStore()
  const [booting, setBooting] = useState(true)
  const [loginOpen, setLoginOpen] = useState(false)
  const [loginMode, setLoginMode] = useState<'login' | 'register'>('register')
  const [demoLoading, setDemoLoading] = useState(false)
  const [googleAuto, setGoogleAuto] = useState(false)

  // Hidratar sessão: a identidade vive numa cookie httpOnly assinada pelo
  // servidor (login email/demo) ou na sessão NextAuth (Google). O localStorage
  // é apenas uma sugestão — nunca re-autentica com o email isolado.
  useEffect(() => {
    api
      .get<{ settings: PortalSettingsDTO }>('/api/settings')
      .then((res) => setPortalSettings(res.settings))
      .catch(() => undefined)

    api
      .get<{ user: UserDTO | null; household: HouseholdDTO | null }>('/api/auth/me')
      .then((res) => {
        if (res.user) {
          setUser(res.user)
          setHousehold(res.household)
          saveSession(res.user)
        } else if (loadSession()) {
          // Cookie expirada/inválida — a sessão local já não é válida
          clearSession()
        }
      })
      .catch(() => undefined)
      .finally(() => setBooting(false))
  }, [setUser, setHousehold, setPortalSettings])

  function handleAuthenticated(u: UserDTO, hh: HouseholdDTO | null) {
    setUser(u)
    setHousehold(hh)
    saveSession(u)
    setLoginOpen(false)
  }

  async function startDemo() {
    setDemoLoading(true)
    try {
      const res = await api.post<{ user: UserDTO; household: HouseholdDTO }>('/api/demo')
      setUser(res.user)
      setHousehold(res.household)
      saveSession(res.user)
      setLoginOpen(false)
    } catch {
      // toast tratado na landing; aqui garante apenas o fim do loading
    } finally {
      setDemoLoading(false)
    }
  }

  async function handleLogout() {
    clearSession()
    // termina a sessão do servidor (cookie assinada) e a NextAuth (Google)
    try {
      await api.post<{ ok: boolean }>('/api/auth/logout')
    } catch {
      /* noop */
    }
    void signOut({ redirect: false }).catch(() => undefined)
    logout()
  }

  function openGoogleLogin() {
    setLoginMode('login')
    setGoogleAuto(true)
    setLoginOpen(true)
  }

  // Splash de arranque
  if (booting) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-background">
        <span className="flex size-14 items-center justify-center rounded-2xl bg-emerald-600 text-white">
          <ShoppingBasket className="size-7" />
        </span>
        <p className="font-bold text-lg">MercaTool AI</p>
        <div className="w-48 space-y-2">
          <Skeleton className="h-3 w-full" />
          <Skeleton className="h-3 w-2/3" />
        </div>
      </div>
    )
  }

  // Sem sessão → landing + dialogs
  if (!user) {
    return (
      <>
        <LandingView
          onLoginOpen={() => {
            setLoginMode('login')
            setLoginOpen(true)
          }}
          onRegisterOpen={() => {
            setLoginMode('register')
            setLoginOpen(true)
          }}
          onGoogleOpen={openGoogleLogin}
        />
        <LoginDialog
          open={loginOpen}
          onOpenChange={setLoginOpen}
          mode={loginMode}
          onAuthenticated={handleAuthenticated}
          onDemo={startDemo}
          demoLoading={demoLoading}
          autoGoogle={googleAuto}
          onAutoGoogleHandled={() => setGoogleAuto(false)}
        />
      </>
    )
  }

  // Sessão sem agregado → onboarding
  if (!household) {
    return <OnboardingView email={user.email} name={user.name ?? ''} onDone={handleAuthenticated} />
  }

  // App principal
  return (
    <AppShell onLogout={handleLogout}>
      {view === 'dashboard' && <DashboardView refreshKey={refreshKey} />}
      {view === 'inventory' && <InventoryView refreshKey={refreshKey} />}
      {view === 'meals' && <MealsView refreshKey={refreshKey} />}
      {view === 'shopping' && <ShoppingView refreshKey={refreshKey} />}
      {view === 'stats' && <StatsView refreshKey={refreshKey} />}
      {view === 'intelligence' && <IntelligenceView refreshKey={refreshKey} />}
      {view === 'assistant' && <AssistantView refreshKey={refreshKey} />}
      {view === 'admin' && user.role === 'admin' && <AdminView refreshKey={refreshKey} />}
      {view === 'settings' && <SettingsView onLogout={handleLogout} />}
    </AppShell>
  )
}

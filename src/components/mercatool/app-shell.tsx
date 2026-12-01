'use client'

// Estrutura principal da app: sidebar desktop, header mobile, bottom nav mobile
// RBAC: o item "Admin" só aparece para utilizadores com role='admin'.
// Plataforma participativa: sem planos — apenas user comum e admin.
// O Comparador está oculto da estrutura (menu removido).
import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet'
import { useAppStore } from '@/lib/store'
import { trackEvent } from '@/lib/track'
import type { View } from '@/lib/types'
import {
  LayoutDashboard,
  Refrigerator,
  UtensilsCrossed,
  ShoppingBasket,
  LineChart,
  BrainCircuit,
  Bot,
  Settings,
  ShieldCheck,
  Menu,
  LogOut,
  ShoppingBag,
  Megaphone,
} from 'lucide-react'

const NAV_ITEMS: { view: View; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { view: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { view: 'inventory', label: 'Inventário', icon: Refrigerator },
  { view: 'meals', label: 'Refeições', icon: UtensilsCrossed },
  { view: 'shopping', label: 'Lista Compras', icon: ShoppingBag },
  { view: 'stats', label: 'Estatísticas', icon: LineChart },
  { view: 'intelligence', label: 'Inteligência', icon: BrainCircuit },
  { view: 'assistant', label: 'Assistente IA', icon: Bot },
  { view: 'settings', label: 'Configurações', icon: Settings },
]

const ADMIN_ITEM: { view: View; label: string; icon: React.ComponentType<{ className?: string }> } = {
  view: 'admin',
  label: 'Admin',
  icon: ShieldCheck,
}

const MOBILE_NAV = NAV_ITEMS.slice(0, 5)

interface AppShellProps {
  children: React.ReactNode
  onLogout: () => void
}

export function AppShell({ children, onLogout }: AppShellProps) {
  const { view, setView, user, portalSettings } = useAppStore()
  const [menuOpen, setMenuOpen] = useState(false)

  const siteName = portalSettings?.siteName?.trim() || 'MercaTool AI'
  const banner = portalSettings?.banner?.trim() ?? ''
  const isAdmin = user?.role === 'admin'
  // Menu Admin visível apenas para administradores (oculto para user comum/premium)
  const navItems = isAdmin ? [...NAV_ITEMS, ADMIN_ITEM] : NAV_ITEMS

  // Guarda: se um não-admin conseguir chegar à vista admin, volta ao dashboard
  useEffect(() => {
    if (view === 'admin' && !isAdmin) setView('dashboard')
  }, [view, isAdmin, setView])

  // Event Tracking: acesso ao painel admin
  useEffect(() => {
    if (isAdmin && view === 'admin') trackEvent('admin_access', 'menu principal')
  }, [isAdmin, view])

  function goTo(v: View) {
    setView(v)
    setMenuOpen(false)
  }

  return (
    <div className="flex min-h-screen bg-muted/30">
      {/* Sidebar desktop */}
      <aside className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col bg-sidebar text-sidebar-foreground md:flex">
        <div className="flex items-center gap-2.5 px-5 py-5">
          <span className="flex size-9 items-center justify-center rounded-xl bg-sidebar-primary text-sidebar-primary-foreground">
            <ShoppingBasket className="size-5" />
          </span>
          <div className="leading-tight">
            <p className="font-bold tracking-tight">{siteName}</p>
            <p className="text-[11px] text-sidebar-foreground/60">MVP 1.0</p>
          </div>
        </div>

        <nav className="flex-1 space-y-1 px-3" aria-label="Menu principal">
          {navItems.map((item) => {
            const active = view === item.view
            return (
              <button
                key={item.view}
                onClick={() => goTo(item.view)}
                className={`flex min-h-11 w-full items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors ${
                  active
                    ? 'bg-sidebar-primary font-medium text-sidebar-primary-foreground'
                    : 'text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground'
                }`}
                aria-current={active ? 'page' : undefined}
              >
                <item.icon className="size-4.5" />
                {item.label}
              </button>
            )
          })}
        </nav>

        <div className="border-t border-sidebar-border p-4">
          <div className="flex items-center gap-2.5">
            <Avatar className="size-9">
              {user?.image ? <AvatarImage src={user.image} alt={`Avatar de ${user?.name ?? 'utilizador'}`} /> : null}
              <AvatarFallback className="bg-sidebar-accent text-sm font-bold uppercase">
                {user?.name?.[0] ?? 'U'}
              </AvatarFallback>
            </Avatar>
            <div className="min-w-0 flex-1 leading-tight">
              <p className="truncate text-sm font-medium">{user?.name ?? 'Utilizador'}</p>
              <p className="truncate text-[11px] text-sidebar-foreground/60">
                {user?.email}
                {user?.provider === 'google' ? ' · Google' : ''}
              </p>
            </div>
          </div>
          <div className="mt-3 flex items-center justify-between">
            {isAdmin ? (
              <Badge className="gap-1 bg-foreground text-background" title="Conta de administrador">
                <ShieldCheck className="size-3" /> Admin
              </Badge>
            ) : (
              <Badge className="bg-sidebar-accent text-sidebar-foreground">Utilizador</Badge>
            )}
            <button
              onClick={onLogout}
              className="flex min-h-11 items-center gap-1.5 rounded-lg px-2 py-1 text-xs text-sidebar-foreground/70 transition-colors hover:text-sidebar-foreground"
              aria-label="Terminar sessão"
            >
              <LogOut className="size-3.5" /> Sair
            </button>
          </div>
        </div>
      </aside>

      {/* Área principal */}
      <div className="flex min-h-screen w-full flex-1 flex-col md:pl-0">
        {/* Header mobile */}
        <header className="sticky top-0 z-40 flex h-14 items-center justify-between border-b bg-background/90 px-4 backdrop-blur md:hidden">
          <div className="flex items-center gap-2">
            <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
              <SheetTrigger asChild>
                <Button variant="ghost" size="icon" className="size-11" aria-label="Abrir menu">
                  <Menu className="size-5" />
                </Button>
              </SheetTrigger>
              <SheetContent side="left" className="w-64 bg-sidebar text-sidebar-foreground p-0">
                <SheetHeader className="px-5 py-5">
                  <SheetTitle className="flex items-center gap-2.5 text-sidebar-foreground">
                    <span className="flex size-9 items-center justify-center rounded-xl bg-sidebar-primary text-sidebar-primary-foreground">
                      <ShoppingBasket className="size-5" />
                    </span>
                    {siteName}
                  </SheetTitle>
                </SheetHeader>
                <nav className="space-y-1 px-3" aria-label="Menu mobile">
                  {navItems.map((item) => {
                    const active = view === item.view
                    return (
                      <button
                        key={item.view}
                        onClick={() => goTo(item.view)}
                        className={`flex min-h-11 w-full items-center gap-3 rounded-lg px-3 py-2 text-sm ${
                          active
                            ? 'bg-sidebar-primary font-medium text-sidebar-primary-foreground'
                            : 'text-sidebar-foreground/80 hover:bg-sidebar-accent'
                        }`}
                      >
                        <item.icon className="size-4.5" />
                        {item.label}
                      </button>
                    )
                  })}
                </nav>
                <div className="absolute inset-x-0 bottom-0 border-t border-sidebar-border p-4">
                  <div className="flex items-center gap-2.5">
                    <Avatar className="size-8">
                      {user?.image ? <AvatarImage src={user.image} alt={`Avatar de ${user?.name ?? 'utilizador'}`} /> : null}
                      <AvatarFallback className="bg-sidebar-accent text-xs font-bold uppercase">
                        {user?.name?.[0] ?? 'U'}
                      </AvatarFallback>
                    </Avatar>
                    <div className="min-w-0 flex-1 leading-tight">
                      <p className="truncate text-sm font-medium">{user?.name}</p>
                      <p className="truncate text-xs text-sidebar-foreground/60">
                        {user?.email}
                        {user?.provider === 'google' ? ' · Google' : ''}
                      </p>
                    </div>
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={onLogout}
                    className="mt-2 gap-1.5 text-sidebar-foreground/70"
                  >
                    <LogOut className="size-3.5" /> Sair
                  </Button>
                </div>
              </SheetContent>
            </Sheet>
            <span className="flex items-center gap-2 font-bold">
              <span className="flex size-7 items-center justify-center rounded-lg bg-emerald-600 text-white">
                <ShoppingBasket className="size-4" />
              </span>
              {siteName}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            {isAdmin ? (
              <Badge className="gap-1 bg-foreground text-background" title="Conta de administrador">
                <ShieldCheck className="size-3" />
              </Badge>
            ) : null}
          </div>
        </header>

        {/* Banner global configurado no painel admin */}
        {banner ? (
          <div role="alert" className="flex items-center gap-2 border-b border-amber-200 bg-amber-50 px-4 py-2 text-sm text-amber-900 md:px-6">
            <Megaphone className="size-4 shrink-0 text-amber-600" />
            <span className="min-w-0 flex-1">{banner}</span>
          </div>
        ) : null}

        {/* Conteúdo */}
        <main className="flex-1 pb-20 md:pb-8">{children}</main>
      </div>

      {/* Bottom nav mobile */}
      <nav
        className="fixed inset-x-0 bottom-0 z-40 flex border-t bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
        aria-label="Navegação inferior"
      >
        {MOBILE_NAV.map((item) => {
          const active = view === item.view
          return (
            <button
              key={item.view}
              onClick={() => goTo(item.view)}
              className={`flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 text-[10px] ${
                active ? 'font-semibold text-emerald-600 dark:text-emerald-400' : 'text-muted-foreground'
              }`}
              aria-current={active ? 'page' : undefined}
            >
              <item.icon className="size-5" />
              {item.label.split(' ')[0]}
            </button>
          )
        })}
      </nav>
    </div>
  )
}

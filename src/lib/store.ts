// Store global MercaTool AI (Zustand)
import { create } from 'zustand'
import type { HouseholdDTO, PortalSettingsDTO, UserDTO, View } from '@/lib/types'

interface AppState {
  user: UserDTO | null
  household: HouseholdDTO | null
  view: View
  refreshKey: number
  hydrated: boolean
  /** Configurações do portal (nome, banner, gates de IA) — null = ainda não carregadas */
  portalSettings: PortalSettingsDTO | null
  setPortalSettings: (s: PortalSettingsDTO | null) => void
  setUser: (user: UserDTO | null) => void
  setHousehold: (hh: HouseholdDTO | null) => void
  setView: (view: View) => void
  refresh: () => void
  logout: () => void
}

export const useAppStore = create<AppState>((set) => ({
  user: null,
  household: null,
  view: 'dashboard',
  refreshKey: 0,
  hydrated: false,
  portalSettings: null,
  setPortalSettings: (portalSettings) => set({ portalSettings }),
  setUser: (user) => set({ user, hydrated: true }),
  setHousehold: (household) => set({ household }),
  setView: (view) => set({ view }),
  refresh: () => set((s) => ({ refreshKey: s.refreshKey + 1 })),
  logout: () => set({ user: null, household: null, view: 'dashboard', hydrated: true }),
}))

// Persistência simples do utilizador em localStorage (sessão MVP)
const STORAGE_KEY = 'mercatool.session'

export function saveSession(user: UserDTO) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(user))
  } catch {
    /* noop */
  }
}

export function clearSession() {
  try {
    localStorage.removeItem(STORAGE_KEY)
  } catch {
    /* noop */
  }
}

export function loadSession(): UserDTO | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    return raw ? (JSON.parse(raw) as UserDTO) : null
  } catch {
    return null
  }
}

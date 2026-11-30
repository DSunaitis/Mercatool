'use client'

// FASE 2.3 — Hook de preferências (mercado principal + popups de ajuda)
import { useCallback, useEffect, useState } from 'react'
import { api } from '@/lib/api'
import type { HelpKey, PreferencesDTO } from '@/lib/types'

export function usePreferences(householdId: string | null | undefined) {
  const [prefs, setPrefs] = useState<PreferencesDTO | null>(null)

  useEffect(() => {
    if (!householdId) return
    let cancelled = false
    api
      .get<PreferencesDTO>(`/api/preferences?householdId=${householdId}`)
      .then((p) => {
        if (!cancelled) setPrefs(p)
      })
      .catch(() => {
        /* preferências opcionais */
      })
    return () => {
      cancelled = true
    }
  }, [householdId])

  const update = useCallback(
    async (patch: Partial<PreferencesDTO> & { preferredMarketId?: string | null }) => {
      if (!householdId) return
      try {
        const next = await api.patch<PreferencesDTO>('/api/preferences', {
          householdId,
          ...patch,
        })
        setPrefs(next)
      } catch {
        /* silencioso: popups não são críticos */
      }
    },
    [householdId],
  )

  const saveHelp = useCallback(
    (key: HelpKey, value: boolean) => {
      void update({ [key]: value } as Partial<PreferencesDTO>)
    },
    [update],
  )

  return { prefs, update, saveHelp }
}

// Verifica se um popup deve ser mostrado: BD (prefs) + localStorage
export function shouldShowHelp(
  prefs: PreferencesDTO | null,
  key: HelpKey,
  storageKey: string,
): boolean {
  if (prefs && !prefs[key]) return false
  try {
    if (localStorage.getItem(storageKey) === '1') return false
  } catch {
    /* noop */
  }
  return true
}

// Event Tracking (módulo Events) — cliente leve fire-and-forget
// Os eventos alimentam os analíticos do painel admin (contagem por tipo + feed).
import { api } from '@/lib/api'
import { useAppStore } from '@/lib/store'

export type TrackType =
  | 'login'
  | 'plan_change'
  | 'compare'
  | 'optimal'
  | 'recipe_view'
  | 'chef_recipe_view'
  | 'list_generated'
  | 'meal_completed'
  | 'admin_access'
  | 'role_change'
  | 'settings_update'
  | 'market_update'
  | 'view'

export function trackEvent(type: TrackType, detail?: string) {
  const userId = useAppStore.getState().user?.id
  api
    .post<{ ok: boolean }>('/api/events', { userId, type, detail })
    .catch(() => undefined)
}

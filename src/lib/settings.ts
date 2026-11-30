// ============================================================================
// Configurações do Portal (painel admin) — MercaTool AI
// ----------------------------------------------------------------------------
// Guardadas na tabela PortalSetting (chave única 'portal', valor JSON).
// As configurações controlam o portal (nome, banner) e o módulo de Inteligência
// (activação de IA, dias de aviso, lista semanal automática).
// Plataforma participativa: sem planos — todos os utilizadores registados têm
// acesso completo.
// ============================================================================

export interface PortalSettings {
  // ---------- Portal ----------
  siteName: string // nome apresentado no header da aplicação
  tagline: string // lema da plataforma
  banner: string // aviso global no topo da app ('' = desativado)
  expiringDays: number // dias de antecedência do aviso "a expirar"
  weeklyAutoList: boolean // gerar lista semanal automática
  defaultHelpPopups: boolean // popups de ajuda ativos para novos utilizadores
  // ---------- Inteligência ----------
  aiAssistantEnabled: boolean // Assistente IA (chat)
  aiInsightsEnabled: boolean // Insights de poupança (dashboard/comparador)
  aiRecipesEnabled: boolean // Sugestões de receitas IA
  predictionsEnabled: boolean // Previsões de reposição (Estatísticas)
}

export const PORTAL_SETTINGS_DEFAULTS: PortalSettings = {
  siteName: 'MercaTool AI',
  tagline: 'Saiba o que tem. Saiba o que cozinhar. Saiba o que comprar.',
  banner: '',
  expiringDays: 5,
  weeklyAutoList: true,
  defaultHelpPopups: true,
  aiAssistantEnabled: true,
  aiInsightsEnabled: true,
  aiRecipesEnabled: true,
  predictionsEnabled: true,
}

const SETTINGS_KEY = 'portal'

function clampSettings(input: Partial<PortalSettings>): PortalSettings {
  const clampInt = (v: unknown, min: number, max: number, fallback: number) => {
    const n = Math.round(Number(v))
    if (!Number.isFinite(n)) return fallback
    return Math.min(max, Math.max(min, n))
  }
  return {
    siteName: (input.siteName ?? PORTAL_SETTINGS_DEFAULTS.siteName).toString().trim().slice(0, 60) || PORTAL_SETTINGS_DEFAULTS.siteName,
    tagline: (input.tagline ?? PORTAL_SETTINGS_DEFAULTS.tagline).toString().trim().slice(0, 140),
    banner: (input.banner ?? PORTAL_SETTINGS_DEFAULTS.banner).toString().slice(0, 200),
    expiringDays: clampInt(input.expiringDays, 1, 30, PORTAL_SETTINGS_DEFAULTS.expiringDays),
    weeklyAutoList: input.weeklyAutoList ?? PORTAL_SETTINGS_DEFAULTS.weeklyAutoList,
    defaultHelpPopups: input.defaultHelpPopups ?? PORTAL_SETTINGS_DEFAULTS.defaultHelpPopups,
    aiAssistantEnabled: input.aiAssistantEnabled ?? PORTAL_SETTINGS_DEFAULTS.aiAssistantEnabled,
    aiInsightsEnabled: input.aiInsightsEnabled ?? PORTAL_SETTINGS_DEFAULTS.aiInsightsEnabled,
    aiRecipesEnabled: input.aiRecipesEnabled ?? PORTAL_SETTINGS_DEFAULTS.aiRecipesEnabled,
    predictionsEnabled: input.predictionsEnabled ?? PORTAL_SETTINGS_DEFAULTS.predictionsEnabled,
  }
}

/** Lê as configurações do portal (merge com defaults). Chamada no servidor. */
export async function getPortalSettings(): Promise<PortalSettings> {
  try {
    const { db } = await import('@/lib/db')
    const row = await db.portalSetting.findUnique({ where: { key: SETTINGS_KEY } })
    if (!row) return { ...PORTAL_SETTINGS_DEFAULTS }
    const parsed = JSON.parse(row.value) as Partial<PortalSettings>
    return clampSettings(parsed)
  } catch {
    return { ...PORTAL_SETTINGS_DEFAULTS }
  }
}

/** Atualiza as configurações do portal (merge parcial) e devolve o resultado. */
export async function updatePortalSettings(patch: Partial<PortalSettings>): Promise<PortalSettings> {
  const current = await getPortalSettings()
  const next = clampSettings({ ...current, ...patch })
  const { db } = await import('@/lib/db')
  await db.portalSetting.upsert({
    where: { key: SETTINGS_KEY },
    update: { value: JSON.stringify(next) },
    create: { key: SETTINGS_KEY, value: JSON.stringify(next) },
  })
  return next
}

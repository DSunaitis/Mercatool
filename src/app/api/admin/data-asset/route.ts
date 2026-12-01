// GET /api/admin/data-asset — Ativo de Dados da plataforma (FASE 3.0)
// Visão Enterprise/Observatório: event sourcing, knowledge graph, feature store
// e os 4 scores agregados. RBAC: admin via sessão.
import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { requireAdmin, trackAdminAccess } from '@/lib/admin-guard'
import type { DataAssetDTO } from '@/lib/types'

const DOMAIN_EVENT_LABELS: Record<string, string> = {
  purchase_registered: 'Compra registada',
  price_changed: 'Preço alterado',
  recipe_cooked: 'Refeição cozinhada',
  pantry_consumed: 'Consumo de despensa',
  waste_registered: 'Desperdício registado',
  shopping_completed: 'Compra concluída',
  list_generated: 'Lista gerada',
}

const RELATION_LABELS: Record<string, string> = {
  tem_membro: 'tem membro',
  armazena: 'armazena',
  consome: 'consome',
  desperdica: 'desperdiça',
  pertence_a: 'pertence a',
  planeia: 'planeia',
  utiliza: 'utiliza',
  gera_despesa: 'gera despesa',
  compra_em: 'compra em',
  tem_promocao: 'tem promoção',
  afeta: 'afeta preço',
}

const ROADMAP: DataAssetDTO['roadmap'] = [
  {
    phase: '3.0',
    title: 'Fundação do Ativo de Dados (em produção)',
    description:
      'Event Sourcing parcial, Household Knowledge Graph, 4 Scores e Feature Store — a base que diferencia o Data Warehouse de "mais um DW".',
    status: 'concluido',
  },
  {
    phase: '3.1',
    title: 'Data Products & Relatórios Premium',
    description:
      'Relatórios dos 4 scores como produto pagável, segmentação de agregados e benchmarking alimentar por perfil de casa.',
    status: 'em_curso',
  },
  {
    phase: '3.2',
    title: 'APIs de Dados & Observatório Nacional',
    description:
      'APIs públicas/licenciadas de preços, consumo e desperdício alimentar; observatório com dados agregados anónimos.',
    status: 'planeado',
  },
  {
    phase: '3.3',
    title: 'SaaS Enterprise',
    description:
      'Dashboards para retalhistas, marcas e entidades públicas: elasticidade, penetração de marca, eficácia promocional e forecast nacional.',
    status: 'planeado',
  },
]

export async function GET(req: Request) {
  try {
    const guard = await requireAdmin(req)
    if (!guard.ok) return guard.response
    trackAdminAccess(guard.userId, '/api/admin/data-asset')

    const since7 = new Date(Date.now() - 7 * 86400000)

    const [
      eventTotal,
      eventsByTypeRaw,
      eventsLast7,
      edgeTotal,
      edgesByRelationRaw,
      householdCount,
      featureTotal,
      featuresByEntity,
      distinctFeatureKeysRaw,
      scoreSnapshots,
      scoreAverages,
      bandsRaw,
    ] = await Promise.all([
      db.domainEvent.count(),
      db.domainEvent.groupBy({ by: ['type'], _count: { _all: true } }),
      db.domainEvent.count({ where: { occurredAt: { gte: since7 } } }),
      db.knowledgeEdge.count(),
      db.knowledgeEdge.groupBy({ by: ['relation'], _count: { _all: true } }),
      db.household.count(),
      db.featureSnapshot.count(),
      db.featureSnapshot.groupBy({ by: ['entityType'], _count: { _all: true } }),
      db.featureSnapshot.groupBy({ by: ['featureKey'], _count: { _all: true } }),
      db.scoreSnapshot.count(),
      db.scoreSnapshot.aggregate({
        _avg: { financial: true, food: true, sustainability: true, resilience: true },
      }),
      db.scoreSnapshot.groupBy({ by: ['band'], _count: { _all: true } }),
    ])

    const dto: DataAssetDTO = {
      generatedAt: new Date().toISOString(),
      households: householdCount,
      domainEvents: {
        total: eventTotal,
        last7Days: eventsLast7,
        byType: eventsByTypeRaw
          .map((g) => ({
            type: g.type,
            label: DOMAIN_EVENT_LABELS[g.type] ?? g.type,
            count: g._count._all,
          }))
          .sort((a, b) => b.count - a.count),
      },
      knowledgeGraph: {
        totalEdges: edgeTotal,
        avgEdgesPerHousehold: householdCount > 0 ? Math.round(edgeTotal / householdCount) : 0,
        byRelation: edgesByRelationRaw
          .map((g) => ({
            relation: g.relation,
            label: RELATION_LABELS[g.relation] ?? g.relation,
            count: g._count._all,
          }))
          .sort((a, b) => b.count - a.count),
      },
      features: {
        total: featureTotal,
        byEntity: {
          household: featuresByEntity.find((g) => g.entityType === 'household')?._count._all ?? 0,
          ingredient: featuresByEntity.find((g) => g.entityType === 'ingredient')?._count._all ?? 0,
          market: featuresByEntity.find((g) => g.entityType === 'market')?._count._all ?? 0,
        },
        distinctKeys: distinctFeatureKeysRaw.length,
      },
      scores: {
        snapshots: scoreSnapshots,
        avgFinancial: Math.round(scoreAverages._avg.financial ?? 0),
        avgFood: Math.round(scoreAverages._avg.food ?? 0),
        avgSustainability: Math.round(scoreAverages._avg.sustainability ?? 0),
        avgResilience: Math.round(scoreAverages._avg.resilience ?? 0),
        bandDistribution: bandsRaw
          .map((g) => ({ band: g.band, count: g._count._all }))
          .sort((a, b) => b.count - a.count),
      },
      roadmap: ROADMAP,
    }

    return NextResponse.json(dto)
  } catch (e) {
    console.error('[admin/data-asset]', e)
    return NextResponse.json({ error: 'Erro ao carregar o ativo de dados' }, { status: 500 })
  }
}

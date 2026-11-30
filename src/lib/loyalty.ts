// Cartões de Fidelização — metadados dos programas por mercado (PT)
// Estrutura pronta para a integração: a sincronização automática de descontos/cupões
// será ativada numa NOVA FASE. Até lá, o utilizador regista o cartão (status 'registado').
import type { LoyaltyProgramDTO } from '@/lib/types'

export const LOYALTY_PROGRAMS: Record<string, LoyaltyProgramDTO> = {
  continente: {
    program: 'Cartão Continente',
    description: 'Acumula pontos Continente e beneficia de descontos diretos na fatura.',
    benefits: [
      'Pontos Continente em todas as compras',
      'Descontos personalizados na fatura',
      'Cashback em combustível e Bombonerie',
    ],
  },
  pingodoce: {
    program: 'Cartão Poupa Mais',
    description: 'Cupões semanais e descontos personalizados no Pingo Doce.',
    benefits: [
      'Cupões Poupa Mais semanais',
      'Descontos nos teus produtos favoritos',
      'Promoções exclusivas de sócio',
    ],
  },
  auchan: {
    program: 'Cartão Auchan',
    description: 'Descontos imediatos e acumulação de valor em cada compra.',
    benefits: ['Desconto imediato na caixa', 'Acumulação de valor', 'Ofertas de aniversário'],
  },
  lidl: {
    program: 'Lidl Plus',
    description: 'Cupões, folhetos interativos e prémios na app Lidl Plus.',
    benefits: ['Cupões desbloqueáveis', 'Raspadinha digital semanal', 'Preços Lidl Plus exclusivos'],
  },
  intermarche: {
    program: 'Cartão Sócio Intermarché',
    description: 'Ofertas de sócio e descontos em produtos seleccionados.',
    benefits: ['Preços de sócio', 'Acumulação de desconto', 'Campanhas mensais'],
  },
  elcorteingles: {
    program: 'Cartão El Corte Inglés',
    description: 'Pontos em alimentação e em todas as áreas do El Corte Inglés.',
    benefits: ['Pontos multi-área', 'Entregas grátis acima do mínimo', 'Campanhas pontuação dupla'],
  },
}

/** Slugs de mercados sem cartão de fidelização próprio */
export const LOYALTY_UNAVAILABLE_NOTE: Record<string, string> = {
  mercadona: 'A Mercadona não tem cartão de fidelização em Portugal — preços baixos todos os dias.',
  aldi: 'A Aldi não tem cartão de fidelização — poupança garantida nos preços de prateleira.',
  spar: 'A SPAR ainda não disponibilizou programa de fidelização para integração.',
}

export function loyaltyProgramForSlug(slug: string | null | undefined): LoyaltyProgramDTO | null {
  if (!slug) return null
  return LOYALTY_PROGRAMS[slug] ?? null
}

export function loyaltyUnavailableNote(slug: string | null | undefined): string | null {
  if (!slug) return null
  return LOYALTY_UNAVAILABLE_NOTE[slug] ?? null
}

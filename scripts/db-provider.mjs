#!/usr/bin/env node
// ============================================================================
// MercaTool — Switch do provider do Prisma (SQLite <-> PostgreSQL/Neon)
//
// O schema do MercaTool é único; apenas o bloco `datasource` muda:
//   - sqlite      → desenvolvimento local / sandbox / CI (ficheiro .db)
//   - postgresql  → produção (Neon) na Vercel
//
// Quando o provider é postgresql, adiciona-se `directUrl` (NECESSÁRIO no Neon:
// as migrations/db push devem usar a connection string DIRECT, sem PgBouncer;
// o runtime usa DATABASE_URL, pooled).
//
// Antes de alternar para postgresql, valida as env vars do Neon
// (DATABASE_URL obrigatória; DIRECT_DATABASE_URL recomendada) e falha cedo
// com instruções exatas — evita o erro opaco P1012 no meio do build Vercel.
//
// Uso:
//   node scripts/db-provider.mjs              → mostra o provider atual
//   node scripts/db-provider.mjs sqlite       → muda para SQLite
//   node scripts/db-provider.mjs postgresql   → muda para PostgreSQL/Neon
//
// Nota: a mutação do schema é segura — em CI/Vercel o container é efémero e
// em dev local o git permite reverter (o ficheiro está versionado).
// ============================================================================

import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'

const SCHEMA_PATH = resolve(process.cwd(), 'prisma/schema.prisma')

const DATASOURCE_SQLITE = `datasource db {
  provider = "sqlite"
  url      = env("DATABASE_URL")
}`

const DATASOURCE_POSTGRES = (withDirectUrl) => `datasource db {
  provider  = "postgresql"
  url       = env("DATABASE_URL")${withDirectUrl ? `\n  directUrl = env("DIRECT_DATABASE_URL")` : ''}
}`

function currentProvider(schema) {
  const match = schema.match(/datasource\s+db\s*\{[^}]*provider\s*=\s*"([^"]+)"/)
  return match ? match[1] : null
}

const schema = readFileSync(SCHEMA_PATH, 'utf8')
const target = process.argv[2]?.toLowerCase()

if (!target) {
  console.log(`Provider atual: ${currentProvider(schema) ?? 'desconhecido'}`)
  process.exit(0)
}

if (!['sqlite', 'postgresql'].includes(target)) {
  console.error(`Provider inválido: "${target}". Usar "sqlite" ou "postgresql".`)
  process.exit(1)
}

// ---------------------------------------------------------------------------
// Validação das env vars do Neon (apenas para postgresql). Falha cedo com
// instruções exatas em vez do erro opaco P1012 do `prisma db push`.
// ---------------------------------------------------------------------------
if (target === 'postgresql') {
  const problems = []
  const dbUrl = process.env.DATABASE_URL

  if (!dbUrl) {
    problems.push('DATABASE_URL não está definida no ambiente de build.')
  } else {
    if (!/^postgres(ql)?:\/\//.test(dbUrl)) {
      problems.push(`DATABASE_URL deve começar por "postgresql://" (começa por "${dbUrl.slice(0, 14)}...") — cole a connection string PostgreSQL do Neon, não a SQLite local.`)
    }
    const afterScheme = dbUrl.replace(/^postgres(ql)?:\/\//, '')
    const hostPart = afterScheme.split('@').pop() ?? ''
    if (!afterScheme.includes('@') || !/\/[^/?]+/.test(hostPart)) {
      problems.push('DATABASE_URL incompleta — formato esperado: postgresql://user:password@host/dbname?sslmode=require')
    }
    if (dbUrl.includes('utilizador:password')) {
      problems.push('DATABASE_URL contém o exemplo do .env.example — substituir pela connection string real do dashboard Neon.')
    }
    if (!/[?&]sslmode=require/.test(dbUrl)) {
      console.log('aviso: DATABASE_URL sem sslmode=require — o Neon exige TLS; acrescente "?sslmode=require" ao fim da string.')
    }
  }

  if (problems.length > 0) {
    console.error('')
    console.error('======================================================================')
    console.error('ERRO: variáveis de ambiente do Neon em falta ou inválidas')
    console.error('')
    for (const p of problems) console.error('  - ' + p)
    console.error('')
    console.error('CORREÇÃO — dashboard Vercel → Project → Settings → Environment Variables')
    console.error('(marcar os 3 ambientes: Production, Preview e Development):')
    console.error('')
    console.error('  DATABASE_URL         = string POOLED do Neon (host termina em "-pooler")')
    console.error('  DIRECT_DATABASE_URL  = string DIRECT  do Neon (host sem "-pooler")')
    console.error('')
    console.error('Guardar as duas e depois: Deployments → Redeploy.')
    console.error('Valores copiam-se do dashboard Neon → Connection Details (docs/DEPLOY.md 2.2).')
    console.error('======================================================================')
    process.exit(1)
  }

  if (!process.env.DIRECT_DATABASE_URL) {
    console.log('aviso: DIRECT_DATABASE_URL não definida — o db push corre contra DATABASE_URL.')
    console.log('       No Neon, defina a string direct (host sem "-pooler") para push/migrate fiáveis.')
  }
}

if (!/datasource\s+db\s*\{[^}]*\}/.test(schema)) {
  console.error('Bloco datasource db não encontrado em prisma/schema.prisma')
  process.exit(1)
}

// No Neon, prisma db push / migrate exige a ligação directa (sem pooler).
// Só escrevemos directUrl se DIRECT_DATABASE_URL estiver definida no ambiente.
const withDirectUrl = Boolean(process.env.DIRECT_DATABASE_URL)
const block = target === 'sqlite' ? DATASOURCE_SQLITE : DATASOURCE_POSTGRES(withDirectUrl)

if (currentProvider(schema) === target) {
  console.log(`Provider já é "${target}" — nada a alterar.`)
  process.exit(0)
}

const next = schema.replace(/datasource\s+db\s*\{[^}]*\}/, block)
writeFileSync(SCHEMA_PATH, next, 'utf8')

console.log(`Provider alterado: → "${target}"${target === 'postgresql' ? (withDirectUrl ? ' (directUrl ativo via DIRECT_DATABASE_URL)' : ' (sem DIRECT_DATABASE_URL — defina-a para db push/migrate no Neon)') : ''}`)

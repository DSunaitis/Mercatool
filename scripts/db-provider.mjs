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

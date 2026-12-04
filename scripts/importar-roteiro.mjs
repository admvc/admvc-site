// Importa um roteiro (scripts/roteiros/<nome>.mjs) para a base. Uso:
//   node scripts/importar-roteiro.mjs scripts/roteiros/natal-2026.mjs --teste
//   node scripts/importar-roteiro.mjs scripts/roteiros/natal-2026.mjs --producao   (só com o OK do Vagner)
// Cria um roteiro NOVO (não mexe nos que existem). Os blocos ficam no histórico como "Importação".
import { readFileSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { pathToFileURL } from 'node:url'
import path from 'node:path'
import pg from 'pg'

const [ficheiro, alvo] = process.argv.slice(2)
if (!ficheiro || !['--teste', '--producao'].includes(alvo)) { console.error('Uso: node scripts/importar-roteiro.mjs <ficheiro> --teste|--producao'); process.exit(1) }
const env = Object.fromEntries(readFileSync('.env', 'utf8').split(/\r?\n/).filter((l) => /^[A-Z_]+=/.test(l)).map((l) => { const i = l.indexOf('='); return [l.slice(0, i), l.slice(i + 1).replace(/^["']|["']$/g, '')] }))
const bruto = alvo === '--teste' ? env.DATABASE_URL_TESTE : env.DATABASE_URL
if (!bruto) { console.error('Falta o endereço da base no .env'); process.exit(1) }
const url = new URL(bruto)
const schema = url.searchParams.get('schema') || 'public'
if (alvo === '--teste' && schema !== 'admvc_teste') { console.error('NÃO é a base de teste'); process.exit(1) }
url.searchParams.delete('schema'); url.searchParams.delete('sslmode')

const { titulo, blocos } = await import(pathToFileURL(path.resolve(ficheiro)).href)
const cli = new pg.Client({ connectionString: url.toString(), ssl: url.hostname === 'localhost' ? false : { rejectUnauthorized: false } })
await cli.connect()
await cli.query(`set search_path to "${schema}"`)
const { rows: [t] } = await cli.query(`select id, nome from "Tenant" where status = 'ATIVO' order by id limit 1`)
console.log(`Base: ${alvo.slice(2)} · igreja: ${t.nome} · ${blocos.length} blocos`)
await cli.query('begin')
const rid = randomUUID()
await cli.query(`insert into roteiros (id, tenant_id, titulo, atualizado_em) values ($1, $2, $3, now())`, [rid, t.id, titulo])
let ordem = 0
for (const b of blocos) {
    ordem += 1
    const id = randomUUID()
    const c = { tipo: b.tipo, rotulo: b.rotulo ?? null, texto: b.texto ?? '', link: b.link ?? null, tempos: b.tempos ?? null, estado: b.estado ?? null }
    await cli.query(`insert into roteiro_blocos (id, tenant_id, roteiro_id, ordem, tipo, rotulo, texto, link, tempos, estado, atualizado_em) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10, now())`,
        [id, t.id, rid, ordem, c.tipo, c.rotulo, c.texto, c.link, c.tempos, c.estado])
    await cli.query(`insert into roteiro_historico (tenant_id, roteiro_id, bloco_id, acao, depois) values ($1,$2,$3,'CRIAR',$4)`, [t.id, rid, id, JSON.stringify(c)])
}
await cli.query('commit')
await cli.end()
console.log(`Roteiro criado: /roteiros/${rid}`)

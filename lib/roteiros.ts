// Roteiros dos eventos (ex.: cantata de Natal): quem pode ver/editar, ler os blocos e o histórico.
// Edição por bloco com "versao": se duas pessoas gravarem o mesmo bloco, a segunda recebe o texto da primeira
// em vez de o apagar.
import { Prisma } from '@prisma/client'
import prisma from '@/lib/prisma'
import { isAdmin, type SessionData } from '@/lib/auth-utils'
import { podeFazerAgenda } from '@/lib/agenda-midia'

export * from '@/lib/roteiros-tipos'
import { NOMES_TIPO, type Bloco, type CamposBloco, type EstadoBloco, type EstadoAoVivo, type LinhaHistorico, type TipoBloco, TIPOS_BLOCO, ESTADOS_BLOCO, EDICAO_EXPIRA_MS, limparNotas, duracaoPorExtenso } from '@/lib/roteiros-tipos'

/** A administração e a Mídia gerem todos os roteiros (criar, escolher quem edita). */
export async function podeGerirRoteiros(sessao: SessionData): Promise<boolean> {
    return podeFazerAgenda(sessao)
}

/** O roteiro e o que a pessoa pode fazer nele: editar (gestores e editores) ou só ver (leitores). null = sem acesso. */
export async function acessoAoRoteiro(sessao: SessionData, id: string) {
    const r = await prisma.roteiro.findFirst({ where: { id, tenant_id: sessao.tenantId } })
    if (!r) return null
    if (r.editores.includes(sessao.membroId) || r.criado_por === sessao.membroId || isAdmin(sessao.role) || (await podeGerirRoteiros(sessao))) return { roteiro: r, podeEditar: true }
    if (r.leitores.includes(sessao.membroId)) return { roteiro: r, podeEditar: false }
    return null
}

/** Devolve o roteiro se a pessoa o pode editar (gestores ou editores escolhidos). */
export async function roteiroEditavel(sessao: SessionData, id: string) {
    const a = await acessoAoRoteiro(sessao, id)
    return a?.podeEditar ? a.roteiro : null
}

/** Roteiros que a pessoa pode abrir (para a lista e para o menu). */
export async function meusRoteiros(sessao: SessionData) {
    const gestor = await podeGerirRoteiros(sessao)
    return prisma.roteiro.findMany({
        where: { tenant_id: sessao.tenantId, ...(gestor ? {} : { OR: [{ editores: { has: sessao.membroId } }, { leitores: { has: sessao.membroId } }, { criado_por: sessao.membroId }] }) },
        orderBy: { atualizado_em: 'desc' },
        select: { id: true, titulo: true, atualizado_em: true, evento_id: true, _count: { select: { blocos: { where: { apagado: false } } } } },
    })
}

async function nomesDe(tenantId: number, ids: (number | null | undefined)[]): Promise<Map<number, string>> {
    const unicos = [...new Set(ids.filter((i): i is number => typeof i === 'number'))]
    if (!unicos.length) return new Map()
    const ms = await prisma.membro.findMany({ where: { tenant_id: tenantId, id: { in: unicos } }, select: { id: true, first_name: true, last_name: true } })
    return new Map(ms.map((m) => [m.id, `${m.first_name} ${m.last_name ?? ''}`.trim()]))
}

export async function blocosDoRoteiro(tenantId: number, roteiroId: string, euId: number): Promise<Bloco[]> {
    const bs = await prisma.roteiroBloco.findMany({ where: { tenant_id: tenantId, roteiro_id: roteiroId, apagado: false }, orderBy: { ordem: 'asc' } })
    const nomes = await nomesDe(tenantId, bs.flatMap((b) => [b.editando_por, b.atualizado_por, b.responsavel_id]))
    const agora = Date.now()
    return bs.map((b) => ({
        id: b.id, ordem: b.ordem, tipo: b.tipo as TipoBloco, rotulo: b.rotulo, texto: b.texto, link: b.link, tempos: b.tempos,
        estado: (b.estado as EstadoBloco | null) ?? null, versao: b.versao,
        duracaoSeg: b.duracao_seg, notas: limparNotas(b.notas), responsavelId: b.responsavel_id,
        responsavel: b.responsavel_id ? (nomes.get(b.responsavel_id) ?? null) : null,
        editandoPor: b.editando_por && b.editando_por !== euId && b.editando_desde && agora - b.editando_desde.getTime() < EDICAO_EXPIRA_MS ? (nomes.get(b.editando_por) ?? 'Alguém') : null,
        atualizadoPor: b.atualizado_por ? (nomes.get(b.atualizado_por) ?? null) : null,
        atualizadoEm: b.atualizado_em.toISOString(),
    }))
}


const resumoDe = (j: unknown): string => {
    const o = (j ?? {}) as Partial<CamposBloco>
    const cab = [o.tipo ? NOMES_TIPO[o.tipo as TipoBloco] ?? o.tipo : null, o.rotulo].filter(Boolean).join(' · ')
    const t = String(o.texto ?? '').replace(/\s+/g, ' ').trim()
    return `${cab}${cab && t ? ': ' : ''}${t.length > 90 ? t.slice(0, 90) + '…' : t}`
}

const resumoAoVivo = (j: unknown): string => {
    const o = (j ?? {}) as { inicio?: string | null; registo?: { b: string; t: string }[] }
    const fim = o.registo?.at(-1)?.t
    if (!o.inicio || !fim) return 'Ao vivo'
    return `Ao vivo: durou ${duracaoPorExtenso((new Date(fim).getTime() - new Date(o.inicio).getTime()) / 1000)} (${o.registo!.length - 1} momentos)`
}

export async function historicoDoRoteiro(tenantId: number, roteiroId: string, limite = 60): Promise<LinhaHistorico[]> {
    const hs = await prisma.roteiroHistorico.findMany({ where: { tenant_id: tenantId, roteiro_id: roteiroId }, orderBy: { criado_em: 'desc' }, take: limite })
    const nomes = await nomesDe(tenantId, hs.map((h) => h.membro_id))
    return hs.map((h) => ({
        id: h.id, blocoId: h.bloco_id, quem: h.membro_id ? (nomes.get(h.membro_id) ?? 'Alguém') : 'Importação', acao: h.acao,
        quando: h.criado_em.toISOString(), resumo: h.acao === 'AO_VIVO' ? resumoAoVivo(h.depois) : resumoDe(h.acao === 'APAGAR' ? h.antes : (h.depois ?? h.antes)),
        // Repor = voltar ao conteúdo que o bloco tinha ANTES desta alteração (ou recuperar um bloco apagado)
        podeRepor: (h.acao === 'EDITAR' && !!h.antes) || h.acao === 'APAGAR',
    }))
}

/** Limpa e valida o que vem do browser. */
export function limparCampos(d: Partial<CamposBloco>): CamposBloco | { erro: string } {
    const tipo = String(d.tipo ?? '') as TipoBloco
    if (!TIPOS_BLOCO.includes(tipo)) return { erro: 'Tipo de bloco inválido.' }
    const estado = d.estado ? (String(d.estado) as EstadoBloco) : null
    if (estado && !ESTADOS_BLOCO.includes(estado)) return { erro: 'Estado inválido.' }
    const txt = (v: unknown, max: number) => { const s = String(v ?? '').trim(); return s ? s.slice(0, max) : null }
    const link = txt(d.link, 500)
    if (link && !/^https?:\/\//i.test(link)) return { erro: 'O link tem de começar por http:// ou https://' }
    const texto = String(d.texto ?? '').replace(/\r\n/g, '\n').slice(0, 20000)
    const dur = d.duracaoSeg === null || d.duracaoSeg === undefined || (d.duracaoSeg as unknown) === '' ? null : Number(d.duracaoSeg)
    if (dur !== null && (!Number.isInteger(dur) || dur < 0 || dur > 4 * 3600)) return { erro: 'Duração inválida (ex.: 1:30).' }
    const resp = d.responsavelId ? Number(d.responsavelId) : null
    if (resp !== null && (!Number.isInteger(resp) || resp <= 0)) return { erro: 'Responsável inválido.' }
    return { tipo, rotulo: txt(d.rotulo, 120), texto, link, tempos: txt(d.tempos, 60), estado, duracaoSeg: dur || null, notas: limparNotas(d.notas), responsavelId: resp }
}

type LinhaBloco = { tipo: string; rotulo: string | null; texto: string; link: string | null; tempos: string | null; estado: string | null; duracao_seg: number | null; notas: unknown; responsavel_id: number | null }
export const camposDe = (b: LinhaBloco): CamposBloco => ({
    tipo: b.tipo as TipoBloco, rotulo: b.rotulo, texto: b.texto, link: b.link, tempos: b.tempos, estado: b.estado as EstadoBloco | null,
    duracaoSeg: b.duracao_seg, notas: limparNotas(b.notas), responsavelId: b.responsavel_id,
})

/** Os campos para gravar na tabela (nomes das colunas). */
export const colunasDe = (c: CamposBloco) => ({
    tipo: c.tipo, rotulo: c.rotulo, texto: c.texto, link: c.link, tempos: c.tempos, estado: c.estado,
    duracao_seg: c.duracaoSeg, notas: Object.keys(c.notas).length ? (c.notas as Prisma.InputJsonValue) : Prisma.DbNull, responsavel_id: c.responsavelId,
})

/** Estado do modo ao vivo (pedido de 2 em 2 s por quem está a ver). */
export async function estadoAoVivo(tenantId: number, roteiroId: string): Promise<EstadoAoVivo | null> {
    const r = await prisma.roteiro.findFirst({ where: { id: roteiroId, tenant_id: tenantId }, select: { ao_vivo_bloco_id: true, ao_vivo_inicio: true, ao_vivo_bloco_desde: true, ao_vivo_por: true } })
    if (!r) return null
    const nomes = await nomesDe(tenantId, [r.ao_vivo_por])
    return {
        blocoId: r.ao_vivo_bloco_id, inicio: r.ao_vivo_inicio?.toISOString() ?? null, blocoDesde: r.ao_vivo_bloco_desde?.toISOString() ?? null,
        condutorId: r.ao_vivo_por, condutor: r.ao_vivo_por ? (nomes.get(r.ao_vivo_por) ?? null) : null, agora: new Date().toISOString(),
    }
}

/** Nomes dos membros (para "Quem edita", "Só ver" e responsáveis). */
export async function nomesDosMembros(tenantId: number, ids?: number[]) {
    const ms = await prisma.membro.findMany({ where: { tenant_id: tenantId, ...(ids ? { id: { in: ids } } : {}) }, select: { id: true, first_name: true, last_name: true }, orderBy: [{ first_name: 'asc' }, { last_name: 'asc' }] })
    return ms.map((m) => ({ id: m.id, nome: `${m.first_name} ${m.last_name ?? ''}`.trim() }))
}

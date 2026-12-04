'use server'

// Roteiros dos eventos: criar, editar blocos (com aviso de conflito), mover, apagar, repor do histórico, escolher quem edita/vê,
// passar deixas soltas para notas, marcar pronto e o modo ao vivo.
import { revalidatePath } from 'next/cache'
import { Prisma } from '@prisma/client'
import { getSessionData, type SessionData } from '@/lib/auth-utils'
import prisma from '@/lib/prisma'
import {
    acessoAoRoteiro, blocosDoRoteiro, camposDe, colunasDe, equipasDaDeixa, estadoAoVivo, lerHora, limparCampos, podeGerirRoteiros,
    type Bloco, type CamposBloco, type EstadoAoVivo,
} from '@/lib/roteiros'

type Ok<T = object> = ({ ok: true } & T) | { erro: string }
type Roteiro = NonNullable<Awaited<ReturnType<typeof acessoAoRoteiro>>>['roteiro']
type Acesso = { erro: string } | { sessao: SessionData; roteiro: Roteiro; podeEditar: boolean }

const json = (c: CamposBloco) => c as unknown as Prisma.InputJsonValue

/** Acesso ao roteiro; por omissão exige poder editar. */
async function acesso(roteiroId: string, soVer = false): Promise<Acesso> {
    const sessao = await getSessionData()
    if (!sessao) return { erro: 'Entre na sua conta.' }
    const a = await acessoAoRoteiro(sessao, String(roteiroId))
    if (!a) return { erro: 'Não tem acesso a este roteiro.' }
    if (!soVer && !a.podeEditar) return { erro: 'Só pode ver este roteiro.' }
    return { sessao, roteiro: a.roteiro, podeEditar: a.podeEditar }
}

async function tocar(roteiroId: string) {
    await prisma.roteiro.update({ where: { id: roteiroId }, data: { atualizado_em: new Date() } })
    revalidatePath(`/roteiros/${roteiroId}`)
}

async function historico(a: { sessao: SessionData; roteiro: Roteiro }, blocoId: string, acao: string, antes: CamposBloco | null, depois: CamposBloco | null) {
    await prisma.roteiroHistorico.create({ data: { tenant_id: a.sessao.tenantId, roteiro_id: a.roteiro.id, bloco_id: blocoId, membro_id: a.sessao.membroId, acao, antes: antes ? json(antes) : Prisma.JsonNull, depois: depois ? json(depois) : Prisma.JsonNull } })
}

export async function criarRoteiro(titulo: string): Promise<Ok<{ id: string }>> {
    const sessao = await getSessionData()
    if (!sessao || !(await podeGerirRoteiros(sessao))) return { erro: 'Só a Mídia e a administração criam roteiros.' }
    const t = String(titulo ?? '').trim().slice(0, 150)
    if (!t) return { erro: 'Escreva o nome do roteiro.' }
    const r = await prisma.roteiro.create({ data: { tenant_id: sessao.tenantId, titulo: t, criado_por: sessao.membroId } })
    revalidatePath('/roteiros')
    return { ok: true, id: r.id }
}

export async function mudarTitulo(roteiroId: string, titulo: string): Promise<Ok> {
    const a = await acesso(roteiroId); if ('erro' in a) return a
    const t = String(titulo ?? '').trim().slice(0, 150)
    if (!t) return { erro: 'O nome não pode ficar vazio.' }
    await prisma.roteiro.update({ where: { id: a.roteiro.id }, data: { titulo: t } })
    revalidatePath('/roteiros'); revalidatePath(`/roteiros/${a.roteiro.id}`)
    return { ok: true }
}

/** Hora prevista de início ("20:00"), para as horas de cada bloco. Vazio = sem hora. */
export async function guardarInicio(roteiroId: string, hora: string): Promise<Ok> {
    const a = await acesso(roteiroId); if ('erro' in a) return a
    const h = String(hora ?? '').trim()
    if (h && lerHora(h) === null) return { erro: 'Hora inválida (ex.: 20:00).' }
    await prisma.roteiro.update({ where: { id: a.roteiro.id }, data: { inicio_previsto: h || null } })
    revalidatePath(`/roteiros/${a.roteiro.id}`)
    return { ok: true }
}

/** Blocos atuais (o ecrã pede de 15 em 15 segundos para ver o que os outros mudaram). */
export async function lerBlocos(roteiroId: string): Promise<Ok<{ blocos: Bloco[] }>> {
    const a = await acesso(roteiroId, true); if ('erro' in a) return a
    return { ok: true, blocos: await blocosDoRoteiro(a.sessao.tenantId, a.roteiro.id, a.sessao.membroId) }
}

/** Marca "estou a editar este bloco" (ou larga, com livre=true). */
export async function marcarEdicao(roteiroId: string, blocoId: string, livre = false): Promise<Ok> {
    const a = await acesso(roteiroId); if ('erro' in a) return a
    await prisma.roteiroBloco.updateMany({
        where: { id: String(blocoId), roteiro_id: a.roteiro.id, tenant_id: a.sessao.tenantId, ...(livre ? { editando_por: a.sessao.membroId } : {}) },
        data: livre ? { editando_por: null, editando_desde: null } : { editando_por: a.sessao.membroId, editando_desde: new Date() },
    })
    return { ok: true }
}

/** Grava um bloco se ninguém o mudou desde que se abriu (versao igual). Se mudou, devolve o atual. */
export async function guardarBloco(roteiroId: string, blocoId: string, versao: number, dados: Partial<CamposBloco>): Promise<Ok<{ versao: number }> | { conflito: Bloco }> {
    const a = await acesso(roteiroId); if ('erro' in a) return a
    const c = limparCampos(dados); if ('erro' in c) return c
    const atual = await prisma.roteiroBloco.findFirst({ where: { id: String(blocoId), roteiro_id: a.roteiro.id, tenant_id: a.sessao.tenantId, apagado: false } })
    if (!atual) return { erro: 'Este bloco já não existe (alguém o apagou?).' }
    const antes = camposDe(atual)
    if (JSON.stringify(antes) === JSON.stringify(c)) return { ok: true, versao: atual.versao }
    const r = await prisma.roteiroBloco.updateMany({
        where: { id: atual.id, versao: Number(versao) },
        data: { ...colunasDe(c), versao: { increment: 1 }, atualizado_por: a.sessao.membroId, editando_por: a.sessao.membroId, editando_desde: new Date() },
    })
    if (r.count === 0) {
        const bs = await blocosDoRoteiro(a.sessao.tenantId, a.roteiro.id, a.sessao.membroId)
        const b = bs.find((x) => x.id === atual.id)
        return b ? { conflito: b } : { erro: 'Este bloco já não existe.' }
    }
    // Várias gravações seguidas da mesma pessoa no mesmo bloco ficam numa só linha do histórico (10 minutos)
    const ultima = await prisma.roteiroHistorico.findFirst({ where: { tenant_id: a.sessao.tenantId, bloco_id: atual.id }, orderBy: { criado_em: 'desc' } })
    if (ultima && ultima.acao === 'EDITAR' && ultima.membro_id === a.sessao.membroId && Date.now() - ultima.criado_em.getTime() < 10 * 60 * 1000) {
        await prisma.roteiroHistorico.update({ where: { id: ultima.id }, data: { depois: json(c) } })
    } else {
        await historico(a, atual.id, 'EDITAR', antes, c)
    }
    await tocar(a.roteiro.id)
    return { ok: true, versao: atual.versao + 1 }
}

/** Bloco novo depois de "depoisDe" (ou no fim). */
export async function novoBloco(roteiroId: string, depoisDe: string | null, dados: Partial<CamposBloco>): Promise<Ok<{ id: string }>> {
    const a = await acesso(roteiroId); if ('erro' in a) return a
    const c = limparCampos({ texto: '', ...dados }); if ('erro' in c) return c
    const bs = await prisma.roteiroBloco.findMany({ where: { tenant_id: a.sessao.tenantId, roteiro_id: a.roteiro.id, apagado: false }, orderBy: { ordem: 'asc' }, select: { id: true, ordem: true } })
    let ordem = (bs.at(-1)?.ordem ?? 0) + 1
    if (depoisDe) {
        const i = bs.findIndex((b) => b.id === depoisDe)
        if (i >= 0) ordem = i + 1 < bs.length ? (bs[i].ordem + bs[i + 1].ordem) / 2 : bs[i].ordem + 1
    }
    const b = await prisma.roteiroBloco.create({ data: { tenant_id: a.sessao.tenantId, roteiro_id: a.roteiro.id, ordem, ...colunasDe(c), atualizado_por: a.sessao.membroId, editando_por: a.sessao.membroId, editando_desde: new Date() } })
    await historico(a, b.id, 'CRIAR', null, c)
    await tocar(a.roteiro.id)
    return { ok: true, id: b.id }
}

export async function moverBloco(roteiroId: string, blocoId: string, direcao: 'cima' | 'baixo'): Promise<Ok> {
    const a = await acesso(roteiroId); if ('erro' in a) return a
    const bs = await prisma.roteiroBloco.findMany({ where: { tenant_id: a.sessao.tenantId, roteiro_id: a.roteiro.id, apagado: false }, orderBy: { ordem: 'asc' } })
    const i = bs.findIndex((b) => b.id === blocoId)
    const j = direcao === 'cima' ? i - 1 : i + 1
    if (i < 0 || j < 0 || j >= bs.length) return { ok: true }
    await prisma.$transaction([
        prisma.roteiroBloco.update({ where: { id: bs[i].id }, data: { ordem: bs[j].ordem } }),
        prisma.roteiroBloco.update({ where: { id: bs[j].id }, data: { ordem: bs[i].ordem } }),
    ])
    await historico(a, bs[i].id, 'MOVER', null, camposDe(bs[i]))
    await tocar(a.roteiro.id)
    return { ok: true }
}

export async function apagarBloco(roteiroId: string, blocoId: string): Promise<Ok> {
    const a = await acesso(roteiroId); if ('erro' in a) return a
    const b = await prisma.roteiroBloco.findFirst({ where: { id: String(blocoId), roteiro_id: a.roteiro.id, tenant_id: a.sessao.tenantId, apagado: false } })
    if (!b) return { ok: true }
    await prisma.roteiroBloco.update({ where: { id: b.id }, data: { apagado: true, editando_por: null, atualizado_por: a.sessao.membroId } })
    await historico(a, b.id, 'APAGAR', camposDe(b), null)
    await tocar(a.roteiro.id)
    return { ok: true }
}

/** Repor: volta ao conteúdo de antes de uma alteração, ou recupera um bloco apagado. */
export async function reporDoHistorico(roteiroId: string, historicoId: number): Promise<Ok> {
    const a = await acesso(roteiroId); if ('erro' in a) return a
    const h = await prisma.roteiroHistorico.findFirst({ where: { id: Number(historicoId), roteiro_id: a.roteiro.id, tenant_id: a.sessao.tenantId } })
    if (!h || !h.antes) return { erro: 'Não há nada para repor nesta linha.' }
    const c = limparCampos(h.antes as Partial<CamposBloco>); if ('erro' in c) return c
    const b = await prisma.roteiroBloco.findFirst({ where: { id: h.bloco_id, tenant_id: a.sessao.tenantId } })
    if (!b) return { erro: 'O bloco já não existe.' }
    await prisma.roteiroBloco.update({ where: { id: b.id }, data: { ...colunasDe(c), apagado: false, versao: { increment: 1 }, atualizado_por: a.sessao.membroId } })
    await historico(a, b.id, 'REPOR', b.apagado ? null : camposDe(b), c)
    await tocar(a.roteiro.id)
    return { ok: true }
}

/**
 * Deixa solta (bloco "Luz, som e palco") → nota da(s) equipa(s) no bloco anterior que não seja deixa solta.
 * Fica no histórico: o bloco anterior com "Repor o anterior" e a deixa com "Recuperar".
 */
export async function passarParaNotas(roteiroId: string, blocoId: string): Promise<Ok> {
    const a = await acesso(roteiroId); if ('erro' in a) return a
    const bs = await prisma.roteiroBloco.findMany({ where: { tenant_id: a.sessao.tenantId, roteiro_id: a.roteiro.id, apagado: false }, orderBy: { ordem: 'asc' } })
    const i = bs.findIndex((b) => b.id === blocoId)
    if (i < 0 || bs[i].tipo !== 'TECNICA') return { erro: 'Só as deixas de luz, som e palco passam para notas.' }
    const deixa = bs[i]
    const alvo = [...bs.slice(0, i)].reverse().find((b) => b.tipo !== 'TECNICA') ?? bs.slice(i + 1).find((b) => b.tipo !== 'TECNICA')
    if (!alvo) return { erro: 'Não há nenhum momento para receber esta nota.' }
    const antes = camposDe(alvo)
    const notas = { ...antes.notas }
    const texto = [deixa.rotulo && !/^(luz|som|palco|v[ií]deo|som e luz|luz e som)$/i.test(deixa.rotulo) ? `${deixa.rotulo}:` : '', deixa.texto.trim()].filter(Boolean).join(' ')
    for (const e of equipasDaDeixa(deixa.rotulo, deixa.texto)) notas[e] = [notas[e], texto].filter(Boolean).join(' · ').slice(0, 1000)
    const depois: CamposBloco = { ...antes, notas }
    await prisma.$transaction([
        prisma.roteiroBloco.update({ where: { id: alvo.id }, data: { ...colunasDe(depois), versao: { increment: 1 }, atualizado_por: a.sessao.membroId } }),
        prisma.roteiroBloco.update({ where: { id: deixa.id }, data: { apagado: true, atualizado_por: a.sessao.membroId } }),
    ])
    await historico(a, alvo.id, 'EDITAR', antes, depois)
    await historico(a, deixa.id, 'APAGAR', camposDe(deixa), null)
    await tocar(a.roteiro.id)
    return { ok: true }
}

/** "Marcar como pronto" na lista dos pendentes. */
export async function marcarPronto(roteiroId: string, blocoId: string): Promise<Ok> {
    const a = await acesso(roteiroId); if ('erro' in a) return a
    const b = await prisma.roteiroBloco.findFirst({ where: { id: String(blocoId), roteiro_id: a.roteiro.id, tenant_id: a.sessao.tenantId, apagado: false } })
    if (!b) return { erro: 'Este bloco já não existe.' }
    const antes = camposDe(b)
    const depois: CamposBloco = { ...antes, estado: 'PRONTO' }
    await prisma.roteiroBloco.update({ where: { id: b.id }, data: { estado: 'PRONTO', versao: { increment: 1 }, atualizado_por: a.sessao.membroId } })
    await historico(a, b.id, 'EDITAR', antes, depois)
    await tocar(a.roteiro.id)
    return { ok: true }
}

/** Escolher quem edita e quem só vê (só a Mídia e a administração). */
export async function guardarAcessos(roteiroId: string, editores: number[], leitores: number[]): Promise<Ok> {
    const sessao = await getSessionData()
    if (!sessao || !(await podeGerirRoteiros(sessao))) return { erro: 'Só a Mídia e a administração escolhem quem edita.' }
    const r = await prisma.roteiro.findFirst({ where: { id: String(roteiroId), tenant_id: sessao.tenantId } })
    if (!r) return { erro: 'Roteiro não encontrado.' }
    const limpar = (xs: number[]) => [...new Set((xs ?? []).map(Number).filter((n) => Number.isInteger(n) && n > 0))]
    const ed = limpar(editores), le = limpar(leitores).filter((x) => !ed.includes(x))
    const validos = new Set((await prisma.membro.findMany({ where: { tenant_id: sessao.tenantId, id: { in: [...ed, ...le] } }, select: { id: true } })).map((m) => m.id))
    await prisma.roteiro.update({ where: { id: r.id }, data: { editores: ed.filter((x) => validos.has(x)), leitores: le.filter((x) => validos.has(x)) } })
    revalidatePath(`/roteiros/${r.id}`); revalidatePath('/roteiros')
    return { ok: true }
}

// ---------- Modo ao vivo ----------

type Registo = { b: string; t: string }[]

/** Começar (ou recomeçar do início) — quem começa fica a conduzir. */
export async function comecarAoVivo(roteiroId: string): Promise<Ok<{ estado: EstadoAoVivo }>> {
    const a = await acesso(roteiroId); if ('erro' in a) return a
    const primeiro = await prisma.roteiroBloco.findFirst({ where: { tenant_id: a.sessao.tenantId, roteiro_id: a.roteiro.id, apagado: false }, orderBy: { ordem: 'asc' }, select: { id: true } })
    if (!primeiro) return { erro: 'O roteiro está vazio.' }
    const agora = new Date()
    await prisma.roteiro.update({ where: { id: a.roteiro.id }, data: { ao_vivo_bloco_id: primeiro.id, ao_vivo_inicio: agora, ao_vivo_bloco_desde: agora, ao_vivo_por: a.sessao.membroId, ao_vivo_registo: [{ b: primeiro.id, t: agora.toISOString() }] } })
    return { ok: true, estado: (await estadoAoVivo(a.sessao.tenantId, a.roteiro.id))! }
}

/** Passar a conduzir (outra pessoa conduzia). */
export async function assumirConducao(roteiroId: string): Promise<Ok<{ estado: EstadoAoVivo }>> {
    const a = await acesso(roteiroId); if ('erro' in a) return a
    if (!a.roteiro.ao_vivo_bloco_id) return { erro: 'O ao vivo não está a decorrer.' }
    await prisma.roteiro.update({ where: { id: a.roteiro.id }, data: { ao_vivo_por: a.sessao.membroId } })
    return { ok: true, estado: (await estadoAoVivo(a.sessao.tenantId, a.roteiro.id))! }
}

/**
 * Anterior / Seguinte. "deBloco" é o bloco que o condutor tem no ecrã: se o servidor já estiver noutro
 * (dois toques seguidos, rede lenta), não salta dois blocos.
 */
export async function passoAoVivo(roteiroId: string, deBloco: string, direcao: 'seguinte' | 'anterior'): Promise<Ok<{ estado: EstadoAoVivo }>> {
    const a = await acesso(roteiroId); if ('erro' in a) return a
    const r = a.roteiro
    if (!r.ao_vivo_bloco_id) return { erro: 'O ao vivo não está a decorrer.' }
    if (r.ao_vivo_por !== a.sessao.membroId) return { erro: 'Outra pessoa está a conduzir. Carregue em "Assumir a condução".' }
    if (r.ao_vivo_bloco_id === deBloco) {
        const bs = await prisma.roteiroBloco.findMany({ where: { tenant_id: a.sessao.tenantId, roteiro_id: r.id, apagado: false }, orderBy: { ordem: 'asc' }, select: { id: true } })
        const i = bs.findIndex((b) => b.id === deBloco)
        const novo = bs[direcao === 'seguinte' ? i + 1 : i - 1]
        if (novo) {
            const agora = new Date()
            const registo = [...((r.ao_vivo_registo as Registo | null) ?? []), { b: novo.id, t: agora.toISOString() }].slice(-500)
            await prisma.roteiro.updateMany({ where: { id: r.id, ao_vivo_bloco_id: deBloco }, data: { ao_vivo_bloco_id: novo.id, ao_vivo_bloco_desde: agora, ao_vivo_registo: registo } })
        }
    }
    return { ok: true, estado: (await estadoAoVivo(a.sessao.tenantId, r.id))! }
}

/** Terminar: guarda os tempos reais no histórico (para a próxima vez) e para o ao vivo. */
export async function terminarAoVivo(roteiroId: string): Promise<Ok> {
    const a = await acesso(roteiroId); if ('erro' in a) return a
    const r = a.roteiro
    if (!r.ao_vivo_bloco_id) return { ok: true }
    const registo = [...((r.ao_vivo_registo as Registo | null) ?? []), { b: 'fim', t: new Date().toISOString() }]
    await prisma.roteiroHistorico.create({ data: { tenant_id: a.sessao.tenantId, roteiro_id: r.id, bloco_id: r.id, membro_id: a.sessao.membroId, acao: 'AO_VIVO', depois: { inicio: r.ao_vivo_inicio?.toISOString() ?? null, registo } } })
    await prisma.roteiro.update({ where: { id: r.id }, data: { ao_vivo_bloco_id: null, ao_vivo_bloco_desde: null, ao_vivo_por: null, ao_vivo_registo: Prisma.DbNull } })
    revalidatePath(`/roteiros/${r.id}`)
    return { ok: true }
}

'use server'

// Estúdio de artes (Mídia): criar, guardar, duplicar e apagar artes livres. Só a Mídia e a administração.
import { revalidatePath } from 'next/cache'
import { Prisma } from '@prisma/client'
import { getSessionData, type SessionData } from '@/lib/auth-utils'
import prisma from '@/lib/prisma'
import { podeFazerAgenda } from '@/lib/agenda-midia'
import { normalizarReceita } from '@/lib/divulgacao-kit'
import { TIPO_LIVRE, lerDados, receitaInicial, tituloDaArte } from '@/lib/artes'

type Resp<T = object> = ({ ok: true } & T) | { erro: string }

async function quemPode(): Promise<{ sessao: SessionData } | { erro: string }> {
    const sessao = await getSessionData()
    if (!sessao) return { erro: 'Entre na sua conta.' }
    if (!(await podeFazerAgenda(sessao))) return { erro: 'Só a Mídia e a administração fazem artes.' }
    return { sessao }
}

const json = (v: unknown) => v as Prisma.InputJsonValue

export async function criarArte(): Promise<Resp<{ id: string }>> {
    const p = await quemPode()
    if ('erro' in p) return p
    const arte = await prisma.arte.create({
        data: { tenant_id: p.sessao.tenantId, tipo: TIPO_LIVRE.id, titulo: 'Sem título', dados: json(lerDados(TIPO_LIVRE, {})), receita: json(receitaInicial(TIPO_LIVRE)), criado_por: p.sessao.membroId, atualizado_por: p.sessao.membroId },
        select: { id: true },
    })
    revalidatePath('/midia/artes')
    return { ok: true, id: arte.id }
}

/** Guarda sempre como arte livre: uma arte de um tipo antigo passa a `livre` com os textos que o editor mostrava (`dados._textos`). */
export async function guardarArte(id: string, dados: unknown, receita: unknown): Promise<Resp<{ titulo: string }>> {
    const p = await quemPode()
    if ('erro' in p) return p
    const atual = await prisma.arte.findFirst({ where: { id: String(id), tenant_id: p.sessao.tenantId }, select: { id: true } })
    if (!atual) return { erro: 'Esta arte já não existe.' }
    const limpos = lerDados(TIPO_LIVRE, dados)
    const titulo = tituloDaArte(TIPO_LIVRE, limpos)
    await prisma.arte.updateMany({
        where: { id: atual.id, tenant_id: p.sessao.tenantId },
        data: { tipo: TIPO_LIVRE.id, titulo, dados: json(limpos), receita: json(normalizarReceita(receita)), atualizado_por: p.sessao.membroId },
    })
    revalidatePath('/midia/artes')
    return { ok: true, titulo }
}

/** "Igual à do ano passado": cópia com tudo (campos, estilo, fotos), a que se muda a data e o resto. */
export async function duplicarArte(id: string): Promise<Resp<{ id: string }>> {
    const p = await quemPode()
    if ('erro' in p) return p
    const o = await prisma.arte.findFirst({ where: { id: String(id), tenant_id: p.sessao.tenantId } })
    if (!o) return { erro: 'Esta arte já não existe.' }
    const nova = await prisma.arte.create({
        data: { tenant_id: p.sessao.tenantId, tipo: o.tipo, titulo: o.titulo, evento_id: o.evento_id, dados: json(o.dados), receita: json(o.receita), criado_por: p.sessao.membroId, atualizado_por: p.sessao.membroId },
        select: { id: true },
    })
    revalidatePath('/midia/artes')
    return { ok: true, id: nova.id }
}

export async function apagarArte(id: string): Promise<Resp> {
    const p = await quemPode()
    if ('erro' in p) return p
    const r = await prisma.arte.deleteMany({ where: { id: String(id), tenant_id: p.sessao.tenantId } })
    if (r.count === 0) return { erro: 'Esta arte já não existe.' }
    revalidatePath('/midia/artes')
    return { ok: true }
}

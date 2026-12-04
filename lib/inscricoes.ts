// Inscrições em eventos (Chá de Mulheres e seguintes): regras partilhadas pela
// página pública, pela app e pela gestão.

import { mesmoTelefone } from '@/lib/visitante-registo'

export const ESTADOS_INSCRICAO = ['PENDENTE', 'CONFIRMADA', 'CANCELADA'] as const
export type EstadoInscricao = (typeof ESTADOS_INSCRICAO)[number]

export interface CampoEvento {
    id: string
    rotulo: string
    tipo: 'aceite' | 'texto'
    obrigatorio?: boolean
}

/** Os campos próprios do evento (JSON da base), só os válidos. */
export function lerCampos(json: unknown): CampoEvento[] {
    if (!Array.isArray(json)) return []
    return json.filter((c): c is CampoEvento =>
        !!c && typeof c === 'object' && typeof (c as CampoEvento).id === 'string' &&
        typeof (c as CampoEvento).rotulo === 'string' && ((c as CampoEvento).tipo === 'aceite' || (c as CampoEvento).tipo === 'texto'))
}

export const MAX_TEXTO_CAMPO = 120

export type RespostasCampos = Record<string, boolean | string>

/** Valida as respostas aos campos próprios (caixas e texto curto). `ler` dá o valor submetido pelo nome do input. */
export function lerRespostasCampos(
    campos: CampoEvento[], ler: (nome: string) => FormDataEntryValue | null
): { ok: true; respostas: RespostasCampos } | { ok: false; error: string } {
    const respostas: RespostasCampos = {}
    for (const c of campos) {
        const bruto = ler(`campo_${c.id}`)
        if (c.tipo === 'texto') {
            const t = (typeof bruto === 'string' ? bruto : '').replace(/\s+/g, ' ').trim()
            if (c.obrigatorio && !t) return { ok: false, error: `Falta preencher: ${c.rotulo}` }
            if (t.length > MAX_TEXTO_CAMPO) return { ok: false, error: `${c.rotulo}: no máximo ${MAX_TEXTO_CAMPO} caracteres.` }
            respostas[c.id] = t
        } else {
            const marcado = bruto === 'on'
            if (c.obrigatorio && !marcado) return { ok: false, error: `Falta confirmar: ${c.rotulo}` }
            respostas[c.id] = marcado
        }
    }
    return { ok: true, respostas }
}

/** O que mostrar na gestão/CSV para a resposta de um campo: texto, "sim"/"não" para caixas. */
export function respostaDoCampo(c: CampoEvento, respostas: unknown): string {
    const v = respostas && typeof respostas === 'object' ? (respostas as Record<string, unknown>)[c.id] : undefined
    if (c.tipo === 'texto') return typeof v === 'string' ? v : ''
    return v === true ? 'sim' : 'não'
}

export type BlocoTexto =
    | { tipo: 'titulo'; texto: string }
    | { tipo: 'paragrafo'; texto: string }
    | { tipo: 'lista'; itens: string[] }

/**
 * O texto da página em blocos (sem HTML): linhas com "## " são títulos, com "• "
 * ou "- " são listas; o resto são parágrafos (separados por linha em branco).
 */
export function lerDescricao(texto: string | null | undefined): BlocoTexto[] {
    const blocos: BlocoTexto[] = []
    let paragrafo: string[] = []
    const fecharParagrafo = () => {
        if (paragrafo.length) blocos.push({ tipo: 'paragrafo', texto: paragrafo.join(' ') })
        paragrafo = []
    }
    for (const linhaBruta of (texto ?? '').split(/\r?\n/)) {
        const linha = linhaBruta.trim()
        if (!linha) { fecharParagrafo(); continue }
        if (linha.startsWith('## ')) { fecharParagrafo(); blocos.push({ tipo: 'titulo', texto: linha.slice(3).trim() }); continue }
        const item = /^[•\-–]\s*(.+)$/.exec(linha)
        if (item) {
            fecharParagrafo()
            const ultimo = blocos[blocos.length - 1]
            if (ultimo?.tipo === 'lista') ultimo.itens.push(item[1])
            else blocos.push({ tipo: 'lista', itens: [item[1]] })
            continue
        }
        paragrafo.push(linha)
    }
    fecharParagrafo()
    return blocos
}

// Sem letras/números que se confundam (0/O, 1/I/L)
const ALFABETO = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'

/** Código curto para a referência do pagamento (ex.: "K7QX2"). */
export function novoCodigo(aleatorio: () => number = Math.random, tamanho = 5): string {
    let s = ''
    for (let i = 0; i < tamanho; i++) s += ALFABETO[Math.floor(aleatorio() * ALFABETO.length)]
    return s
}

/**
 * O membro com este telemóvel (em silêncio: a página nunca o mostra).
 * Prefere contas ativas e com palavra-passe (há contas repetidas do censo).
 */
export function membroPeloTelefone<T extends { id: number; phone_1: string | null; phone_2: string | null; is_active: boolean; password?: string | null | boolean }>(
    telefone: string, membros: T[]
): T | null {
    const candidatos = membros.filter(m => mesmoTelefone(m.phone_1, telefone) || mesmoTelefone(m.phone_2, telefone))
    if (candidatos.length === 0) return null
    const pontos = (m: T) => (m.is_active ? 2 : 0) + (m.password ? 1 : 0)
    return [...candidatos].sort((a, b) => pontos(b) - pontos(a) || a.id - b.id)[0]
}

/** Inscrições abertas agora? (estado ABERTO e dentro do prazo) */
export function inscricoesAbertas(e: { estado: string; inscricoes_ate: Date | null }, agora = new Date()): boolean {
    return e.estado === 'ABERTO' && (!e.inscricoes_ate || agora.getTime() <= new Date(e.inscricoes_ate).getTime())
}

/** "Agora" na convenção das horas da app (hora de Lisboa escrita como se fosse UTC). */
export function agoraDeParede(agora = new Date()): Date {
    return new Date(new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Lisbon', dateStyle: 'short', timeStyle: 'medium' }).format(agora).replace(' ', 'T') + 'Z')
}

/**
 * O convite está divulgado? Só se a organização o deixou visível e, havendo data de divulgação, já passou.
 * Sem divulgação, o convite não aparece no Início da app, no site nem na página pública (só a organização a vê).
 */
export function conviteDivulgado(e: { convite_visivel: boolean; divulgar_em: Date | null }, agora = new Date()): boolean {
    if (!e.convite_visivel) return false
    return !e.divulgar_em || agoraDeParede(agora).getTime() >= new Date(e.divulgar_em).getTime()
}

/** Para a organização: porque é que o convite ainda não aparece (null = aparece). */
export function motivoConviteEscondido(e: { convite_visivel: boolean; divulgar_em: Date | null }, agora = new Date()): string | null {
    if (!e.convite_visivel) return 'O convite está escondido.'
    if (e.divulgar_em && !conviteDivulgado(e, agora)) {
        const d = new Date(e.divulgar_em)
        return `O convite aparece a partir de ${d.toLocaleDateString('pt-PT', { day: 'numeric', month: 'long', timeZone: 'UTC' })}, às ${d.toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit', timeZone: 'UTC' })}.`
    }
    return null
}

/** Data e hora do evento como estão gravadas (hora "de parede", como na agenda). */
export function dataDoEvento(d: Date | string): { dia: string; hora: string } {
    const data = new Date(d)
    return {
        dia: data.toLocaleDateString('pt-PT', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }),
        hora: data.toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit', timeZone: 'UTC' }),
    }
}

/** "Sábado, 12 de abril · 19:30" ou "Data a definir" (quando a organização ainda não fixou o dia). */
export function quandoDoEvento(e: { inicio: Date | string; data_a_definir?: boolean }): string {
    if (e.data_a_definir) return 'Data a definir'
    const { dia, hora } = dataDoEvento(e.inicio)
    return `${dia.charAt(0).toUpperCase()}${dia.slice(1)} · ${hora}`
}

/** Primeiro parágrafo da descrição, em texto simples e curto (para o cartão do site e a partilha). */
export function resumoDaDescricao(texto: string | null | undefined, max = 180): string | null {
    const p = lerDescricao(texto).find(b => b.tipo === 'paragrafo')
    if (!p || p.tipo !== 'paragrafo') return null
    const t = p.texto.replace(/\s+/g, ' ').trim()
    if (!t) return null
    if (t.length <= max) return t
    const corte = t.slice(0, max - 1)
    const espaco = corte.lastIndexOf(' ')
    return `${(espaco > max * 0.6 ? corte.slice(0, espaco) : corte).replace(/[\s,;:.\-–]+$/, '')}…`
}

/** Vagas restantes (null = sem limite). Só contam as inscrições não canceladas. */
export function vagasRestantes(vagas: number | null | undefined, ocupadas: number): number | null {
    return vagas == null ? null : Math.max(0, vagas - ocupadas)
}

/** Mensagem pronta para o WhatsApp da organização. */
export function mensagemWhatsApp(
    i: { nome: string; codigo: string; estado: string; pago: boolean },
    e: { titulo: string; inicio: Date | string; preco_eur: number | null; pagamento: string | null; data_a_definir?: boolean }
): string {
    const primeiro = i.nome.trim().split(/\s+/)[0]
    const { dia, hora } = dataDoEvento(e.inicio)
    const quando = e.data_a_definir ? 'data a definir' : `${dia}, às ${hora}`
    const pagar = e.preco_eur && !i.pago
        ? `\n\nFalta o pagamento de ${e.preco_eur.toLocaleString('pt-PT')} €${e.pagamento ? ` (${e.pagamento})` : ''}, com a referência ${i.codigo}.`
        : ''
    if (i.estado === 'CONFIRMADA') {
        return `Olá ${primeiro}! A tua inscrição no ${e.titulo} (${quando}) está confirmada ✅${pagar}\n\nAté lá!`
    }
    return `Olá ${primeiro}! Recebemos a tua inscrição no ${e.titulo} (${quando}), com o código ${i.codigo}.${pagar}`
}

export function linkWhatsApp(telefone: string, texto: string): string {
    let digitos = telefone.replace(/\D/g, '').replace(/^00/, '')
    if (digitos.length === 9) digitos = `351${digitos}` // número português sem indicativo
    return `https://wa.me/${digitos}?text=${encodeURIComponent(texto)}`
}

/** CSV (separador ;, para o Excel em português) das inscrições. */
export function csvInscricoes(
    linhas: Array<{ codigo: string; nome: string; telefone: string; email: string | null; estado: string; pago: boolean; membro: boolean; quer_contacto: boolean; criado_em: Date; respostas?: unknown }>,
    campos: CampoEvento[] = []
): string {
    const esc = (v: string) => /[;"\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v
    const cab = ['Código', 'Nome', 'Telefone', 'Email', 'Estado', 'Pago', 'Membro', 'Quer contacto', 'Inscrita em', ...campos.map(c => c.rotulo)]
    const corpo = linhas.map(l => [
        l.codigo, l.nome, l.telefone, l.email ?? '', l.estado, l.pago ? 'sim' : 'não', l.membro ? 'sim' : 'não',
        l.quer_contacto ? 'sim' : 'não', l.criado_em.toLocaleString('pt-PT', { timeZone: 'Europe/Lisbon' }),
        ...campos.map(c => respostaDoCampo(c, l.respostas)),
    ].map(v => esc(String(v))).join(';'))
    return '﻿' + [cab.join(';'), ...corpo].join('\r\n')
}

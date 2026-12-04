// Roteiros: tipos, nomes e contas partilhados entre o servidor e o browser (sem acesso à base).

export const TIPOS_BLOCO = ['FALA', 'VIDEO', 'MUSICA', 'TECNICA', 'NOTA'] as const
export type TipoBloco = (typeof TIPOS_BLOCO)[number]
export const NOMES_TIPO: Record<TipoBloco, string> = { FALA: 'Fala', VIDEO: 'Vídeo', MUSICA: 'Música', TECNICA: 'Luz, som e palco', NOTA: 'Nota' }

export const ESTADOS_BLOCO = ['MONTAR', 'ORIGINAL', 'GRAVAR', 'FALTA', 'PRONTO'] as const
export type EstadoBloco = (typeof ESTADOS_BLOCO)[number]
export const NOMES_ESTADO: Record<EstadoBloco, string> = { MONTAR: 'Vídeo por montar', ORIGINAL: 'Vídeo original', GRAVAR: 'Por gravar', FALTA: 'Falta decidir', PRONTO: 'Pronto' }

export const EQUIPAS = ['luz', 'som', 'video', 'palco'] as const
export type Equipa = (typeof EQUIPAS)[number]
export const NOMES_EQUIPA: Record<Equipa, string> = { luz: 'Luz', som: 'Som', video: 'Vídeo', palco: 'Palco' }
export const COR_EQUIPA: Record<Equipa, string> = { luz: '#ca8a04', som: '#7c3aed', video: '#dc2626', palco: '#0891b2' }
export type Notas = Partial<Record<Equipa, string>>

/** Quanto tempo vale o aviso "X está a editar este bloco". */
export const EDICAO_EXPIRA_MS = 2 * 60 * 1000

export type Bloco = {
    id: string; ordem: number; tipo: TipoBloco; rotulo: string | null; texto: string; link: string | null
    tempos: string | null; estado: EstadoBloco | null; versao: number
    duracaoSeg: number | null; notas: Notas; responsavelId: number | null; responsavel: string | null
    editandoPor: string | null; atualizadoPor: string | null; atualizadoEm: string
}

export type CamposBloco = {
    tipo: TipoBloco; rotulo: string | null; texto: string; link: string | null; tempos: string | null; estado: EstadoBloco | null
    duracaoSeg: number | null; notas: Notas; responsavelId: number | null
}

export type LinhaHistorico = { id: number; blocoId: string; quem: string; acao: string; quando: string; resumo: string; podeRepor: boolean }

export type EstadoAoVivo = { blocoId: string | null; inicio: string | null; blocoDesde: string | null; condutorId: number | null; condutor: string | null; agora: string }

/** "90", "1:30", "1m30", "1m 30s", "2 min" → segundos. Vazio → null. Inválido → NaN. */
export function lerDuracao(t: string | null | undefined): number | null {
    const s = String(t ?? '').trim().toLowerCase().replace(',', '.')
    if (!s) return null
    let m = s.match(/^(\d{1,3}):([0-5]?\d)$/)
    if (m) return Number(m[1]) * 60 + Number(m[2])
    m = s.match(/^(?:(\d{1,3})\s*m(?:in)?)?\s*(?:(\d{1,4})\s*(?:s(?:eg)?)?)?$/)
    if (m && (m[1] || m[2])) return Number(m[1] ?? 0) * 60 + Number(m[2] ?? 0)
    m = s.match(/^(\d{1,4})$/)
    if (m) return Number(m[1])
    return NaN
}

/** 90 → "1:30"; 3725 → "1:02:05". */
export function escreverDuracao(seg: number | null | undefined): string {
    if (seg === null || seg === undefined || !Number.isFinite(seg)) return ''
    const s = Math.max(0, Math.round(seg))
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60
    return h ? `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}` : `${m}:${String(r).padStart(2, '0')}`
}

/** 4320 → "1 h 12 min"; 300 → "5 min"; 45 → "45 s". */
export function duracaoPorExtenso(seg: number): string {
    const s = Math.max(0, Math.round(seg))
    const h = Math.floor(s / 3600), m = Math.round((s % 3600) / 60)
    if (h) return m ? `${h} h ${m} min` : `${h} h`
    if (s >= 60) return `${Math.round(s / 60)} min`
    return `${s} s`
}

/** "20:00" → minutos desde a meia-noite; inválido → null. */
export function lerHora(h: string | null | undefined): number | null {
    const m = String(h ?? '').trim().match(/^([01]?\d|2[0-3])[:h.]([0-5]\d)$/)
    return m ? Number(m[1]) * 60 + Number(m[2]) : null
}

const hhmm = (segDoDia: number) => { const t = Math.floor(segDoDia / 60) % (24 * 60); return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}` }

/** Hora prevista de início de cada bloco (null se não houver hora de início) e o total. */
export function horasPrevistas(blocos: { duracaoSeg: number | null }[], inicio: string | null): { horas: (string | null)[]; totalSeg: number; fim: string | null; semTempo: number } {
    const base = lerHora(inicio)
    let acc = 0, semTempo = 0
    const horas = blocos.map((b) => {
        const h = base === null ? null : hhmm(base * 60 + acc)
        if (b.duracaoSeg) acc += b.duracaoSeg; else semTempo += 1
        return h
    })
    return { horas, totalSeg: acc, fim: base === null ? null : hhmm(base * 60 + acc), semTempo }
}

/** Equipas a que uma deixa solta (bloco TECNICA) diz respeito, pelo rótulo e texto: "Som e luz" → som, luz. */
export function equipasDaDeixa(rotulo: string | null, texto = ''): Equipa[] {
    const r = `${rotulo ?? ''}`.toLowerCase()
    const achar = (s: string) => EQUIPAS.filter((e) => (e === 'luz' ? /\bluz|luzes|foco|blackout/ : e === 'som' ? /\bsom\b|áudio|audio|silêncio|silencio/ : e === 'video' ? /v[ií]deo|telão|telao/ : /palco|cena|manjedoura|presépio|presepio/).test(s))
    const pelo = achar(r)
    if (pelo.length) return pelo
    const peloTexto = achar(texto.toLowerCase())
    return peloTexto.length ? peloTexto : ['palco']
}

/** Um bloco interessa à equipa se tem nota dela, se é uma deixa solta dela, ou (vídeo) se é um bloco de vídeo. */
export function blocoDaEquipa(b: Pick<Bloco, 'tipo' | 'rotulo' | 'texto' | 'notas'>, e: Equipa): boolean {
    if (b.notas?.[e]) return true
    if (b.tipo === 'TECNICA') return equipasDaDeixa(b.rotulo, b.texto).includes(e)
    return e === 'video' && b.tipo === 'VIDEO'
}

/** "HISTÓRIA (somente voz)" → "HISTÓRIA". */
export const personagemDe = (rotulo: string | null) => String(rotulo ?? '').replace(/\(.*$/, '').trim().toUpperCase()

/** Limpa as notas (só as 4 equipas, texto curto). */
export function limparNotas(n: unknown): Notas {
    const o = (n && typeof n === 'object' ? n : {}) as Record<string, unknown>
    const r: Notas = {}
    for (const e of EQUIPAS) { const v = String(o[e] ?? '').trim(); if (v) r[e] = v.slice(0, 1000) }
    return r
}

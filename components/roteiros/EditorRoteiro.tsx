'use client'

// Editor de um roteiro: blocos (fala, vídeo, música, luz/som/palco, nota) editados um a um, com gravação automática,
// aviso quando outra pessoa está no mesmo bloco ou o mudou entretanto, duração e horas previstas, notas por equipa,
// pendentes com responsável, histórico com "Repor", impressão e quem edita / só vê.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowDown, ArrowUp, BookOpenText, Check, ExternalLink, History, MoveUp, Pencil, Play, Plus, Trash2, Users, X } from 'lucide-react'
import Imprimir from '@/components/app/Imprimir'
import {
    apagarBloco, guardarAcessos, guardarBloco, guardarInicio, lerBlocos, marcarEdicao, marcarPronto, moverBloco, mudarTitulo, novoBloco,
    passarParaNotas, reporDoHistorico,
} from '@/app/roteiros/actions'
import {
    COR_EQUIPA, EQUIPAS, ESTADOS_BLOCO, NOMES_EQUIPA, NOMES_ESTADO, NOMES_TIPO, TIPOS_BLOCO,
    blocoDaEquipa, duracaoPorExtenso, escreverDuracao, horasPrevistas, lerDuracao,
    type Bloco, type CamposBloco, type Equipa, type EstadoBloco, type LinhaHistorico, type TipoBloco,
} from '@/lib/roteiros-tipos'

export const COR_TIPO: Record<TipoBloco, string> = { FALA: '#2563eb', VIDEO: '#dc2626', MUSICA: '#16a34a', TECNICA: '#d97706', NOTA: '#6b7280' }
const campo = 'min-h-[44px] w-full rounded-[10px] border px-3 text-[16px]'
const estiloCampo = { borderColor: 'var(--a-borda)', background: 'var(--a-card)', color: 'var(--a-texto)' }
const FILTROS = [
    { id: 'tudo', nome: 'Tudo' }, { id: 'FALA', nome: 'Falas' }, { id: 'MUSICA', nome: 'Músicas' },
    { id: 'video', nome: 'Vídeo' }, { id: 'luz', nome: 'Luz' }, { id: 'som', nome: 'Som' }, { id: 'palco', nome: 'Palco' },
    { id: 'falta', nome: 'Por fazer' }, { id: 'semtempo', nome: 'Sem tempo' },
] as const
type Filtro = (typeof FILTROS)[number]['id']
const ehEquipa = (f: Filtro): f is Equipa => (EQUIPAS as readonly string[]).includes(f)
export const porFazer = (b: Bloco) => !!b.estado && b.estado !== 'PRONTO' && b.estado !== 'ORIGINAL'
const quando = (iso: string) => new Date(iso).toLocaleString('pt-PT', { timeZone: 'Europe/Lisbon', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
const ACAO: Record<string, string> = { CRIAR: 'criou', EDITAR: 'editou', APAGAR: 'apagou', MOVER: 'mudou de lugar', REPOR: 'repôs', AO_VIVO: 'conduziu' }
const campos = (b: Bloco): CamposBloco => ({ tipo: b.tipo, rotulo: b.rotulo, texto: b.texto, link: b.link, tempos: b.tempos, estado: b.estado, duracaoSeg: b.duracaoSeg, notas: b.notas, responsavelId: b.responsavelId })
type Membro = { id: number; nome: string }

export default function EditorRoteiro({ roteiroId, tituloInicial, inicioInicial, blocosIniciais, historico, gestor, podeEditar, membros, editores, leitores, aoVivo }: {
    roteiroId: string; tituloInicial: string; inicioInicial: string | null; blocosIniciais: Bloco[]; historico: LinhaHistorico[]
    gestor: boolean; podeEditar: boolean; membros: Membro[]; editores: number[]; leitores: number[]; aoVivo: boolean
}) {
    const router = useRouter()
    const [blocos, setBlocos] = useState(blocosIniciais)
    const [aEditar, setAEditar] = useState<string | null>(null)
    const [filtro, setFiltro] = useState<Filtro>('tudo')
    const [verHistorico, setVerHistorico] = useState(false)
    const [verAcessos, setVerAcessos] = useState(false)
    const [titulo, setTitulo] = useState(tituloInicial)
    const [inicio, setInicio] = useState(inicioInicial ?? '')
    const [aviso, setAviso] = useState('')
    const aEditarRef = useRef<string | null>(null)
    aEditarRef.current = aEditar

    // Quando o servidor manda blocos novos (router.refresh), atualiza os que não estou a editar
    useEffect(() => {
        setBlocos((atuais) => blocosIniciais.map((b) => (b.id === aEditarRef.current ? (atuais.find((a) => a.id === b.id) ?? b) : b)))
    }, [blocosIniciais])

    // De 15 em 15 segundos, ver o que os outros mudaram
    const atualizar = useCallback(async () => {
        const r = await lerBlocos(roteiroId)
        if ('erro' in r) return
        setBlocos((atuais) => r.blocos.map((b) => (b.id === aEditarRef.current ? { ...(atuais.find((a) => a.id === b.id) ?? b), editandoPor: b.editandoPor } : b)))
    }, [roteiroId])
    useEffect(() => {
        const t = setInterval(() => { if (document.visibilityState === 'visible') void atualizar() }, 15000)
        return () => clearInterval(t)
    }, [atualizar])

    async function acao(p: Promise<{ ok: true } | { erro: string } | object>) {
        setAviso('')
        const r = await p
        if (r && 'erro' in r) setAviso((r as { erro: string }).erro)
        await atualizar()
        router.refresh()
        return r
    }

    async function adicionar(depoisDe: string | null, tipo: TipoBloco) {
        const r = await novoBloco(roteiroId, depoisDe, { tipo, texto: '' })
        if ('erro' in r) { setAviso(r.erro); return }
        await atualizar()
        setAEditar(r.id)
        router.refresh()
    }

    const previsto = useMemo(() => horasPrevistas(blocos, inicio || null), [blocos, inicio])
    const horaDe = useMemo(() => new Map(blocos.map((b, i) => [b.id, previsto.horas[i]])), [blocos, previsto])
    const visiveis = blocos.filter((b) => filtro === 'tudo' ? true : filtro === 'falta' ? porFazer(b) : filtro === 'semtempo' ? !b.duracaoSeg : ehEquipa(filtro) ? blocoDaEquipa(b, filtro) : b.tipo === filtro)
    const nFalta = blocos.filter(porFazer).length
    const responsaveis = membros

    return (
        <div className="space-y-5">
            <header className="space-y-3">
                <TituloEditavel valor={titulo} podeEditar={podeEditar} onGuardar={async (t) => { const r = await mudarTitulo(roteiroId, t); if ('erro' in r) setAviso(r.erro); else setTitulo(t) }} />
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-[16px]">
                    <label className="inline-flex items-center gap-2">
                        <span className="font-semibold">Começa às</span>
                        {podeEditar ? (
                            <input type="time" value={inicio} onChange={(e) => setInicio(e.target.value)}
                                onBlur={async () => { const r = await guardarInicio(roteiroId, inicio); if ('erro' in r) setAviso(r.erro) }}
                                className="min-h-[44px] rounded-[10px] border px-2 text-[16px] print:border-0" style={estiloCampo} aria-label="Hora de início" />
                        ) : <strong>{inicio || '—'}</strong>}
                    </label>
                    <span>
                        <strong>{previsto.totalSeg ? duracaoPorExtenso(previsto.totalSeg) : 'sem tempos'}</strong>
                        {previsto.fim && previsto.totalSeg ? <> · acaba às <strong>{previsto.fim}</strong></> : null}
                        {previsto.semTempo ? <span className="a-suave"> · {previsto.semTempo} sem tempo</span> : null}
                    </span>
                </div>
                {podeEditar ? <p className="text-[15px] a-suave print:hidden">Carregue em <strong>Editar</strong> num bloco: grava sozinho enquanto escreve. Se outra pessoa estiver no mesmo bloco, aparece o nome dela.</p> : <p className="text-[15px] a-suave print:hidden">Pode ver este roteiro; quem edita é a equipa que o prepara.</p>}
                <div className="flex flex-wrap gap-2 print:hidden">
                    <Link href={`/roteiros/${roteiroId}/ao-vivo`} className="a-botao a-botao-principal !min-h-[44px]"><Play size={18} aria-hidden /> {aoVivo ? 'Ao vivo (a decorrer)' : 'Ao vivo'}</Link>
                    <Link href={`/roteiros/${roteiroId}/ensaio`} className="a-botao a-botao-secundario !min-h-[44px]"><BookOpenText size={18} aria-hidden /> Ensaio</Link>
                    <Imprimir />
                    {podeEditar ? <button type="button" onClick={() => setVerHistorico((v) => !v)} className="a-botao a-botao-secundario !min-h-[44px]"><History size={18} aria-hidden /> Histórico</button> : null}
                    {gestor ? <button type="button" onClick={() => setVerAcessos((v) => !v)} className="a-botao a-botao-secundario !min-h-[44px]"><Users size={18} aria-hidden /> Quem edita</button> : null}
                </div>
                {aviso ? <p role="alert" className="text-[15px]" style={{ color: 'var(--a-perigo, #c0392b)' }}>{aviso}</p> : null}
            </header>

            {verAcessos && gestor ? <Acessos roteiroId={roteiroId} membros={membros} editoresIniciais={editores} leitoresIniciais={leitores} onFechar={() => setVerAcessos(false)} /> : null}
            {verHistorico && podeEditar ? <Historico linhas={historico} onRepor={(id) => acao(reporDoHistorico(roteiroId, id))} onFechar={() => setVerHistorico(false)} /> : null}

            <nav aria-label="Mostrar" className="flex flex-wrap gap-2 print:hidden">
                {FILTROS.map((f) => (
                    <button key={f.id} type="button" onClick={() => setFiltro(f.id)} aria-pressed={filtro === f.id}
                        className="a-foco min-h-[40px] rounded-full border px-4 text-[15px] font-semibold"
                        style={filtro === f.id ? { background: 'var(--a-texto)', color: 'var(--a-card)', borderColor: 'var(--a-texto)' } : { borderColor: ehEquipa(f.id) ? COR_EQUIPA[f.id] : 'var(--a-borda)' }}>
                        {f.nome}{f.id === 'falta' && nFalta ? ` (${nFalta})` : ''}{f.id === 'semtempo' && previsto.semTempo ? ` (${previsto.semTempo})` : ''}
                    </button>
                ))}
            </nav>
            {ehEquipa(filtro) ? <p className="text-[15px] a-suave print:hidden">Folha de deixas: só os momentos com algo para a equipa de {NOMES_EQUIPA[filtro]}, pela ordem do roteiro.</p> : null}

            {blocos.length === 0 ? <p className="text-[16px] a-suave">O roteiro está vazio.{podeEditar ? ' Junte o primeiro bloco:' : ''}</p> : null}

            <ol className="space-y-3">
                {visiveis.map((b) => (
                    <li key={b.id}>
                        {aEditar === b.id && podeEditar ? (
                            <EditarBloco roteiroId={roteiroId} bloco={b} responsaveis={responsaveis}
                                onFechar={() => { setAEditar(null); void marcarEdicao(roteiroId, b.id, true); void atualizar() }}
                                onMudou={(nb) => setBlocos((bs) => bs.map((x) => (x.id === nb.id ? nb : x)))} />
                        ) : (
                            <VerBloco bloco={b} hora={horaDe.get(b.id) ?? null} destaque={ehEquipa(filtro) ? filtro : null} podeEditar={podeEditar}
                                onEditar={() => { setAEditar(b.id); void marcarEdicao(roteiroId, b.id) }}
                                onMover={(d) => acao(moverBloco(roteiroId, b.id, d))}
                                onApagar={() => { if (confirm('Apagar este bloco? Pode recuperá-lo no Histórico.')) void acao(apagarBloco(roteiroId, b.id)) }}
                                onPassarNotas={() => { if (confirm('Juntar esta deixa às notas do momento anterior e tirar o bloco? Pode desfazer no Histórico.')) void acao(passarParaNotas(roteiroId, b.id)) }}
                                onPronto={() => acao(marcarPronto(roteiroId, b.id))}
                                onAdicionar={(t) => adicionar(b.id, t)} />
                        )}
                    </li>
                ))}
            </ol>

            {podeEditar ? (
                <div className="print:hidden">
                    <AdicionarBloco texto="Juntar bloco no fim" onEscolher={(t) => adicionar(null, t)} />
                </div>
            ) : null}
        </div>
    )
}

function TituloEditavel({ valor, podeEditar, onGuardar }: { valor: string; podeEditar: boolean; onGuardar: (t: string) => Promise<void> }) {
    const [editar, setEditar] = useState(false)
    const [t, setT] = useState(valor)
    if (!editar) return (
        <div className="flex items-start gap-2">
            <h1 className="min-w-0 flex-1 text-[24px] font-bold">{valor}</h1>
            {podeEditar ? <button type="button" onClick={() => { setT(valor); setEditar(true) }} className="a-foco min-h-[44px] min-w-[44px] print:hidden" aria-label="Mudar o nome"><Pencil size={18} /></button> : null}
        </div>
    )
    return (
        <form className="flex gap-2" onSubmit={async (e) => { e.preventDefault(); await onGuardar(t); setEditar(false) }}>
            <input value={t} onChange={(e) => setT(e.target.value)} className={campo} style={estiloCampo} autoFocus aria-label="Nome do roteiro" />
            <button type="submit" className="a-botao a-botao-principal !min-h-[44px]">Guardar</button>
        </form>
    )
}

export function Etiqueta({ estado }: { estado: EstadoBloco }) {
    const pronto = estado === 'PRONTO' || estado === 'ORIGINAL'
    return (
        <span className="rounded-full px-2 py-0.5 text-[13px] font-bold"
            style={pronto ? { background: 'rgba(22,163,74,.15)', color: '#15803d' } : { background: 'rgba(220,38,38,.12)', color: '#b91c1c' }}>
            {NOMES_ESTADO[estado]}
        </span>
    )
}

/** As notas das equipas, em faixas pequenas com a cor de cada uma (a equipa em destaque vem primeiro e maior). */
export function NotasEquipa({ notas, destaque, grande = false }: { notas: Bloco['notas']; destaque?: Equipa | null; grande?: boolean }) {
    const ordem = destaque ? [destaque, ...EQUIPAS.filter((e) => e !== destaque)] : [...EQUIPAS]
    const ls = ordem.filter((e) => notas[e])
    if (!ls.length) return null
    return (
        <ul className="space-y-1">
            {ls.map((e) => (
                <li key={e} className={`rounded-[8px] px-2 py-1 ${grande || e === destaque ? 'text-[17px] font-semibold' : 'text-[14px]'}`}
                    style={{ borderLeft: `4px solid ${COR_EQUIPA[e]}`, background: `${COR_EQUIPA[e]}14`, opacity: destaque && e !== destaque ? 0.6 : 1 }}>
                    <span className="font-bold" style={{ color: COR_EQUIPA[e] }}>{NOMES_EQUIPA[e]}:</span> {notas[e]}
                </li>
            ))}
        </ul>
    )
}

function VerBloco({ bloco: b, hora, destaque, podeEditar, onEditar, onMover, onApagar, onPassarNotas, onPronto, onAdicionar }: {
    bloco: Bloco; hora: string | null; destaque: Equipa | null; podeEditar: boolean
    onEditar: () => void; onMover: (d: 'cima' | 'baixo') => void; onApagar: () => void; onPassarNotas: () => void; onPronto: () => void; onAdicionar: (t: TipoBloco) => void
}) {
    const [mais, setMais] = useState(false)
    const fala = b.tipo === 'FALA'
    return (
        <article className="a-card space-y-2 p-4 print:break-inside-avoid print:border-0 print:p-1 print:shadow-none" style={{ borderLeft: `5px solid ${COR_TIPO[b.tipo]}` }}>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                {hora ? <span className="text-[14px] font-bold tabular-nums">{hora}</span> : null}
                <span className="text-[13px] font-bold uppercase tracking-wide" style={{ color: COR_TIPO[b.tipo] }}>{NOMES_TIPO[b.tipo]}</span>
                {b.rotulo ? <strong className="text-[16px]">{b.rotulo}</strong> : null}
                {b.duracaoSeg ? <span className="text-[14px] a-suave tabular-nums">· {escreverDuracao(b.duracaoSeg)}</span> : null}
                {b.tempos ? <span className="text-[14px] a-suave">⏱ {b.tempos}</span> : null}
                {b.estado ? <Etiqueta estado={b.estado} /> : null}
                {b.responsavel && porFazer(b) ? <span className="text-[14px] a-suave">→ {b.responsavel}</span> : null}
            </div>
            {destaque ? <NotasEquipa notas={b.notas} destaque={destaque} /> : null}
            {b.texto ? <p className={`whitespace-pre-wrap leading-relaxed ${fala ? 'text-[16px]' : 'text-[16px] a-suave'} ${destaque ? 'line-clamp-3 print:line-clamp-none' : ''}`}>{b.texto}</p> : null}
            {!destaque ? <NotasEquipa notas={b.notas} /> : null}
            {b.link ? (
                <a href={b.link} target="_blank" rel="noopener noreferrer" className="a-foco inline-flex min-h-[36px] items-center gap-1 break-all text-[15px] underline">
                    <ExternalLink size={15} aria-hidden /> <span className="print:hidden">Abrir link</span><span className="hidden print:inline">{b.link}</span>
                </a>
            ) : null}
            {b.editandoPor ? <p className="text-[14px] font-semibold print:hidden" style={{ color: '#b45309' }}>✎ {b.editandoPor} está a editar este bloco</p> : null}
            {podeEditar ? (
                <div className="flex flex-wrap items-center gap-1 print:hidden">
                    <button type="button" onClick={onEditar} className="a-botao a-botao-secundario !min-h-[40px]"><Pencil size={16} aria-hidden /> Editar</button>
                    {porFazer(b) ? <button type="button" onClick={onPronto} className="a-botao a-botao-secundario !min-h-[40px]"><Check size={16} aria-hidden /> Pronto</button> : null}
                    {b.tipo === 'TECNICA' ? <button type="button" onClick={onPassarNotas} className="a-foco inline-flex min-h-[40px] items-center gap-1 rounded-[10px] px-2 text-[15px]"><MoveUp size={16} aria-hidden /> Passar para notas</button> : null}
                    <button type="button" onClick={() => onMover('cima')} className="a-foco min-h-[40px] min-w-[40px] rounded-[10px]" aria-label="Subir"><ArrowUp size={18} className="mx-auto" /></button>
                    <button type="button" onClick={() => onMover('baixo')} className="a-foco min-h-[40px] min-w-[40px] rounded-[10px]" aria-label="Descer"><ArrowDown size={18} className="mx-auto" /></button>
                    <button type="button" onClick={() => setMais((v) => !v)} className="a-foco inline-flex min-h-[40px] items-center gap-1 rounded-[10px] px-2 text-[15px]" aria-expanded={mais}><Plus size={18} aria-hidden /> Bloco a seguir</button>
                    <button type="button" onClick={onApagar} className="a-foco ml-auto min-h-[40px] min-w-[40px] rounded-[10px]" aria-label="Apagar bloco"><Trash2 size={18} className="mx-auto" /></button>
                    {b.atualizadoPor ? <span className="w-full text-[13px] a-suave">Última mudança: {b.atualizadoPor}, {quando(b.atualizadoEm)}</span> : null}
                </div>
            ) : null}
            {mais ? <AdicionarBloco texto="Que tipo de bloco?" onEscolher={(t) => { setMais(false); onAdicionar(t) }} /> : null}
        </article>
    )
}

function AdicionarBloco({ texto, onEscolher }: { texto: string; onEscolher: (t: TipoBloco) => void }) {
    return (
        <div className="space-y-2">
            <p className="text-[15px] font-semibold">{texto}</p>
            <div className="flex flex-wrap gap-2">
                {TIPOS_BLOCO.map((t) => (
                    <button key={t} type="button" onClick={() => onEscolher(t)} className="a-foco inline-flex min-h-[40px] items-center gap-1 rounded-full border px-3 text-[15px]" style={{ borderColor: COR_TIPO[t], color: COR_TIPO[t] }}>
                        <Plus size={16} aria-hidden /> {NOMES_TIPO[t]}
                    </button>
                ))}
            </div>
        </div>
    )
}

function EditarBloco({ roteiroId, bloco, responsaveis, onFechar, onMudou }: { roteiroId: string; bloco: Bloco; responsaveis: Membro[]; onFechar: () => void; onMudou: (b: Bloco) => void }) {
    const [c, setC] = useState<CamposBloco>(campos(bloco))
    const [durTxt, setDurTxt] = useState(escreverDuracao(bloco.duracaoSeg))
    const [versao, setVersao] = useState(bloco.versao)
    const [estado, setEstado] = useState<'guardado' | 'por-guardar' | 'a-guardar' | 'erro'>('guardado')
    const [erro, setErro] = useState('')
    const [conflito, setConflito] = useState<Bloco | null>(null)
    const [verNotas, setVerNotas] = useState(Object.keys(bloco.notas).length > 0)
    const ultimo = useRef(JSON.stringify(campos(bloco)))
    const versaoRef = useRef(bloco.versao)
    versaoRef.current = versao
    const durInvalida = Number.isNaN(lerDuracao(durTxt))

    const gravar = useCallback(async (dados: CamposBloco, forcarVersao?: number) => {
        const s = JSON.stringify(dados)
        if (s === ultimo.current && forcarVersao === undefined) { setEstado('guardado'); return }
        setEstado('a-guardar')
        const r = await guardarBloco(roteiroId, bloco.id, forcarVersao ?? versaoRef.current, dados)
        if ('conflito' in r) { setConflito(r.conflito); setEstado('erro'); return }
        if ('erro' in r) { setErro(r.erro); setEstado('erro'); return }
        ultimo.current = s; setVersao(r.versao); versaoRef.current = r.versao; setErro(''); setEstado('guardado')
        onMudou({ ...bloco, ...dados, versao: r.versao, editandoPor: null, responsavel: responsaveis.find((m) => m.id === dados.responsavelId)?.nome ?? null })
    }, [roteiroId, bloco, onMudou, responsaveis])

    // Grava 1,5 s depois de parar de escrever (não grava com um conflito por resolver)
    useEffect(() => {
        if (conflito) return
        if (JSON.stringify(c) === ultimo.current) return
        setEstado('por-guardar')
        const t = setTimeout(() => void gravar(c), 1500)
        return () => clearTimeout(t)
    }, [c, conflito, gravar])

    // Enquanto está aberto, renova o aviso "está a editar" de minuto a minuto
    useEffect(() => {
        const t = setInterval(() => void marcarEdicao(roteiroId, bloco.id), 60000)
        return () => clearInterval(t)
    }, [roteiroId, bloco.id])

    const mudar = <K extends keyof CamposBloco>(k: K, v: CamposBloco[K]) => setC((x) => ({ ...x, [k]: v }))
    const mudarDur = (t: string) => { setDurTxt(t); const v = lerDuracao(t); if (!Number.isNaN(v)) mudar('duracaoSeg', v) }
    const rotuloNome = c.tipo === 'FALA' ? 'Quem fala' : c.tipo === 'MUSICA' ? 'Música (n.º e título)' : c.tipo === 'TECNICA' ? 'Luz, som ou palco' : 'Título'
    async function fechar() {
        if (!conflito && JSON.stringify(c) !== ultimo.current) await gravar(c)
        onFechar()
    }

    return (
        <article className="a-card space-y-3 p-4" style={{ borderLeft: `5px solid ${COR_TIPO[c.tipo]}` }} aria-label="A editar bloco">
            <div className="grid gap-3 sm:grid-cols-2">
                <label className="space-y-1"><span className="text-[14px] font-semibold">Tipo</span>
                    <select value={c.tipo} onChange={(e) => mudar('tipo', e.target.value as TipoBloco)} className={campo} style={estiloCampo}>
                        {TIPOS_BLOCO.map((t) => <option key={t} value={t}>{NOMES_TIPO[t]}</option>)}
                    </select>
                </label>
                <label className="space-y-1"><span className="text-[14px] font-semibold">{rotuloNome}</span>
                    <input value={c.rotulo ?? ''} onChange={(e) => mudar('rotulo', e.target.value)} className={campo} style={estiloCampo} list="roteiro-rotulos" />
                </label>
            </div>
            <label className="block space-y-1"><span className="text-[14px] font-semibold">Texto</span>
                <textarea value={c.texto} onChange={(e) => mudar('texto', e.target.value)} rows={Math.min(18, Math.max(4, c.texto.split('\n').length + Math.ceil(c.texto.length / 70)))}
                    className="w-full rounded-[10px] border p-3 text-[16px] leading-relaxed" style={estiloCampo} autoFocus />
            </label>
            <div className="grid gap-3 sm:grid-cols-2">
                <label className="space-y-1"><span className="text-[14px] font-semibold">Duração</span>
                    <input value={durTxt} onChange={(e) => mudarDur(e.target.value)} placeholder="ex.: 3:30" inputMode="numeric" className={campo} style={{ ...estiloCampo, ...(durInvalida ? { borderColor: '#dc2626' } : {}) }} aria-invalid={durInvalida} />
                    {durInvalida ? <span className="text-[13px]" style={{ color: '#b91c1c' }}>Escreva como 3:30, 90 ou 2m</span> : null}
                </label>
                <label className="space-y-1"><span className="text-[14px] font-semibold">Estado</span>
                    <select value={c.estado ?? ''} onChange={(e) => mudar('estado', (e.target.value || null) as EstadoBloco | null)} className={campo} style={estiloCampo}>
                        <option value="">—</option>
                        {ESTADOS_BLOCO.map((s) => <option key={s} value={s}>{NOMES_ESTADO[s]}</option>)}
                    </select>
                </label>
                <label className="space-y-1"><span className="text-[14px] font-semibold">Tempos do vídeo</span>
                    <input value={c.tempos ?? ''} onChange={(e) => mudar('tempos', e.target.value)} placeholder="4:56–8:48" className={campo} style={estiloCampo} />
                </label>
                <label className="space-y-1"><span className="text-[14px] font-semibold">Link</span>
                    <input value={c.link ?? ''} onChange={(e) => mudar('link', e.target.value)} placeholder="https://…" inputMode="url" className={campo} style={estiloCampo} />
                </label>
                {c.estado && c.estado !== 'PRONTO' && c.estado !== 'ORIGINAL' ? (
                    <label className="space-y-1 sm:col-span-2"><span className="text-[14px] font-semibold">Quem trata</span>
                        <select value={c.responsavelId ?? ''} onChange={(e) => mudar('responsavelId', e.target.value ? Number(e.target.value) : null)} className={campo} style={estiloCampo}>
                            <option value="">—</option>
                            {responsaveis.map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}
                        </select>
                    </label>
                ) : null}
            </div>
            <div className="space-y-2">
                <button type="button" onClick={() => setVerNotas((v) => !v)} aria-expanded={verNotas} className="a-foco min-h-[40px] text-[15px] font-semibold underline">
                    {verNotas ? 'Esconder' : 'Notas por equipa'} (luz, som, vídeo, palco)
                </button>
                {verNotas ? (
                    <div className="grid gap-2 sm:grid-cols-2">
                        {EQUIPAS.map((e) => (
                            <label key={e} className="space-y-1"><span className="text-[14px] font-semibold" style={{ color: COR_EQUIPA[e] }}>{NOMES_EQUIPA[e]}</span>
                                <input value={c.notas[e] ?? ''} onChange={(ev) => mudar('notas', { ...c.notas, [e]: ev.target.value })} className={campo} style={{ ...estiloCampo, borderLeft: `4px solid ${COR_EQUIPA[e]}` }} />
                            </label>
                        ))}
                    </div>
                ) : null}
            </div>
            <datalist id="roteiro-rotulos"><option value="HISTÓRIA" /><option value="CHRONOS" /><option value="Luz" /><option value="Som" /><option value="Palco" /></datalist>

            {conflito ? (
                <div role="alert" className="space-y-2 rounded-[12px] p-3" style={{ background: 'rgba(217,119,6,.12)' }}>
                    <p className="text-[15px] font-semibold">{conflito.atualizadoPor ?? 'Outra pessoa'} mudou este bloco enquanto escrevia. O texto dele/dela:</p>
                    <p className="whitespace-pre-wrap rounded-[8px] p-2 text-[15px]" style={estiloCampo}>{conflito.texto || '(vazio)'}</p>
                    <div className="flex flex-wrap gap-2">
                        <button type="button" className="a-botao a-botao-secundario !min-h-[44px]" onClick={() => { const n = campos(conflito); ultimo.current = JSON.stringify(n); setC(n); setDurTxt(escreverDuracao(n.duracaoSeg)); setVersao(conflito.versao); versaoRef.current = conflito.versao; setConflito(null); setEstado('guardado'); onMudou(conflito) }}>Ficar com o texto dele/dela</button>
                        <button type="button" className="a-botao a-botao-principal !min-h-[44px]" onClick={() => { const v = conflito.versao; setConflito(null); void gravar(c, v) }}>Gravar o meu por cima</button>
                    </div>
                    <p className="text-[14px] a-suave">Se gravar o seu, o texto dele/dela fica no Histórico e pode ser reposto.</p>
                </div>
            ) : null}
            {erro ? <p role="alert" className="text-[15px]" style={{ color: 'var(--a-perigo, #c0392b)' }}>{erro}</p> : null}

            <div className="flex items-center gap-3">
                <button type="button" onClick={() => void fechar()} className="a-botao a-botao-principal !min-h-[44px]">Concluir</button>
                <span className="text-[14px] a-suave" aria-live="polite">
                    {estado === 'a-guardar' ? 'A guardar…' : estado === 'por-guardar' ? 'Por guardar…' : estado === 'guardado' ? 'Guardado ✓' : ''}
                </span>
            </div>
        </article>
    )
}

function Historico({ linhas, onRepor, onFechar }: { linhas: LinhaHistorico[]; onRepor: (id: number) => void; onFechar: () => void }) {
    return (
        <section className="a-card space-y-3 p-4 print:hidden" aria-labelledby="hist-rot">
            <div className="flex items-center justify-between">
                <h2 id="hist-rot" className="text-[19px] font-bold">Histórico</h2>
                <button type="button" onClick={onFechar} className="a-foco min-h-[44px] min-w-[44px]" aria-label="Fechar histórico"><X size={20} className="mx-auto" /></button>
            </div>
            {linhas.length === 0 ? <p className="text-[15px] a-suave">Ainda não há alterações.</p> : (
                <ul className="space-y-2">
                    {linhas.map((h) => (
                        <li key={h.id} className="flex flex-wrap items-start gap-2 border-b pb-2 text-[15px]" style={{ borderColor: 'var(--a-borda)' }}>
                            <span className="min-w-0 flex-1"><strong>{h.quem}</strong> {ACAO[h.acao] ?? h.acao} · <span className="a-suave">{quando(h.quando)}</span><br /><span className="a-suave">{h.resumo}</span></span>
                            {h.podeRepor ? (
                                <button type="button" className="a-botao a-botao-secundario !min-h-[40px]"
                                    onClick={() => { if (confirm(h.acao === 'APAGAR' ? 'Recuperar este bloco?' : 'Voltar este bloco ao que tinha antes desta alteração?')) onRepor(h.id) }}>
                                    {h.acao === 'APAGAR' ? 'Recuperar' : 'Repor o anterior'}
                                </button>
                            ) : null}
                        </li>
                    ))}
                </ul>
            )}
        </section>
    )
}

function Acessos({ roteiroId, membros, editoresIniciais, leitoresIniciais, onFechar }: { roteiroId: string; membros: Membro[]; editoresIniciais: number[]; leitoresIniciais: number[]; onFechar: () => void }) {
    const [ed, setEd] = useState<number[]>(editoresIniciais)
    const [le, setLe] = useState<number[]>(leitoresIniciais)
    const [msg, setMsg] = useState('')
    const router = useRouter()
    async function guardar(e: number[], l: number[]) {
        setEd(e); setLe(l)
        const r = await guardarAcessos(roteiroId, e, l)
        setMsg('erro' in r ? r.erro : 'Guardado ✓')
        router.refresh()
    }
    return (
        <section className="a-card space-y-4 p-4 print:hidden" aria-labelledby="ed-rot">
            <div className="flex items-center justify-between">
                <h2 id="ed-rot" className="text-[19px] font-bold">Quem edita e quem vê</h2>
                <button type="button" onClick={onFechar} className="a-foco min-h-[44px] min-w-[44px]" aria-label="Fechar"><X size={20} className="mx-auto" /></button>
            </div>
            <p className="text-[15px] a-suave">A Mídia e a administração editam sempre. As pessoas entram com a conta do portal e veem &quot;Roteiros&quot; no menu.</p>
            <ListaPessoas titulo="Editam" membros={membros} sel={ed} outros={le} onMudar={(n) => guardar(n, le.filter((x) => !n.includes(x)))} />
            <ListaPessoas titulo="Só veem (atores, louvor, técnicos)" membros={membros} sel={le} outros={ed} onMudar={(n) => guardar(ed.filter((x) => !n.includes(x)), n)} />
            {msg ? <p className="text-[14px] a-suave" aria-live="polite">{msg}</p> : null}
        </section>
    )
}

function ListaPessoas({ titulo, membros, sel, outros, onMudar }: { titulo: string; membros: Membro[]; sel: number[]; outros: number[]; onMudar: (ids: number[]) => void }) {
    const [busca, setBusca] = useState('')
    const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    const achados = busca.trim().length >= 2 ? membros.filter((m) => !sel.includes(m.id) && norm(m.nome).includes(norm(busca))).slice(0, 8) : []
    return (
        <div className="space-y-2">
            <h3 className="text-[16px] font-bold">{titulo}</h3>
            <ul className="flex flex-wrap gap-2">
                {sel.length === 0 ? <li className="text-[15px] a-suave">Ninguém.</li> : null}
                {sel.map((id) => (
                    <li key={id} className="inline-flex items-center gap-1 rounded-full border px-3 py-1 text-[15px]" style={{ borderColor: 'var(--a-borda)' }}>
                        {membros.find((m) => m.id === id)?.nome ?? `#${id}`}
                        <button type="button" onClick={() => onMudar(sel.filter((x) => x !== id))} className="a-foco min-h-[32px] min-w-[32px]" aria-label={`Tirar de ${titulo}`}><X size={16} className="mx-auto" /></button>
                    </li>
                ))}
            </ul>
            <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Procurar pelo nome…" className={campo} style={estiloCampo} aria-label={`Procurar para ${titulo}`} />
            {achados.length ? (
                <ul className="space-y-1">
                    {achados.map((m) => (
                        <li key={m.id}><button type="button" onClick={() => { setBusca(''); onMudar([...sel, m.id]) }} className="a-foco min-h-[44px] w-full rounded-[10px] px-3 text-left text-[16px]">
                            <Plus size={16} className="mr-1 inline" aria-hidden />{m.nome}{outros.includes(m.id) ? <span className="a-suave"> (muda de lista)</span> : null}
                        </button></li>
                    ))}
                </ul>
            ) : null}
        </div>
    )
}

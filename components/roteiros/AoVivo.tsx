'use client'

// Modo ao vivo de um roteiro: AGORA (grande), A SEGUIR, cronómetro do momento e atraso/avanço total.
// Quem conduz avança com botões grandes ou ← → / espaço; os outros veem de 2 em 2 segundos (sem websockets).
// Com ?equipa=luz|som|video|palco, a nota dessa equipa vem em destaque e mostra-se a próxima deixa dela.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { ChevronLeft, ChevronRight, Play, Square } from 'lucide-react'
import { assumirConducao, comecarAoVivo, lerBlocos, passoAoVivo, terminarAoVivo } from '@/app/roteiros/actions'
import {
    COR_EQUIPA, EQUIPAS, NOMES_EQUIPA, NOMES_TIPO, blocoDaEquipa, escreverDuracao, horasPrevistas,
    type Bloco, type Equipa, type EstadoAoVivo,
} from '@/lib/roteiros-tipos'
import { COR_TIPO, Etiqueta, NotasEquipa } from '@/components/roteiros/EditorRoteiro'

type WakeLock = { release: () => Promise<void> }

export default function AoVivo({ roteiroId, titulo, inicioPrevisto, blocosIniciais, estadoInicial, podeConduzir, euId, equipa }: {
    roteiroId: string; titulo: string; inicioPrevisto: string | null; blocosIniciais: Bloco[]; estadoInicial: EstadoAoVivo
    podeConduzir: boolean; euId: number; equipa: Equipa | null
}) {
    const [blocos, setBlocos] = useState(blocosIniciais)
    const [estado, setEstado] = useState(estadoInicial)
    const [desvio, setDesvio] = useState(() => new Date(estadoInicial.agora).getTime() - Date.now())
    const desvioRef = useRef(desvio)
    desvioRef.current = desvio
    const [agora, setAgora] = useState(() => Date.now())
    const [aviso, setAviso] = useState('')
    const [ocupado, setOcupado] = useState(false)
    const [semRede, setSemRede] = useState(false)
    const estadoRef = useRef(estado)
    estadoRef.current = estado

    // Só aplica respostas mais recentes do que a última (uma leitura lenta não volta atrás depois de "Seguinte")
    const ultimaLeitura = useRef(new Date(estadoInicial.agora).getTime())
    const aplicar = useCallback((e: EstadoAoVivo) => {
        const t = new Date(e.agora).getTime()
        if (t < ultimaLeitura.current) return
        ultimaLeitura.current = t
        setEstado(e); setDesvio(t - Date.now())
    }, [])

    // Estado de 2 em 2 s; blocos de 30 em 30 s (alguém pode ter corrigido um texto)
    useEffect(() => {
        let vivo = true
        const t = setInterval(async () => {
            try {
                const res = await fetch(`/api/roteiros/${roteiroId}/ao-vivo`, { cache: 'no-store' })
                const r = await res.json() as { estado?: EstadoAoVivo }
                if (vivo && r.estado) { aplicar(r.estado); setSemRede(false) }
            } catch { if (vivo) setSemRede(true) }
        }, 2000)
        const tb = setInterval(async () => { try { const r = await lerBlocos(roteiroId); if (vivo && 'blocos' in r) setBlocos(r.blocos) } catch { /* tenta outra vez */ } }, 30000)
        const tick = setInterval(() => setAgora(Date.now()), 250)
        return () => { vivo = false; clearInterval(t); clearInterval(tb); clearInterval(tick) }
    }, [roteiroId, aplicar])

    // O ecrã não adormece (onde o browser deixa)
    useEffect(() => {
        let lock: WakeLock | null = null
        const pedir = async () => { try { lock = await (navigator as unknown as { wakeLock?: { request: (t: 'screen') => Promise<WakeLock> } }).wakeLock?.request('screen') ?? null } catch { /* sem wake lock */ } }
        void pedir()
        const voltar = () => { if (document.visibilityState === 'visible') void pedir() }
        document.addEventListener('visibilitychange', voltar)
        return () => { document.removeEventListener('visibilitychange', voltar); void lock?.release() }
    }, [])

    const souCondutor = estado.condutorId === euId && !!estado.blocoId
    const blocosRef = useRef(blocos)
    blocosRef.current = blocos
    const pendentes = useRef(0)
    const passo = useCallback(async (dir: 'seguinte' | 'anterior') => {
        const e = estadoRef.current
        if (!e.blocoId) return
        const bs = blocosRef.current
        const k = bs.findIndex((b) => b.id === e.blocoId)
        const novo = bs[dir === 'seguinte' ? k + 1 : k - 1]
        if (!novo) return
        // Avança já no ecrã de quem conduz. As actions do Next seguem por ordem, por isso cada toque chega ao
        // servidor depois do anterior e "deBloco" bate certo. Leituras antigas (de antes do toque) são ignoradas.
        setAviso('')
        const agoraServ = Date.now() + desvioRef.current
        ultimaLeitura.current = Number.MAX_SAFE_INTEGER
        const otimista = { ...e, blocoId: novo.id, blocoDesde: new Date(agoraServ).toISOString() }
        estadoRef.current = otimista
        setEstado(otimista)
        pendentes.current += 1
        try {
            const r = await passoAoVivo(roteiroId, e.blocoId, dir)
            pendentes.current -= 1
            if ('erro' in r) setAviso(r.erro)
            // Só o último toque manda no ecrã (os intermédios já foram ultrapassados)
            if (pendentes.current === 0) { ultimaLeitura.current = 0; if ('estado' in r) aplicar(r.estado) }
        } catch {
            pendentes.current -= 1
            setAviso('Sem rede: o passo pode não ter chegado. Veja se o ecrã acompanha.')
            if (pendentes.current === 0) ultimaLeitura.current = 0
        }
    }, [roteiroId, aplicar])

    // Teclado de quem conduz: → ou espaço = seguinte, ← = anterior
    useEffect(() => {
        if (!souCondutor) return
        const k = (ev: KeyboardEvent) => {
            if ((ev.target as HTMLElement)?.closest('input, textarea, select')) return
            if (ev.key === 'ArrowRight' || ev.key === ' ' || ev.key === 'PageDown') { ev.preventDefault(); void passo('seguinte') }
            if (ev.key === 'ArrowLeft' || ev.key === 'PageUp') { ev.preventDefault(); void passo('anterior') }
        }
        window.addEventListener('keydown', k)
        return () => window.removeEventListener('keydown', k)
    }, [souCondutor, passo])

    const previsto = useMemo(() => horasPrevistas(blocos, inicioPrevisto), [blocos, inicioPrevisto])
    const i = blocos.findIndex((b) => b.id === estado.blocoId)
    const atual = i >= 0 ? blocos[i] : null
    const seguinte = i >= 0 ? blocos[i + 1] ?? null : null
    const proximaDaEquipa = equipa && i >= 0 ? (() => { const j = blocos.findIndex((b, k) => k > i && blocoDaEquipa(b, equipa)); return j > 0 ? { bloco: blocos[j], faltam: j - i } : null })() : null
    const agoraServ = agora + desvio
    const noMomento = estado.blocoDesde ? (agoraServ - new Date(estado.blocoDesde).getTime()) / 1000 : 0
    const restante = atual?.duracaoSeg ? atual.duracaoSeg - noMomento : null
    const decorrido = estado.inicio ? (agoraServ - new Date(estado.inicio).getTime()) / 1000 : 0
    // Atraso = (quando o momento atual começou de facto) − (quando devia começar pela soma das durações anteriores)
    const previstoAteAqui = i >= 0 ? blocos.slice(0, i).reduce((s, b) => s + (b.duracaoSeg ?? 0), 0) : 0
    const atraso = estado.inicio && estado.blocoDesde ? (new Date(estado.blocoDesde).getTime() - new Date(estado.inicio).getTime()) / 1000 - previstoAteAqui + Math.max(0, -(restante ?? 0)) : 0

    async function executar(f: () => Promise<{ ok: true; estado?: EstadoAoVivo } | { erro: string }>) {
        setOcupado(true); setAviso('')
        const r = await f()
        setOcupado(false)
        if ('erro' in r) setAviso(r.erro); else if (r.estado) aplicar(r.estado)
    }

    const chip = 'a-foco inline-flex min-h-[40px] items-center rounded-full border px-3 text-[15px] font-semibold'
    return (
        <div className="app-novo min-h-screen">
            <main className="mx-auto max-w-3xl space-y-4 px-4 pt-20 pb-40 md:pt-6">
                <header className="flex flex-wrap items-center gap-2">
                    <Link href={`/roteiros/${roteiroId}`} className="a-foco inline-flex min-h-[44px] items-center text-[16px] font-semibold underline">← Roteiro</Link>
                    <h1 className="min-w-0 flex-1 truncate text-[18px] font-bold">{titulo}</h1>
                    {semRede ? <span className="rounded-full px-2 py-0.5 text-[13px] font-bold" style={{ background: 'rgba(220,38,38,.15)', color: '#b91c1c' }}>sem rede</span> : null}
                </header>
                <nav aria-label="Equipa" className="flex flex-wrap gap-2">
                    <Link href={`/roteiros/${roteiroId}/ao-vivo`} className={chip} aria-current={!equipa ? 'page' : undefined} style={!equipa ? { background: 'var(--a-texto)', color: 'var(--a-card)' } : { borderColor: 'var(--a-borda)' }}>Todos</Link>
                    {EQUIPAS.map((e) => (
                        <Link key={e} href={`/roteiros/${roteiroId}/ao-vivo?equipa=${e}`} className={chip} aria-current={equipa === e ? 'page' : undefined}
                            style={equipa === e ? { background: COR_EQUIPA[e], color: '#fff', borderColor: COR_EQUIPA[e] } : { borderColor: COR_EQUIPA[e], color: COR_EQUIPA[e] }}>{NOMES_EQUIPA[e]}</Link>
                    ))}
                </nav>

                {!atual ? (
                    <section className="a-card space-y-3 p-6 text-center">
                        <p className="text-[20px] font-bold">O ao vivo ainda não começou.</p>
                        <p className="text-[16px] a-suave">{podeConduzir ? 'Quando começar, quem conduz avança os momentos e todos os ecrãs acompanham.' : 'Deixe esta página aberta: começa sozinha quando a equipa der início.'}</p>
                        {podeConduzir ? (
                            <button type="button" disabled={ocupado} onClick={() => executar(() => comecarAoVivo(roteiroId))} className="a-botao a-botao-principal mx-auto !min-h-[56px] !text-[18px]"><Play size={20} aria-hidden /> Começar ao vivo</button>
                        ) : null}
                    </section>
                ) : (
                    <>
                        <div className="grid grid-cols-3 gap-2 text-center">
                            <Indicador nome="Neste momento" valor={restante === null ? escreverDuracao(noMomento) : (restante < 0 ? '+' : '') + escreverDuracao(Math.abs(restante))}
                                cor={restante !== null && restante < 0 ? '#b91c1c' : restante !== null && restante < 15 ? '#b45309' : undefined} grande />
                            <Indicador nome="Desde o início" valor={escreverDuracao(decorrido)} />
                            <Indicador nome={atraso >= 0 ? 'Atraso' : 'Avanço'} valor={Math.abs(atraso) < 30 ? 'a horas' : escreverDuracao(Math.abs(atraso))} cor={atraso >= 60 ? '#b91c1c' : undefined} />
                        </div>

                        <section aria-label="Agora" className="a-card space-y-3 p-5" style={{ borderLeft: `8px solid ${COR_TIPO[atual.tipo]}` }}>
                            <p className="text-[14px] font-bold uppercase tracking-wide a-suave">Agora · {i + 1} de {blocos.length}{previsto.horas[i] ? ` · previsto ${previsto.horas[i]}` : ''}</p>
                            <div className="flex flex-wrap items-center gap-2">
                                <span className="text-[15px] font-bold uppercase" style={{ color: COR_TIPO[atual.tipo] }}>{NOMES_TIPO[atual.tipo]}</span>
                                {atual.rotulo ? <strong className="text-[24px] leading-tight">{atual.rotulo}</strong> : null}
                                {atual.estado ? <Etiqueta estado={atual.estado} /> : null}
                            </div>
                            {equipa ? <NotasEquipa notas={atual.notas} destaque={equipa} grande /> : null}
                            {atual.texto ? <p className={`whitespace-pre-wrap leading-relaxed ${equipa ? 'line-clamp-4 text-[16px] a-suave' : 'text-[19px]'}`}>{atual.texto}</p> : null}
                            {!equipa ? <NotasEquipa notas={atual.notas} grande /> : null}
                        </section>

                        {proximaDaEquipa && equipa ? (
                            <section aria-label={`Próxima deixa de ${NOMES_EQUIPA[equipa]}`} className="rounded-[14px] p-4" style={{ background: `${COR_EQUIPA[equipa]}1f`, borderLeft: `6px solid ${COR_EQUIPA[equipa]}` }}>
                                <p className="text-[14px] font-bold uppercase" style={{ color: COR_EQUIPA[equipa] }}>Próxima deixa de {NOMES_EQUIPA[equipa]} · {proximaDaEquipa.faltam === 1 ? 'é a seguir' : `daqui a ${proximaDaEquipa.faltam} momentos`}</p>
                                <p className="text-[17px] font-semibold">{proximaDaEquipa.bloco.notas[equipa] || proximaDaEquipa.bloco.texto.slice(0, 160)}</p>
                                <p className="text-[14px] a-suave">{NOMES_TIPO[proximaDaEquipa.bloco.tipo]}{proximaDaEquipa.bloco.rotulo ? ` · ${proximaDaEquipa.bloco.rotulo}` : ''}</p>
                            </section>
                        ) : null}

                        <section aria-label="A seguir" className="a-card space-y-2 p-4" style={{ borderLeft: `5px solid ${seguinte ? COR_TIPO[seguinte.tipo] : 'var(--a-borda)'}`, opacity: 0.9 }}>
                            <p className="text-[14px] font-bold uppercase tracking-wide a-suave">A seguir</p>
                            {seguinte ? (
                                <>
                                    <p className="text-[17px]"><span className="font-bold" style={{ color: COR_TIPO[seguinte.tipo] }}>{NOMES_TIPO[seguinte.tipo]}</span>{seguinte.rotulo ? <> · <strong>{seguinte.rotulo}</strong></> : null}{seguinte.duracaoSeg ? <span className="a-suave"> · {escreverDuracao(seguinte.duracaoSeg)}</span> : null}</p>
                                    {seguinte.texto ? <p className="line-clamp-2 text-[15px] a-suave">{seguinte.texto}</p> : null}
                                    <NotasEquipa notas={seguinte.notas} destaque={equipa} />
                                </>
                            ) : <p className="text-[16px]">Fim do roteiro.</p>}
                        </section>
                        <p className="text-[14px] a-suave">Quem conduz: <strong>{estado.condutor ?? '—'}</strong></p>
                    </>
                )}
                {aviso ? <p role="alert" className="text-[15px]" style={{ color: 'var(--a-perigo, #c0392b)' }}>{aviso}</p> : null}
            </main>

            {atual && podeConduzir ? (
                <div className="fixed inset-x-0 bottom-[60px] z-30 border-t p-3 md:bottom-0" style={{ background: 'var(--a-card)', borderColor: 'var(--a-borda)' }}>
                    <div className="mx-auto flex max-w-3xl items-center gap-2">
                        {souCondutor ? (
                            <>
                                <button type="button" onClick={() => passo('anterior')} disabled={i <= 0} className="a-botao a-botao-secundario !min-h-[64px] flex-1 !text-[18px]" aria-label="Momento anterior"><ChevronLeft size={24} aria-hidden /> Anterior</button>
                                <button type="button" onClick={() => passo('seguinte')} disabled={!seguinte} className="a-botao a-botao-principal !min-h-[64px] flex-[2] !text-[20px]" aria-label="Momento seguinte">Seguinte <ChevronRight size={26} aria-hidden /></button>
                                <button type="button" onClick={() => { if (confirm('Terminar o ao vivo? Os tempos ficam guardados no Histórico.')) void executar(() => terminarAoVivo(roteiroId)) }} disabled={ocupado} className="a-foco min-h-[64px] min-w-[56px] rounded-[12px] border" style={{ borderColor: 'var(--a-borda)' }} aria-label="Terminar o ao vivo"><Square size={20} className="mx-auto" /></button>
                            </>
                        ) : (
                            <button type="button" disabled={ocupado} onClick={() => { if (confirm(`${estado.condutor ?? 'Outra pessoa'} está a conduzir. Passar a conduzir no seu lugar?`)) void executar(() => assumirConducao(roteiroId)) }} className="a-botao a-botao-secundario !min-h-[56px] w-full">Assumir a condução</button>
                        )}
                    </div>
                </div>
            ) : null}
        </div>
    )
}

function Indicador({ nome, valor, cor, grande = false }: { nome: string; valor: string; cor?: string; grande?: boolean }) {
    return (
        <div className="a-card p-2">
            <p className="text-[12px] font-semibold uppercase a-suave">{nome}</p>
            <p className={`font-bold tabular-nums ${grande ? 'text-[28px]' : 'text-[20px]'}`} style={cor ? { color: cor } : undefined}>{valor}</p>
        </div>
    )
}

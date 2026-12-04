'use client'

// Editor de uma arte livre (Estúdio de artes), por passos: 1 Modelo (galeria com a arte verdadeira), 2 Cores, 3 Textos (+ foto e fundo),
// 4 Ver e descarregar (uma pré-visualização grande: Telão | Post | Story | YouTube). Legenda e WhatsApp saem dos 5 textos.
import { useCallback, useEffect, useMemo, useRef, useState, useTransition, type ReactNode } from 'react'
import { Check, Copy, Download, ImagePlus, Save, Share2, Trash2 } from 'lucide-react'
import { guardarArte } from '@/app/midia/artes/actions'
import { ESTILOS, FUNDOS_PRONTOS, PALETAS } from '@/lib/divulgacao'
import type { FotoKit, Receita } from '@/lib/divulgacao-kit'
import {
    CHAVES_TEXTO, FORMATOS_ARTE, LIMITES_TEXTOS_ARTE, ROTULOS_TEXTO, TIPO_LIVRE, enderecoDaArte, legendaDaArte, whatsappDaArte,
    type DadosArte, type FormatoArte,
} from '@/lib/artes'
import { enviarImagem } from '@/components/app/enviar-imagem'
import { Bolinha } from '@/components/app/DivulgacaoEstilo'
import { AVISO_PARTILHA, partilharArte } from '@/lib/partilhar-arte'

const campo = 'min-h-[48px] w-full rounded-[12px] border px-3 text-[16px]'
const estiloCampo = { borderColor: 'var(--a-borda)', background: 'var(--a-card)', color: 'var(--a-texto)' }
const chip = 'a-foco flex min-h-[44px] items-center gap-2 rounded-full border px-3 text-[15px]'
const ativoCss = { background: 'var(--a-texto)', color: 'var(--a-card)', borderColor: 'var(--a-texto)' }
const FOCOS = [{ nome: 'Cima', v: '50% 15%' }, { nome: 'Meio', v: '50% 40%' }, { nome: 'Baixo', v: '50% 75%' }]
const AJUDA: Partial<Record<(typeof CHAVES_TEXTO)[number], string>> = { quandoTexto: 'Ex.: Sábado, 14 dez · 19h30. Vazio: a imagem sai sem data.' }
const CHAVE_FORMATO = 'artes:formato'
const DADOS_EXEMPLO: DadosArte = { _textos: { titulo: 'Título do evento', subtitulo: 'Subtítulo', quandoTexto: 'Sábado, 14 dez · 19h30' } }
const DATA_EXEMPLO = new Date('2026-12-14T12:00:00Z')   // fixa: o endereço das miniaturas não muda de um dia para o outro

/** Imagem grande: mantém a anterior (mais clara) enquanto a nova chega; só conta a última; larga o pedido antigo. */
function ImagemGrande({ src, alt }: { src: string; alt: string }) {
    const [atual, setAtual] = useState<string | null>(null)
    const [aCarregar, setACarregar] = useState(true)
    const [erro, setErro] = useState(false)
    useEffect(() => {
        let vivo = true
        setACarregar(true); setErro(false)
        const img = new window.Image()
        img.onload = () => { if (vivo) { setAtual(src); setACarregar(false) } }
        img.onerror = () => { if (vivo) { setErro(true); setACarregar(false) } }
        img.src = src
        return () => { vivo = false; img.onload = null; img.onerror = null; img.src = '' }
    }, [src])
    return (
        <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {atual ? <img src={atual} alt={alt} className="block h-full w-full object-cover transition-opacity" style={{ opacity: aCarregar ? 0.45 : 1 }} /> : null}
            {!atual && !erro ? <p className="flex h-full items-center justify-center text-[15px] a-suave">A desenhar…</p> : null}
            {erro ? <p role="alert" className="flex h-full items-center justify-center px-4 text-center text-[15px]">Não foi possível desenhar a imagem. Tente de novo.</p> : null}
        </>
    )
}

/** O valor só muda depois de `ms` sem alterações (as pré-visualizações não desenham a cada tecla). */
function useAtrasado<T>(valor: T, ms: number): T {
    const [v, setV] = useState(valor)
    useEffect(() => { const t = setTimeout(() => setV(valor), ms); return () => clearTimeout(t) }, [valor, ms])
    return v
}

function Passo({ n, titulo, children }: { n: number; titulo: string; children: ReactNode }) {
    return (
        <section className="a-card space-y-4 p-4" aria-labelledby={`passo-${n}`}>
            <h2 id={`passo-${n}`} className="flex items-center gap-3 text-[19px] font-bold">
                <span aria-hidden className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[16px]" style={{ background: 'var(--a-texto)', color: 'var(--a-card)' }}>{n}</span>
                {titulo}
            </h2>
            {children}
        </section>
    )
}

type Props = { id: string; dadosIniciais: DadosArte; receitaInicial: Receita }

export default function EditorArte({ id, dadosIniciais, receitaInicial }: Props) {
    const [dados, setDados] = useState<DadosArte>(dadosIniciais)
    const [receita, setReceita] = useState<Receita>(receitaInicial)
    const [sujo, setSujo] = useState(false)
    const [msg, setMsg] = useState<{ ok: boolean; texto: string } | null>(null)
    const [aGuardar, guardar] = useTransition()
    const [aEnviar, setAEnviar] = useState(false)
    const [copiado, setCopiado] = useState('')
    const [formato, setFormato] = useState<FormatoArte>('post')
    const [podePartilhar, setPodePartilhar] = useState(false)
    const ficheiro = useRef<HTMLInputElement>(null)

    // o separador escolhido fica neste aparelho
    useEffect(() => {
        try { const f = localStorage.getItem(CHAVE_FORMATO); if (FORMATOS_ARTE.some((x) => x.id === f)) setFormato(f as FormatoArte) } catch { /* sem armazenamento */ }
        setPodePartilhar(typeof navigator !== 'undefined' && typeof navigator.share === 'function')
    }, [])
    const escolherFormato = (f: FormatoArte) => { setFormato(f); try { localStorage.setItem(CHAVE_FORMATO, f) } catch { /* só nesta visita */ } }

    const textos = dados._textos ?? {}
    const mudarTexto = (k: (typeof CHAVES_TEXTO)[number], v: string) => { setDados((d) => ({ ...d, _textos: { ...(d._textos ?? {}), [k]: v } })); setSujo(true); setMsg(null) }
    const mudarReceita = (p: Partial<Receita>) => { setReceita((r) => ({ ...r, ...p })); setSujo(true); setMsg(null) }

    // Pré-visualização grande: ~1 s depois de parar de escrever (só o formato do separador escolhido)
    const atrasado = useAtrasado({ dados, receita }, 1000)
    // Galeria de modelos: texto de EXEMPLO fixo + cores, formato e foto escolhidos. O endereço não muda ao escrever (vem da memória).
    const miniaturas = useMemo(
        () => ESTILOS.map((e) => ({ ...e, src: `${enderecoDaArte(TIPO_LIVRE, DADOS_EXEMPLO, { ...receita, estilo: e.id }, formato, DATA_EXEMPLO)}&previa=1&w=320` })),
        [receita, formato],
    )
    const endereco = (f: FormatoArte) => enderecoDaArte(TIPO_LIVRE, dados, receita, f)
    const grande = `${enderecoDaArte(TIPO_LIVRE, atrasado.dados, atrasado.receita, formato)}&previa=1&w=640`
    const proporcao = FORMATOS_ARTE.find((f) => f.id === formato)!.proporcao

    // Aviso ao sair com alterações por guardar
    useEffect(() => {
        if (!sujo) return
        const f = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = '' }
        window.addEventListener('beforeunload', f)
        return () => window.removeEventListener('beforeunload', f)
    }, [sujo])

    const gravar = useCallback(() => guardar(async () => {
        const r = await guardarArte(id, dados, receita)
        if ('erro' in r) { setMsg({ ok: false, texto: r.erro }); return }
        setSujo(false); setMsg({ ok: true, texto: 'Guardado.' })
    }), [id, dados, receita])

    async function escolherFoto(file: File) {
        setAEnviar(true); setMsg(null)
        try {
            const j = await enviarImagem(file, 'foto')
            const f: FotoKit = { url: j.url, foco: '50% 30%', w: j.largura, h: j.altura, recorte: j.recorte }
            mudarReceita({ fotoV: f, fotoH: f })
        } catch (e) { setMsg({ ok: false, texto: e instanceof Error ? e.message : 'Não foi possível enviar a foto.' }) }
        finally { setAEnviar(false) }
    }
    const foto = receita.fotoV ?? receita.fotoH
    const mudarFoco = (foco: string) => { if (foto) { const f = { ...foto, foco }; mudarReceita({ fotoV: f, fotoH: f }) } }

    const legenda = useMemo(() => legendaDaArte(TIPO_LIVRE, atrasado.dados), [atrasado.dados])
    const whats = useMemo(() => whatsappDaArte(TIPO_LIVRE, atrasado.dados), [atrasado.dados])
    async function copiar(nome: string, texto: string) {
        try { await navigator.clipboard.writeText(texto); setCopiado(nome); setTimeout(() => setCopiado(''), 2000) }
        catch { setMsg({ ok: false, texto: 'Não consegui copiar. Selecione o texto e copie à mão.' }) }
    }

    async function partilhar() {
        setMsg(null)
        const r = await partilharArte(endereco(formato), `arte-${formato}.png`, whatsappDaArte(TIPO_LIVRE, dados))
        if (r !== 'cancelada') setMsg({ ok: r === 'partilhada', texto: AVISO_PARTILHA[r] })
    }
    // "Descarregar as 4": uma a uma, com uma pausa, para o browser não bloquear
    async function descarregarTodas() {
        for (const f of FORMATOS_ARTE) {
            const a = document.createElement('a')
            a.href = `${endereco(f.id)}&download=1`; a.download = `arte-${f.ficheiro}.png`
            document.body.appendChild(a); a.click(); a.remove()
            await new Promise((r) => setTimeout(r, 900))
        }
    }

    return (
        <div className="space-y-6">
            <div className="grid gap-6 lg:grid-cols-2 lg:items-start">
                <div className="space-y-6">
                    <Passo n={1} titulo="Modelo">
                        <p className="text-[14px] a-suave">Exemplo com texto de amostra; a sua arte aparece em grande no passo 4. Toque para escolher.</p>
                        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                            {miniaturas.map((m) => {
                                const ativo = receita.estilo === m.id
                                return (
                                    <button key={m.id} type="button" aria-pressed={ativo} onClick={() => mudarReceita({ estilo: m.id })}
                                        className="a-foco space-y-1 rounded-[14px] border p-1.5 text-left"
                                        style={{ borderColor: ativo ? 'var(--a-destaque)' : 'var(--a-borda)', borderWidth: ativo ? 3 : 1, background: 'var(--a-card)' }}>
                                        <span className="block overflow-hidden rounded-[10px]" style={{ aspectRatio: proporcao, background: 'var(--a-borda)' }}>
                                            {/* eslint-disable-next-line @next/next/no-img-element */}
                                            <img key={m.src} src={m.src} alt="" loading="lazy" className="block h-full w-full object-cover" />
                                        </span>
                                        <span className="block px-1 text-[15px] font-bold leading-tight">{m.nome}</span>
                                        <span className="block px-1 text-[13px]" style={{ color: ativo ? 'var(--a-destaque)' : 'var(--a-suave)' }}>{ativo ? '✓ Escolhido' : 'Escolher'}</span>
                                    </button>
                                )
                            })}
                        </div>
                    </Passo>

                    <Passo n={2} titulo="Cores">
                        <div className="flex flex-wrap gap-2">
                            {PALETAS.map((p) => (
                                <button key={p.id} type="button" aria-pressed={receita.paleta === p.id} onClick={() => mudarReceita({ paleta: p.id })} className={chip} style={receita.paleta === p.id ? ativoCss : estiloCampo}>
                                    <Bolinha paleta={p.id} /> {p.nome}{receita.paleta === p.id ? <Check size={16} aria-hidden /> : null}
                                </button>
                            ))}
                        </div>
                    </Passo>

                    <Passo n={3} titulo="Textos">
                        {CHAVES_TEXTO.map((k) => {
                            const max = LIMITES_TEXTOS_ARTE[k], v = textos[k] ?? ''
                            return (
                                <div key={k} className="space-y-1">
                                    <label htmlFor={`t-${k}`} className="text-[16px] font-semibold">{ROTULOS_TEXTO[k]}</label>
                                    {k === 'textoLivre'
                                        ? <textarea id={`t-${k}`} className={`${campo} py-2`} style={estiloCampo} rows={3} maxLength={max} value={v} onChange={(e) => mudarTexto(k, e.target.value)} />
                                        : <input id={`t-${k}`} className={campo} style={estiloCampo} maxLength={max} value={v} onChange={(e) => mudarTexto(k, e.target.value)} />}
                                    <p className="text-[14px] a-suave">{AJUDA[k] ? `${AJUDA[k]} ` : ''}({v.length}/{max})</p>
                                </div>
                            )
                        })}

                        <fieldset className="space-y-2">
                            <legend className="text-[16px] font-semibold">Foto</legend>
                            <input ref={ficheiro} type="file" accept="image/*" className="sr-only" aria-label="Escolher foto"
                                onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void escolherFoto(f) }} />
                            <div className="flex flex-wrap items-center gap-2">
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                {foto ? <img src={foto.url} alt="Foto escolhida" className="h-16 w-16 rounded-[10px] object-cover" /> : null}
                                <button type="button" disabled={aEnviar} onClick={() => ficheiro.current?.click()} className="a-botao a-botao-secundario"><ImagePlus size={18} aria-hidden /> {aEnviar ? 'A enviar…' : foto ? 'Trocar foto' : 'Escolher foto'}</button>
                                {foto ? <button type="button" onClick={() => mudarReceita({ fotoV: null, fotoH: null })} className="a-botao a-botao-secundario"><Trash2 size={18} aria-hidden /> Tirar</button> : null}
                            </div>
                            {foto ? (
                                <div className="flex flex-wrap items-center gap-2">
                                    <span className="text-[15px] a-suave">Foco:</span>
                                    {FOCOS.map((f) => (
                                        <button key={f.v} type="button" aria-pressed={foto.foco === f.v} onClick={() => mudarFoco(f.v)} className={chip} style={foto.foco === f.v ? ativoCss : estiloCampo}>{f.nome}</button>
                                    ))}
                                </div>
                            ) : <p className="text-[14px] a-suave">Opcional. Aparece nas artes das redes.</p>}
                        </fieldset>

                        {receita.estilo === 'foto' ? (
                            <fieldset className="space-y-2">
                                <legend className="text-[16px] font-semibold">Fundo</legend>
                                <div className="flex flex-wrap gap-2">
                                    {[{ id: '', nome: 'Só cores' }, ...FUNDOS_PRONTOS].map((f) => (
                                        <button key={f.id || 'cores'} type="button" aria-pressed={receita.fundo === f.id} onClick={() => mudarReceita({ fundo: f.id })} className={chip} style={receita.fundo === f.id ? ativoCss : estiloCampo}>{f.nome}</button>
                                    ))}
                                </div>
                            </fieldset>
                        ) : null}
                    </Passo>
                </div>

                <div className="lg:sticky lg:top-4">
                    <Passo n={4} titulo="Ver e descarregar">
                        <div role="tablist" aria-label="Formato" className="grid grid-cols-4 gap-1.5">
                            {FORMATOS_ARTE.map((f) => (
                                <button key={f.id} role="tab" type="button" aria-selected={formato === f.id} onClick={() => escolherFormato(f.id)}
                                    className="a-foco min-h-[44px] rounded-[12px] border px-1 text-[14px] font-bold" style={formato === f.id ? ativoCss : estiloCampo}>
                                    {f.id === 'youtube' ? 'YouTube' : f.nome}
                                </button>
                            ))}
                        </div>
                        <div className="mx-auto overflow-hidden rounded-[12px]" style={{ aspectRatio: proporcao, background: 'var(--a-borda)', maxHeight: '70vh', maxWidth: formato === 'story' ? 'min(100%, 360px)' : formato === 'post' ? 'min(100%, 480px)' : '100%' }}>
                            <ImagemGrande src={grande} alt={`Pré-visualização: ${FORMATOS_ARTE.find((f) => f.id === formato)!.nome}`} />
                        </div>
                        <div className="flex flex-wrap gap-2">
                            <a href={`${endereco(formato)}&download=1`} download className="a-botao a-botao-principal a-foco"><Download size={18} aria-hidden /> Descarregar</a>
                            {podePartilhar ? <button type="button" onClick={partilhar} className="a-botao a-botao-secundario"><Share2 size={18} aria-hidden /> Partilhar</button> : null}
                            <button type="button" onClick={() => void descarregarTodas()} className="a-botao a-botao-secundario"><Download size={18} aria-hidden /> Descarregar as 4</button>
                        </div>
                    </Passo>
                </div>
            </div>

            <section className="grid gap-4 md:grid-cols-2" aria-label="Textos para publicar">
                {[{ id: 'legenda', nome: 'Legenda das redes', texto: legenda }, { id: 'whatsapp', nome: 'Mensagem de WhatsApp', texto: whats }].map((t) => (
                    <div key={t.id} className="a-card space-y-2 p-4">
                        <div className="flex items-center justify-between gap-2">
                            <h2 className="text-[19px] font-bold">{t.nome}</h2>
                            <button type="button" onClick={() => copiar(t.id, t.texto)} className="a-botao a-botao-secundario !min-h-[44px]">{copiado === t.id ? <Check size={18} aria-hidden /> : <Copy size={18} aria-hidden />} {copiado === t.id ? 'Copiado' : 'Copiar'}</button>
                        </div>
                        <pre className="whitespace-pre-wrap break-words font-sans text-[15px] leading-relaxed">{t.texto}</pre>
                    </div>
                ))}
            </section>

            {/* telemóvel: por cima da barra de baixo; computador: cola-se ao fundo da coluna (a barra lateral não a tapa) */}
            <div className="fixed inset-x-0 bottom-[calc(72px+env(safe-area-inset-bottom))] z-40 px-3 md:sticky md:inset-x-auto md:bottom-3 md:z-20 md:px-0">
                <div className="a-card flex items-center gap-3 p-3 shadow-lg">
                    <button type="button" onClick={gravar} disabled={aGuardar || !sujo} className="a-botao a-botao-principal"><Save size={18} aria-hidden /> {aGuardar ? 'A guardar…' : 'Guardar'}</button>
                    <p role="status" className="min-w-0 text-[15px]" style={msg && !msg.ok ? { color: 'var(--a-perigo, #c0392b)' } : undefined}>
                        {msg ? msg.texto : sujo ? 'Há alterações por guardar.' : 'Tudo guardado.'}
                    </p>
                </div>
            </div>
        </div>
    )
}

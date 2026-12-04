'use client'

// Estúdio de artes: o botão "Nova arte" e as artes guardadas (miniatura do post, procura, Abrir, Duplicar, Apagar).
import { useMemo, useState, useTransition } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Copy, Plus, Search, Trash2 } from 'lucide-react'
import { apagarArte, criarArte, duplicarArte } from '@/app/midia/artes/actions'

export function NovaArte() {
    const router = useRouter()
    const [ocupado, iniciar] = useTransition()
    const [erro, setErro] = useState('')
    const criar = () => iniciar(async () => {
        setErro('')
        const r = await criarArte()
        if ('erro' in r) { setErro(r.erro); return }
        router.push(`/midia/artes/${r.id}`)
    })
    return (
        <div className="space-y-2">
            <button type="button" disabled={ocupado} onClick={criar} className="a-botao a-botao-principal w-full sm:w-auto"><Plus size={20} aria-hidden /> {ocupado ? 'A criar…' : 'Nova arte'}</button>
            {erro ? <p role="alert" className="text-[15px]" style={{ color: 'var(--a-perigo, #c0392b)' }}>{erro}</p> : null}
        </div>
    )
}

type Guardada = { id: string; titulo: string; quem: string; quando: string; miniatura: string }
const dataHora = (iso: string) => new Date(iso).toLocaleString('pt-PT', { timeZone: 'Europe/Lisbon', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
const semAcentos = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

export function ArtesGuardadas({ artes }: { artes: Guardada[] }) {
    const router = useRouter()
    const [ocupado, iniciar] = useTransition()
    const [erro, setErro] = useState('')
    const [procura, setProcura] = useState('')
    const visiveis = useMemo(() => { const q = semAcentos(procura.trim()); return q ? artes.filter((a) => semAcentos(a.titulo).includes(q)) : artes }, [artes, procura])

    const duplicar = (a: Guardada) => iniciar(async () => {
        setErro('')
        const r = await duplicarArte(a.id)
        if ('erro' in r) { setErro(r.erro); return }
        router.push(`/midia/artes/${r.id}`)
    })
    const apagar = (a: Guardada) => {
        if (!confirm(`Apagar a arte «${a.titulo}»? Não dá para desfazer.`)) return
        iniciar(async () => {
            setErro('')
            const r = await apagarArte(a.id)
            if ('erro' in r) setErro(r.erro)
            router.refresh()
        })
    }

    if (artes.length === 0) return <p className="text-[16px] a-suave">Ainda não há artes guardadas. Carregue em &quot;Nova arte&quot; para começar.</p>
    return (
        <div className="space-y-3">
            <div className="relative">
                <Search size={18} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 a-suave" />
                <input type="search" value={procura} onChange={(e) => setProcura(e.target.value)} placeholder="Procurar pelo título" aria-label="Procurar artes pelo título"
                    className="min-h-[48px] w-full rounded-[12px] border pl-10 pr-3 text-[16px]" style={{ borderColor: 'var(--a-borda)', background: 'var(--a-card)', color: 'var(--a-texto)' }} />
            </div>
            {erro ? <p role="alert" className="text-[15px]" style={{ color: 'var(--a-perigo, #c0392b)' }}>{erro}</p> : null}
            {visiveis.length === 0 ? <p className="text-[16px] a-suave">Nenhuma arte com esse título.</p> : (
                <ul className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">
                    {visiveis.map((a) => (
                        <li key={a.id} className="a-card flex min-w-0 flex-col gap-2 p-2">
                            <Link href={`/midia/artes/${a.id}`} className="a-foco block space-y-2" aria-label={`Abrir ${a.titulo}`}>
                                <span className="block overflow-hidden rounded-[10px]" style={{ aspectRatio: '4 / 5', background: 'var(--a-borda)' }}>
                                    {/* eslint-disable-next-line @next/next/no-img-element */}
                                    <img src={a.miniatura} alt="" loading="lazy" className="block h-full w-full object-cover" />
                                </span>
                                <span className="block break-words px-1 text-[16px] font-bold leading-snug">{a.titulo}</span>
                                <span className="block px-1 text-[13px] a-suave">Mudada a {dataHora(a.quando)}{a.quem ? ` por ${a.quem}` : ''}</span>
                            </Link>
                            <div className="mt-auto flex flex-col gap-2">
                                <Link href={`/midia/artes/${a.id}`} className="a-botao a-botao-principal a-foco !min-h-[44px]">Abrir</Link>
                                <div className="grid grid-cols-2 gap-2">
                                    <button type="button" disabled={ocupado} onClick={() => duplicar(a)} className="a-botao a-botao-secundario !min-h-[44px] !px-2 text-[15px]"><Copy size={16} aria-hidden /> Duplicar</button>
                                    <button type="button" disabled={ocupado} onClick={() => apagar(a)} className="a-botao a-botao-secundario !min-h-[44px] !px-2 text-[15px]" aria-label={`Apagar ${a.titulo}`}><Trash2 size={16} aria-hidden /> Apagar</button>
                                </div>
                            </div>
                        </li>
                    ))}
                </ul>
            )}
        </div>
    )
}

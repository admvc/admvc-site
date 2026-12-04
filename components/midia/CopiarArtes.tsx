'use client'

// Divulgação do culto: "Copiar de…" (as artes de outro culto, sem a data escrita à mão) e "Repetir no dia seguinte"
// (eventos de vários dias, ex.: congresso — cria o evento do dia seguinte na Agenda se ainda não existir).
import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { CalendarPlus, Copy } from 'lucide-react'
import { copiarKitDeOutroCulto, eventoDoDiaSeguinte, repetirNoDiaSeguinte } from '@/actions/divulgacao-actions'

const curto = (iso: string) => new Date(iso).toLocaleString('pt-PT', { timeZone: 'UTC', weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })

export default function CopiarArtes({ eventoId, temKit, origens }: { eventoId: number; temKit: boolean; origens: { id: number; nome: string; data: string }[] }) {
    const router = useRouter()
    const [origem, setOrigem] = useState('')
    const [aberto, setAberto] = useState(false)
    const [msg, setMsg] = useState<{ ok: boolean; texto: string } | null>(null)
    const [ocupado, iniciar] = useTransition()

    const copiar = () => iniciar(async () => {
        const o = origens.find((x) => String(x.id) === origem)
        if (!o) return
        if (temKit && !confirm(`Este culto já tem artes guardadas. Substituir pelas de «${o.nome}» (${curto(o.data)})?`)) return
        const r = await copiarKitDeOutroCulto(eventoId, o.id)
        if ('error' in r) { setMsg({ ok: false, texto: r.error }); return }
        setMsg({ ok: true, texto: `Copiadas as artes de «${o.nome}». Reveja os textos e a data, e publique.` })
        setOrigem(''); setAberto(false); router.refresh()
    })

    const repetir = () => iniciar(async () => {
        const v = await eventoDoDiaSeguinte(eventoId)
        if ('error' in v) { setMsg({ ok: false, texto: v.error }); return }
        const pergunta = v.seguinte
            ? `Copiar estas artes para «${v.seguinte.nome}» (${curto(v.seguinte.data)})?`
            : `Não há nenhum evento no dia seguinte. Criar «${v.sugestao.nome}» na Agenda a ${curto(v.sugestao.data)} e copiar estas artes para lá?`
        if (!confirm(pergunta)) return
        const r = await repetirNoDiaSeguinte(eventoId, !v.seguinte)
        if ('error' in r) { setMsg({ ok: false, texto: r.error }); return }
        router.push(`/midia/divulgacao?evento=${r.id}`)
        setMsg({ ok: true, texto: r.criado ? 'Evento criado na Agenda e artes copiadas.' : 'Artes copiadas para o dia seguinte.' })
    })

    return (
        <section aria-label="Copiar artes" className="space-y-2">
            <div className="flex flex-wrap gap-2">
                {origens.length > 0 && (
                    <button type="button" onClick={() => setAberto((v) => !v)} aria-expanded={aberto} className="a-botao a-botao-secundario !min-h-[44px]"><Copy size={18} aria-hidden /> Copiar de outro culto…</button>
                )}
                {temKit && (
                    <button type="button" onClick={repetir} disabled={ocupado} className="a-botao a-botao-secundario !min-h-[44px]"><CalendarPlus size={18} aria-hidden /> Repetir no dia seguinte</button>
                )}
            </div>
            {aberto && origens.length > 0 && (
                <div className="a-card flex flex-wrap items-end gap-2 p-3">
                    <label className="min-w-[14rem] flex-1 space-y-1">
                        <span className="block text-[14px] font-semibold">Copiar as artes de</span>
                        <select value={origem} onChange={(e) => setOrigem(e.target.value)} className="a-foco min-h-[48px] w-full rounded-[12px] border px-3 text-[15px]"
                            style={{ background: 'var(--a-card)', borderColor: 'var(--a-borda)', color: 'var(--a-texto)' }}>
                            <option value="">Escolher…</option>
                            {origens.map((o) => <option key={o.id} value={o.id}>{curto(o.data)} · {o.nome}</option>)}
                        </select>
                    </label>
                    <button type="button" onClick={copiar} disabled={!origem || ocupado} className="a-botao a-botao-principal !min-h-[48px]"><Copy size={18} aria-hidden /> Copiar</button>
                    <p className="w-full text-[14px] a-suave">Vem tudo (estilo, cores, fotos, títulos e textos) menos a data escrita à mão, que passa a ser a deste culto.</p>
                </div>
            )}
            {msg && <p role={msg.ok ? 'status' : 'alert'} className="text-[15px]" style={msg.ok ? undefined : { color: 'var(--a-perigo, #c0392b)' }}>{msg.texto}</p>}
        </section>
    )
}

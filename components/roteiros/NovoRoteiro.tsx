'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { criarRoteiro } from '@/app/roteiros/actions'

export default function NovoRoteiro() {
    const router = useRouter()
    const [titulo, setTitulo] = useState('')
    const [erro, setErro] = useState('')
    const [ocupado, setOcupado] = useState(false)
    async function criar(e: React.FormEvent) {
        e.preventDefault()
        setOcupado(true); setErro('')
        const r = await criarRoteiro(titulo)
        setOcupado(false)
        if ('erro' in r) setErro(r.erro); else router.push(`/roteiros/${r.id}`)
    }
    return (
        <form onSubmit={criar} className="a-card flex flex-wrap items-end gap-3 p-4">
            <label className="min-w-0 flex-1 space-y-1">
                <span className="text-[15px] font-semibold">Novo roteiro</span>
                <input value={titulo} onChange={(e) => setTitulo(e.target.value)} placeholder="Ex.: Cantata de Natal 2026"
                    className="min-h-[48px] w-full rounded-[12px] border px-3 text-[16px]" style={{ borderColor: 'var(--a-borda)', background: 'var(--a-card)', color: 'var(--a-texto)' }} />
            </label>
            <button type="submit" disabled={ocupado} className="a-botao a-botao-principal !min-h-[48px]">{ocupado ? 'A criar…' : 'Criar'}</button>
            {erro ? <p role="alert" className="w-full text-[15px]" style={{ color: 'var(--a-perigo, #c0392b)' }}>{erro}</p> : null}
        </form>
    )
}

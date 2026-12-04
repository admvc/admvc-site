'use client'

// Botão fixo em baixo (só no telemóvel): leva ao formulário e desaparece quando o formulário está à vista.
import { useEffect, useState } from 'react'
import { ArrowDown } from 'lucide-react'

export default function BotaoFixo({ alvo, texto, fundo, cor }: { alvo: string; texto: string; fundo: string; cor: string }) {
    const [visivel, setVisivel] = useState(true)

    useEffect(() => {
        const el = document.getElementById(alvo)
        if (!el || typeof IntersectionObserver === 'undefined') return
        const o = new IntersectionObserver(([e]) => setVisivel(!e.isIntersecting), { threshold: 0.12 })
        o.observe(el)
        return () => o.disconnect()
    }, [alvo])

    return (
        <div aria-hidden={!visivel} inert={!visivel}
            className={`lg:hidden fixed inset-x-0 bottom-0 z-30 px-4 pt-3 transition-all duration-300 ${visivel ? 'translate-y-0 opacity-100' : 'translate-y-full opacity-0 pointer-events-none'}`}
            style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))', background: `linear-gradient(to top, ${fundo} 55%, transparent)` }}>
            <a href={`#${alvo}`} className="flex min-h-[54px] w-full items-center justify-center gap-2 rounded-2xl text-[17px] font-bold shadow-lg"
                style={{ background: cor, color: texto, boxShadow: '0 8px 24px rgba(0,0,0,.25)' }}>
                Inscrever-me <ArrowDown size={18} aria-hidden />
            </a>
        </div>
    )
}

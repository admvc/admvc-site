// Divulgação (Mídia): um só sítio com três separadores — Culto (artes do culto), Agenda (semana | mês) e Artes (livres).
import Link from 'next/link'

const ABAS = [
    { id: 'culto', nome: 'Culto', href: '/midia/divulgacao' },
    { id: 'agenda', nome: 'Agenda', href: '/midia/agenda' },
    { id: 'artes', nome: 'Artes', href: '/midia/artes' },
] as const

export default function AbasDivulgacao({ atual }: { atual: (typeof ABAS)[number]['id'] }) {
    return (
        <nav aria-label="Divulgação" className="grid grid-cols-3 gap-2">
            {ABAS.map((a) => (
                <Link key={a.id} href={a.href} aria-current={a.id === atual ? 'page' : undefined}
                    className="a-foco flex min-h-[48px] items-center justify-center rounded-[14px] border text-[16px] font-bold"
                    style={a.id === atual ? { background: 'var(--a-texto)', color: 'var(--a-card)', borderColor: 'var(--a-texto)' } : { background: 'var(--a-card)', borderColor: 'var(--a-borda)', color: 'var(--a-texto)' }}>
                    {a.nome}
                </Link>
            ))}
        </nav>
    )
}

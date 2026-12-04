// Ensaio: só as falas, em letra grande. Escolhendo a personagem, as falas dela ficam em destaque e as dos outros
// aparecem pequenas (servem de deixa). As músicas aparecem como marcos.
import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { getSessionData } from '@/lib/auth-utils'
import { acessoAoRoteiro, blocosDoRoteiro, personagemDe } from '@/lib/roteiros'

export const dynamic = 'force-dynamic'

export default async function Ensaio({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ p?: string }> }) {
    const [{ id }, { p }] = await Promise.all([params, searchParams])
    const sessao = await getSessionData()
    if (!sessao) redirect('/membros/login')
    const acesso = await acessoAoRoteiro(sessao, id)
    if (!acesso) notFound()
    const blocos = (await blocosDoRoteiro(sessao.tenantId, acesso.roteiro.id, sessao.membroId)).filter((b) => b.tipo === 'FALA' || b.tipo === 'MUSICA')
    const personagens = [...new Set(blocos.filter((b) => b.tipo === 'FALA').map((b) => personagemDe(b.rotulo)).filter(Boolean))]
    const escolhida = p ? personagemDe(p) : null
    const chip = 'a-foco inline-flex min-h-[44px] items-center rounded-full border px-4 text-[16px] font-semibold'

    return (
        <div className="app-novo min-h-screen">
            <main className="mx-auto max-w-2xl space-y-5 px-4 pt-20 pb-24 md:pt-8">
                <Link href={`/roteiros/${acesso.roteiro.id}`} className="a-foco inline-flex min-h-[44px] items-center text-[16px] font-semibold underline print:hidden">← Roteiro</Link>
                <header className="space-y-2">
                    <h1 className="text-[24px] font-bold">Ensaio · {acesso.roteiro.titulo}</h1>
                    <p className="text-[16px] a-suave print:hidden">Escolha a personagem: as falas dela ficam em grande e as dos outros servem de deixa.</p>
                    <nav aria-label="Personagem" className="flex flex-wrap gap-2 print:hidden">
                        <Link href={`/roteiros/${acesso.roteiro.id}/ensaio`} className={chip} aria-current={!escolhida ? 'page' : undefined}
                            style={!escolhida ? { background: 'var(--a-texto)', color: 'var(--a-card)' } : { borderColor: 'var(--a-borda)' }}>Todas</Link>
                        {personagens.map((n) => (
                            <Link key={n} href={`/roteiros/${acesso.roteiro.id}/ensaio?p=${encodeURIComponent(n)}`} className={chip} aria-current={escolhida === n ? 'page' : undefined}
                                style={escolhida === n ? { background: 'var(--a-texto)', color: 'var(--a-card)' } : { borderColor: 'var(--a-borda)' }}>{n}</Link>
                        ))}
                    </nav>
                </header>
                <ol className="space-y-4">
                    {blocos.map((b) => {
                        if (b.tipo === 'MUSICA') return <li key={b.id} className="border-y py-2 text-center text-[15px] font-bold uppercase tracking-wide" style={{ borderColor: 'var(--a-borda)', color: '#16a34a' }}>♪ {b.rotulo}</li>
                        const minha = !escolhida || personagemDe(b.rotulo) === escolhida
                        return (
                            <li key={b.id} style={{ opacity: minha ? 1 : 0.55 }}>
                                <p className={`font-bold ${minha ? 'text-[16px]' : 'text-[14px]'}`} style={{ color: '#2563eb' }}>{b.rotulo}</p>
                                <p className={`whitespace-pre-wrap leading-relaxed ${minha ? 'text-[21px]' : 'text-[15px]'}`}>{b.texto}</p>
                            </li>
                        )
                    })}
                </ol>
            </main>
        </div>
    )
}

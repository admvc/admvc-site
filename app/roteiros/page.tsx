// Roteiros dos eventos (ex.: cantata de Natal): a lista dos que a pessoa pode abrir.
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { getSessionData } from '@/lib/auth-utils'
import { meusRoteiros, podeGerirRoteiros } from '@/lib/roteiros'
import NovoRoteiro from '@/components/roteiros/NovoRoteiro'

export const dynamic = 'force-dynamic'

export default async function Roteiros() {
    const sessao = await getSessionData()
    if (!sessao) redirect('/membros/login')
    const [lista, gestor] = await Promise.all([meusRoteiros(sessao), podeGerirRoteiros(sessao)])

    return (
        <div className="app-novo min-h-screen">
            <main className="mx-auto max-w-3xl space-y-6 px-4 pt-20 pb-10 md:pt-8">
                <header className="space-y-1">
                    <h1 className="text-[24px] font-bold">Roteiros</h1>
                    <p className="text-[16px] a-suave">Guiões de cantatas e eventos: falas, vídeos, músicas e deixas de luz e som, editados em conjunto.</p>
                </header>
                {gestor ? <NovoRoteiro /> : null}
                {lista.length === 0 ? (
                    <p className="text-[16px] a-suave">Ainda não tem roteiros. {gestor ? 'Crie o primeiro acima.' : 'Peça à Mídia para o juntar a um.'}</p>
                ) : (
                    <ul className="space-y-3">
                        {lista.map((r) => (
                            <li key={r.id}>
                                <Link href={`/roteiros/${r.id}`} className="a-card a-foco block p-4">
                                    <strong className="text-[17px]">{r.titulo}</strong><br />
                                    <span className="text-[15px] a-suave">{r._count.blocos} blocos · mudado a {r.atualizado_em.toLocaleString('pt-PT', { timeZone: 'Europe/Lisbon', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}</span>
                                </Link>
                            </li>
                        ))}
                    </ul>
                )}
            </main>
        </div>
    )
}

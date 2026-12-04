// Mídia → Divulgação → Artes: criar uma arte livre e ver, procurar, duplicar ou apagar as guardadas (com a miniatura do post).
import { redirect } from 'next/navigation'
import { getSessionData } from '@/lib/auth-utils'
import prisma from '@/lib/prisma'
import { podeFazerAgenda } from '@/lib/agenda-midia'
import { TIPO_LIVRE, enderecosDaArte, lerDados, tipoDaArte } from '@/lib/artes'
import AbasDivulgacao from '@/components/midia/AbasDivulgacao'
import { NovaArte, ArtesGuardadas } from '@/components/midia/ArtesLista'

export const dynamic = 'force-dynamic'

export default async function ArtesLivres() {
    const sessao = await getSessionData()
    if (!sessao) redirect('/membros/login')
    if (!(await podeFazerAgenda(sessao))) redirect(`/membros/dashboard?error=${encodeURIComponent('Só a Mídia e a administração fazem as artes.')}`)

    const artes = await prisma.arte.findMany({
        where: { tenant_id: sessao.tenantId },
        orderBy: { atualizado_em: 'desc' }, take: 200,
        select: { id: true, tipo: true, titulo: true, dados: true, receita: true, atualizado_em: true, atualizado_por: true, criado_por: true },
    })
    const ids = [...new Set(artes.map((a) => a.atualizado_por ?? a.criado_por).filter((x): x is number => !!x))]
    const membros = ids.length ? await prisma.membro.findMany({ where: { id: { in: ids }, tenant_id: sessao.tenantId }, select: { id: true, first_name: true, last_name: true } }) : []
    const nome = new Map(membros.map((m) => [m.id, `${m.first_name} ${m.last_name}`.trim()]))

    return (
        <div className="app-novo min-h-screen">
            <main className="mx-auto max-w-5xl space-y-6 px-4 pt-20 pb-10 md:pt-8">
                <header className="space-y-3">
                    <h1 className="text-[24px] font-bold">Divulgação</h1>
                    <AbasDivulgacao atual="artes" />
                    <p className="text-[16px] a-suave">Artes para qualquer evento: telão, post, story e capa do YouTube, de uma vez.</p>
                </header>

                <NovaArte />

                <section className="space-y-3" aria-labelledby="guardadas">
                    <h2 id="guardadas" className="text-[19px] font-bold">Artes guardadas</h2>
                    <ArtesGuardadas artes={artes.map((a) => {
                        const tipo = tipoDaArte(a.tipo) ?? TIPO_LIVRE
                        return {
                            id: a.id, titulo: a.titulo, quem: nome.get((a.atualizado_por ?? a.criado_por) ?? 0) ?? '', quando: a.atualizado_em.toISOString(),
                            miniatura: `${enderecosDaArte(tipo, lerDados(tipo, a.dados), a.receita).post}&previa=1&w=320`,
                        }
                    })} />
                </section>
            </main>
        </div>
    )
}

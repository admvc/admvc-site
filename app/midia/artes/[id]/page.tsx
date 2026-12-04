// Mídia → Artes → editor de uma arte livre: campos do tipo, estilo, cores, foto, as 4 pré-visualizações, legenda e WhatsApp.
import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { getSessionData } from '@/lib/auth-utils'
import prisma from '@/lib/prisma'
import { podeFazerAgenda } from '@/lib/agenda-midia'
import { TIPO_LIVRE, lerDados, paraLivre, tipoDaArte } from '@/lib/artes'
import { normalizarReceita } from '@/lib/divulgacao-kit'
import EditorArte from '@/components/midia/EditorArte'

export const dynamic = 'force-dynamic'

export default async function EditarArte({ params }: { params: Promise<{ id: string }> }) {
    const sessao = await getSessionData()
    if (!sessao) redirect('/membros/login')
    if (!(await podeFazerAgenda(sessao))) redirect(`/membros/dashboard?error=${encodeURIComponent('Só a Mídia e a administração fazem as artes.')}`)
    const { id } = await params
    if (!/^[0-9a-f-]{36}$/i.test(id)) notFound()
    const arte = await prisma.arte.findFirst({ where: { id, tenant_id: sessao.tenantId } })
    const tipo = arte && tipoDaArte(arte.tipo)
    if (!arte || !tipo) notFound()
    // arte de um tipo antigo: abre já com os textos finais nos 5 campos livres (ao guardar passa a "livre")
    const dados = tipo.id === 'livre' ? lerDados(TIPO_LIVRE, arte.dados) : paraLivre(tipo, arte.dados)

    return (
        <div className="app-novo min-h-screen">
            <main className="mx-auto max-w-6xl space-y-5 px-4 pt-20 pb-44 md:pt-8 md:pb-10">
                <header className="space-y-1">
                    <Link href="/midia/artes" className="a-foco inline-flex min-h-[44px] items-center text-[16px] font-semibold underline">← Artes</Link>
                    <h1 className="text-[24px] font-bold">Arte</h1>
                </header>
                <EditorArte id={arte.id} dadosIniciais={dados} receitaInicial={normalizarReceita(arte.receita)} />
            </main>
        </div>
    )
}

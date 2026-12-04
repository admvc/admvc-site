// Um roteiro: os blocos por ordem, editáveis por quem tem acesso (ou só para ver), com histórico e impressão.
import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { getSessionData } from '@/lib/auth-utils'
import { acessoAoRoteiro, blocosDoRoteiro, historicoDoRoteiro, nomesDosMembros, podeGerirRoteiros } from '@/lib/roteiros'
import EditorRoteiro from '@/components/roteiros/EditorRoteiro'

export const dynamic = 'force-dynamic'

export default async function PaginaRoteiro({ params }: { params: Promise<{ id: string }> }) {
    const { id } = await params
    const sessao = await getSessionData()
    if (!sessao) redirect('/membros/login')
    const acesso = await acessoAoRoteiro(sessao, id)
    if (!acesso) notFound()
    const { roteiro, podeEditar } = acesso
    const gestor = await podeGerirRoteiros(sessao)
    const [blocos, historico, membros] = await Promise.all([
        blocosDoRoteiro(sessao.tenantId, roteiro.id, sessao.membroId),
        podeEditar ? historicoDoRoteiro(sessao.tenantId, roteiro.id) : Promise.resolve([]),
        // Gestores escolhem entre todos; os outros só precisam dos nomes da equipa (para "quem trata")
        nomesDosMembros(sessao.tenantId, gestor ? undefined : [...new Set([...roteiro.editores, ...roteiro.leitores, sessao.membroId])]),
    ])

    return (
        <div className="app-novo min-h-screen">
            <main className="mx-auto max-w-3xl space-y-5 px-4 pt-20 pb-24 md:pt-8 print:max-w-none print:p-0">
                <Link href="/roteiros" className="a-foco inline-flex min-h-[44px] items-center text-[16px] font-semibold underline print:hidden">← Roteiros</Link>
                <EditorRoteiro
                    roteiroId={roteiro.id}
                    tituloInicial={roteiro.titulo}
                    inicioInicial={roteiro.inicio_previsto}
                    blocosIniciais={blocos}
                    historico={historico}
                    gestor={gestor}
                    podeEditar={podeEditar}
                    membros={membros}
                    editores={roteiro.editores}
                    leitores={roteiro.leitores}
                    aoVivo={!!roteiro.ao_vivo_bloco_id}
                />
            </main>
        </div>
    )
}

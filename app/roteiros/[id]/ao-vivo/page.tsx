// Modo ao vivo: agora / a seguir / cronómetro, para quem conduz e para cada equipa (?equipa=luz|som|video|palco).
import { notFound, redirect } from 'next/navigation'
import { getSessionData } from '@/lib/auth-utils'
import { acessoAoRoteiro, blocosDoRoteiro, estadoAoVivo } from '@/lib/roteiros'
import { EQUIPAS, type Equipa } from '@/lib/roteiros-tipos'
import AoVivo from '@/components/roteiros/AoVivo'

export const dynamic = 'force-dynamic'

export default async function PaginaAoVivo({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ equipa?: string }> }) {
    const [{ id }, { equipa }] = await Promise.all([params, searchParams])
    const sessao = await getSessionData()
    if (!sessao) redirect('/membros/login')
    const acesso = await acessoAoRoteiro(sessao, id)
    if (!acesso) notFound()
    const [blocos, estado] = await Promise.all([
        blocosDoRoteiro(sessao.tenantId, acesso.roteiro.id, sessao.membroId),
        estadoAoVivo(sessao.tenantId, acesso.roteiro.id),
    ])
    const eq = (EQUIPAS as readonly string[]).includes(equipa ?? '') ? (equipa as Equipa) : null
    return (
        <AoVivo roteiroId={acesso.roteiro.id} titulo={acesso.roteiro.titulo} inicioPrevisto={acesso.roteiro.inicio_previsto}
            blocosIniciais={blocos} estadoInicial={estado!} podeConduzir={acesso.podeEditar} euId={sessao.membroId} equipa={eq} />
    )
}

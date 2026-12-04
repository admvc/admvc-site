// Estado do modo ao vivo de um roteiro, pedido de 2 em 2 s por quem está a ver.
// É uma rota (GET) e não uma server action: as actions do Next correm em fila, e esta leitura
// não pode atrasar o "Seguinte" de quem conduz.
import { NextResponse } from 'next/server'
import { getSessionData } from '@/lib/auth-utils'
import { acessoAoRoteiro, estadoAoVivo } from '@/lib/roteiros'

export const dynamic = 'force-dynamic'

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
    const { id } = await params
    const sessao = await getSessionData()
    if (!sessao) return NextResponse.json({ erro: 'Entre na sua conta.' }, { status: 401 })
    const a = await acessoAoRoteiro(sessao, id)
    if (!a) return NextResponse.json({ erro: 'Sem acesso.' }, { status: 404 })
    const estado = await estadoAoVivo(sessao.tenantId, a.roteiro.id)
    return NextResponse.json({ estado }, { headers: { 'Cache-Control': 'no-store' } })
}

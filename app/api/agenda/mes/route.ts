// GET /api/agenda/mes?mes=AAAA-MM&c=<casa>&d=AAAA-MM-DD,… — a "Programação do mês" (cultos fixos, destaques e grupos, sem as
// mudanças à mão exceto os dias postos em destaque), para o editor da página da Agenda. Só a Mídia e a administração.
import { NextResponse } from 'next/server'
import { sessaoDaApi } from '@/lib/api-auth'
import { podeFazerAgenda } from '@/lib/agenda-midia'
import { programacaoDoMes } from '@/lib/agenda-mes'

export const runtime = 'nodejs'

export async function GET(request: Request) {
    const auth = await sessaoDaApi()
    if (auth.erro) return auth.erro
    if (!(await podeFazerAgenda(auth.sessao))) return NextResponse.json({ error: 'Só a Mídia e a administração.' }, { status: 403 })
    const url = new URL(request.url)
    const pedido = url.searchParams.get('mes')
    const hoje = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Lisbon' }).format(new Date())
    const mes = pedido && /^\d{4}-(0[1-9]|1[0-2])$/.test(pedido) ? pedido : hoje.slice(0, 7)
    const cong = Number(url.searchParams.get('c')) || null
    const destacar = (url.searchParams.get('d') ?? '').split(',').filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)).slice(0, 31)
    const m = await programacaoDoMes(auth.sessao.tenantId, mes, cong, destacar)
    return NextResponse.json({ mes, ...m }, { headers: { 'Cache-Control': 'private, no-store' } })
}

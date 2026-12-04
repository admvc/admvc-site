import { NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { rateLimit, ipDoPedido } from '@/lib/rate-limit'
import { inscricoesAbertas, conviteDivulgado, resumoDaDescricao, vagasRestantes } from '@/lib/inscricoes'
import { igrejaPublica } from '@/lib/inscricoes-acesso'
import { urlDoPortal } from '@/lib/redefinir-senha'

export const dynamic = 'force-dynamic'

// Eventos com inscrições abertas, para o site público (www) mostrar o botão
// "Inscrever-me". Só o que a página pública já mostra; nada das inscrições.
export async function GET(request: Request) {
    try {
        const ip = ipDoPedido(request.headers)
        if (!(await rateLimit(`inscricoes-publicas:${ip}`, 30, 60000)).success) {
            return NextResponse.json({ error: 'Demasiados pedidos. Tente novamente mais tarde.' }, { status: 429 })
        }
        const igreja = await igrejaPublica()
        if (!igreja) return NextResponse.json({ ok: true, data: [] })

        const origem = urlDoPortal()
        const eventos = await prisma.eventoInscricao.findMany({
            where: { tenant_id: igreja.id, estado: 'ABERTO' },
            orderBy: { inicio: 'asc' },
            select: { slug: true, titulo: true, subtitulo: true, inicio: true, inscricoes_ate: true, estado: true, local: true, preco_eur: true, mostrar_preco: true, convite_visivel: true, divulgar_em: true, cor_principal: true, descricao: true, imagem_url: true, vagas: true, data_a_definir: true, _count: { select: { inscricoes: { where: { estado: { not: 'CANCELADA' } } } } } },
        })
        const data = eventos.filter(e => inscricoesAbertas(e) && conviteDivulgado(e)).map(e => ({
            slug: e.slug, titulo: e.titulo, subtitulo: e.subtitulo, inicio: e.data_a_definir ? null : e.inicio, local: e.local,
            preco_eur: e.mostrar_preco ? e.preco_eur : null, preco_a_combinar: !e.mostrar_preco, cor: e.cor_principal, url: `${origem}/i/${e.slug}`,
            data_a_definir: e.data_a_definir, resumo: resumoDaDescricao(e.descricao), vagas_restantes: vagasRestantes(e.vagas, e._count.inscricoes),
            imagem: e.imagem_url ? (/^https?:\/\//.test(e.imagem_url) ? e.imagem_url : `${origem}${e.imagem_url.startsWith('/') ? '' : '/'}${e.imagem_url}`) : null,
        }))
        return NextResponse.json({ ok: true, data })
    } catch (error) {
        console.error('[API PUBLIC] Erro ao buscar inscrições:', error)
        return NextResponse.json({ error: 'Erro interno do servidor.' }, { status: 500 })
    }
}

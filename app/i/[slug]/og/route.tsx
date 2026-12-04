// /i/<slug>/og — imagem de partilha (1200×630) do convite: o logótipo/cartaz do evento
// sobre um fundo escuro da cor do evento. É o que o WhatsApp mostra ao colar o link.
// Pública, mas só para convites divulgados (rascunhos e escondidos dão 404).
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { ImageResponse } from 'next/og'
import { NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { igrejaPublica } from '@/lib/inscricoes-acesso'
import { conviteDivulgado, quandoDoEvento } from '@/lib/inscricoes'
import { legivelSobre, misturar, tomEscuro } from '@/lib/cor-contraste'
import { rateLimit, ipDoPedido } from '@/lib/rate-limit'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const fonte = (f: string) => readFile(path.join(process.cwd(), 'public', 'fonts', 'divulgacao', f))

/** A imagem do evento como data URL (PNG/JPEG; o satori não lê WEBP). */
async function imagemDoEvento(url: string): Promise<string | null> {
    try {
        let buf: Buffer
        let tipo: string
        if (/^https?:\/\//.test(url)) {
            const u = new URL(url)
            if (!u.hostname.endsWith('.public.blob.vercel-storage.com')) return null
            const r = await fetch(u, { signal: AbortSignal.timeout(5000) })
            if (!r.ok) return null
            buf = Buffer.from(await r.arrayBuffer())
            tipo = r.headers.get('content-type') ?? ''
        } else {
            const rel = url.replace(/^\/+/, '')
            if (rel.includes('..')) return null
            buf = await readFile(path.join(process.cwd(), 'public', rel))
            tipo = /\.png$/i.test(rel) ? 'image/png' : /\.jpe?g$/i.test(rel) ? 'image/jpeg' : ''
        }
        if (!/^image\/(png|jpeg)$/.test(tipo)) return null
        return `data:${tipo};base64,${buf.toString('base64')}`
    } catch { return null }
}

export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }) {
    try {
        if (!(await rateLimit(`inscricao-og:${ipDoPedido(request.headers)}`, 60, 60_000)).success) {
            return new NextResponse('Demasiados pedidos.', { status: 429 })
        }
        const { slug } = await params
        const igreja = await igrejaPublica()
        if (!igreja) return new NextResponse(null, { status: 404 })
        const e = await prisma.eventoInscricao.findUnique({ where: { tenant_id_slug: { tenant_id: igreja.id, slug } } })
        if (!e || e.estado === 'RASCUNHO' || !conviteDivulgado(e)) return new NextResponse(null, { status: 404 })

        const topo = tomEscuro(e.cor_principal)
        const acento = legivelSobre(e.cor_principal, topo, 4.5)
        const img = e.imagem_url ? await imagemDoEvento(e.imagem_url) : null
        const [cinzel, mont] = await Promise.all([fonte('Cinzel-700.ttf'), fonte('Montserrat-700.ttf')])
        const linhaInfo = [quandoDoEvento(e), e.local].filter(Boolean).join('  ·  ')
        const tam = e.titulo.length > 38 ? 52 : e.titulo.length > 24 ? 62 : 74

        return new ImageResponse(
            (
                <div style={{ width: 1200, height: 630, display: 'flex', alignItems: 'center', padding: '0 70px', background: `linear-gradient(135deg, ${misturar(topo, e.cor_principal, 0.22)}, ${topo} 65%)`, color: '#fbf7ef' }}>
                    {img && (
                        <div style={{ display: 'flex', width: 440, height: 440, alignItems: 'center', justifyContent: 'center', marginRight: 56 }}>
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={img} alt="" style={{ maxWidth: 440, maxHeight: 440, objectFit: 'contain' }} />
                        </div>
                    )}
                    <div style={{ display: 'flex', flexDirection: 'column', flex: 1 }}>
                        <div style={{ display: 'flex', fontFamily: 'Montserrat', fontSize: 24, letterSpacing: 6, textTransform: 'uppercase', color: acento }}>ADMVC · Inscrições abertas</div>
                        <div style={{ display: 'flex', fontFamily: 'Cinzel', fontSize: tam, lineHeight: 1.1, marginTop: 22 }}>{e.titulo}</div>
                        {e.subtitulo && <div style={{ display: 'flex', fontFamily: 'Montserrat', fontSize: 30, marginTop: 18, color: '#e6dccb' }}>{e.subtitulo.slice(0, 90)}</div>}
                        <div style={{ display: 'flex', fontFamily: 'Montserrat', fontSize: 26, marginTop: 34, color: acento }}>{linhaInfo}</div>
                    </div>
                </div>
            ),
            {
                width: 1200, height: 630,
                fonts: [{ name: 'Cinzel', data: cinzel, weight: 700, style: 'normal' }, { name: 'Montserrat', data: mont, weight: 700, style: 'normal' }],
                headers: { 'Cache-Control': 'public, max-age=300, s-maxage=300' },
            },
        )
    } catch (erro) {
        console.error('[INSCRICAO OG]', erro)
        return new NextResponse(null, { status: 500 })
    }
}

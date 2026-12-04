// /i/<slug> — página pública de inscrição num evento (membros e visitantes, sem senha).
// Nunca mostra dados da base a quem não entrou na app; quem já entrou vê o
// formulário preenchido. Rascunhos só os vê quem gere o evento.
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import localFont from 'next/font/local'
import { CalendarDays, MapPin, Users, Tag } from 'lucide-react'
import prisma from '@/lib/prisma'
import { getSessionData } from '@/lib/auth-utils'
import { lerCampos, lerDescricao, inscricoesAbertas, conviteDivulgado, motivoConviteEscondido, quandoDoEvento, resumoDaDescricao, vagasRestantes } from '@/lib/inscricoes'
import { podeGerirEvento, igrejaPublica } from '@/lib/inscricoes-acesso'
import { legivelSobre, luminancia, misturar, textoSobre, tomEscuro } from '@/lib/cor-contraste'
import FormInscricao from './FormInscricao'
import BotaoFixo from './BotaoFixo'

// Letra dos títulos: a mesma Cinzel das artes da igreja (ficheiro local, sem pedir nada à rede)
const titulos = localFont({ src: '../../../public/fonts/divulgacao/Cinzel-700.ttf', weight: '700', display: 'swap' })

async function carregar(slug: string) {
    const igreja = await igrejaPublica()
    if (!igreja) return null
    return prisma.eventoInscricao.findUnique({ where: { tenant_id_slug: { tenant_id: igreja.id, slug } } })
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
    const slug = (await params).slug
    const e = await carregar(slug)
    if (!e || e.estado === 'RASCUNHO' || !conviteDivulgado(e)) return { title: 'Inscrição' }
    const titulo = `${e.titulo} · Inscrição`
    const descricao = resumoDaDescricao(e.descricao, 160)
        ?? `${quandoDoEvento(e)}${e.local ? ` · ${e.local}` : ''}. Inscreve-te aqui.`
    return {
        title: titulo,
        description: descricao,
        openGraph: {
            title: e.titulo, description: descricao, type: 'website', locale: 'pt_PT', siteName: 'ADMVC',
            images: [{ url: `/i/${encodeURIComponent(slug)}/og`, width: 1200, height: 630, alt: e.titulo }],
        },
        twitter: { card: 'summary_large_image', title: e.titulo, description: descricao, images: [`/i/${encodeURIComponent(slug)}/og`] },
    }
}

export default async function PaginaInscricao({ params }: { params: Promise<{ slug: string }> }) {
    const { slug } = await params
    const e = await carregar(slug)
    if (!e) notFound()

    const sessao = await getSessionData()
    const gestor = await podeGerirEvento(sessao, e)
    const divulgado = conviteDivulgado(e)
    if ((e.estado === 'RASCUNHO' || !divulgado) && !gestor) notFound()
    const escondido = motivoConviteEscondido(e)

    // Quem já entrou na app: formulário preenchido (a sessão prova quem é)
    let prefill: { nome: string; telefone: string; email: string } | null = null
    if (sessao && sessao.tenantId === e.tenant_id) {
        const m = await prisma.membro.findUnique({ where: { id: sessao.membroId }, select: { first_name: true, last_name: true, phone_1: true, email: true } })
        if (m) prefill = {
            nome: `${m.first_name} ${m.last_name}`.trim(),
            telefone: m.phone_1 ?? '',
            email: m.email && !m.email.endsWith('.local') ? m.email : '',
        }
    }

    const inscritas = e.vagas != null
        ? await prisma.inscricao.count({ where: { evento_inscricao_id: e.id, estado: { not: 'CANCELADA' } } })
        : 0
    const restam = vagasRestantes(e.vagas, inscritas)

    const blocos = lerDescricao(e.descricao)
    const abertas = inscricoesAbertas(e) && divulgado
    const verPreco = e.mostrar_preco
    const campos = lerCampos(e.campos)

    // Cores: a da organização + um topo escuro onde ela brilha; texto sempre com contraste
    const cor = e.cor_principal
    const fundo = e.cor_fundo
    const topo = tomEscuro(cor)
    const acento = legivelSobre(cor, topo, 4.5)          // a cor sobre o topo escuro
    const textoBotao = textoSobre(acento)
    const fundoEscuro = luminancia(fundo) < 0.2
    const tinta = fundoEscuro ? '#f3eee6' : '#2b211c'
    const corTexto = legivelSobre(cor, fundo, 4.5)       // a cor como texto sobre o fundo da página
    const cartao = misturar(fundo, fundoEscuro ? '#000000' : '#ffffff', fundoEscuro ? 0.25 : 0.6)

    const chips: { icone: typeof CalendarDays; texto: string }[] = [
        { icone: CalendarDays, texto: quandoDoEvento(e) },
    ]
    if (e.local) chips.push({ icone: MapPin, texto: e.local })
    if (restam != null) chips.push({ icone: Users, texto: restam === 0 ? 'Vagas preenchidas' : inscritas === 0 ? `${e.vagas} vagas` : `Restam ${restam}` })
    if (!verPreco) chips.push({ icone: Tag, texto: 'Preço a combinar' })
    else if (e.preco_eur != null && e.preco_eur > 0) chips.push({ icone: Tag, texto: `${e.preco_eur.toLocaleString('pt-PT')} €` })

    const fechadas = e.estado === 'FECHADO' || (e.inscricoes_ate && new Date(e.inscricoes_ate) < new Date())
    const primeiroLead = blocos[0]?.tipo === 'paragrafo'

    return (
        <main style={{ background: fundo, color: tinta, minHeight: '100dvh' }} className="pb-28 lg:pb-16">
            {e.estado === 'RASCUNHO' && (
                <div className="bg-amber-400 text-black text-center text-sm font-semibold px-4 py-2">
                    Pré-visualização: as inscrições ainda não estão abertas (só a organização vê esta página).
                </div>
            )}
            {e.estado !== 'RASCUNHO' && escondido && (
                <div className="bg-amber-400 text-black text-center text-sm font-semibold px-4 py-2">
                    Pré-visualização: {escondido} Até lá, só a organização vê esta página.
                </div>
            )}

            {/* Topo: imagem em destaque sobre um tom escuro da cor do evento */}
            <header className="relative overflow-hidden" style={{ background: `radial-gradient(120% 90% at 50% 0%, ${misturar(topo, cor, 0.22)} 0%, ${topo} 62%)`, color: '#f6f1e8' }}>
                <div className="mx-auto max-w-5xl px-5 pt-9 pb-10 sm:pt-12 sm:pb-14 lg:grid lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:items-center lg:gap-12 lg:py-16 text-center lg:text-left">
                    {e.imagem_url && (
                        <div className="relative mx-auto mb-6 lg:mb-0 flex justify-center">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={e.imagem_url} alt={`Imagem: ${e.titulo}`} fetchPriority="high"
                                className="h-auto max-h-[230px] sm:max-h-[290px] lg:max-h-[340px] w-auto max-w-full object-contain rounded-xl"
                                style={{ filter: 'drop-shadow(0 12px 28px rgba(0,0,0,.45))' }} />
                        </div>
                    )}
                    <div className={e.imagem_url ? '' : 'lg:col-span-2 lg:text-center'}>
                        <p className="text-[12px] font-bold uppercase tracking-[0.28em]" style={{ color: acento }}>
                            ADMVC · {fechadas ? 'Inscrições fechadas' : 'Inscrições abertas'}
                        </p>
                        <h1 className={`${titulos.className} mt-3 text-[34px] sm:text-5xl lg:text-[52px] leading-[1.08] text-balance`} style={{ color: '#fbf7ef' }}>{e.titulo}</h1>
                        {e.subtitulo && <p className="mt-3 text-[19px] sm:text-xl leading-snug text-balance" style={{ color: '#e6dccb' }}>{e.subtitulo}</p>}
                        <ul className={`mt-6 flex flex-wrap justify-center ${e.imagem_url ? 'lg:justify-start' : ''} gap-2`}>
                            {chips.map(({ icone: Icone, texto }) => (
                                <li key={texto} className="inline-flex items-center gap-2 rounded-full px-3.5 py-2 text-[15px] font-semibold"
                                    style={{ background: 'rgba(255,255,255,.09)', border: '1px solid rgba(255,255,255,.18)', color: '#f6f1e8' }}>
                                    <Icone size={16} aria-hidden style={{ color: acento }} className="shrink-0" />
                                    <span>{texto}</span>
                                </li>
                            ))}
                        </ul>
                        {abertas && (
                            <a href="#inscricao" className="mt-7 inline-flex min-h-[54px] items-center justify-center rounded-2xl px-8 text-[18px] font-bold shadow-lg"
                                style={{ background: acento, color: textoBotao }}>
                                Inscrever-me
                            </a>
                        )}
                    </div>
                </div>
            </header>

            <div className="mx-auto max-w-5xl px-5 pt-10 lg:grid lg:grid-cols-[minmax(0,1fr)_420px] lg:gap-14 lg:items-start lg:pt-14 space-y-10 lg:space-y-0">
                {blocos.length > 0 ? (
                    <article className="max-w-[65ch] text-[17px] leading-[1.75]">
                        {blocos.map((b, i) =>
                            b.tipo === 'titulo' ? (
                                <div key={i} className={i === 0 ? '' : 'mt-9'}>
                                    <span className="block h-[3px] w-10 rounded-full" style={{ background: cor }} aria-hidden />
                                    <h2 className={`${titulos.className} mt-3 mb-3 text-[22px] leading-tight tracking-wide`} style={{ color: corTexto }}>{b.texto}</h2>
                                </div>
                            ) : b.tipo === 'lista' ? (
                                <ul key={i} className="mt-4 space-y-2.5">
                                    {b.itens.map((t, j) => (
                                        <li key={j} className="flex gap-3">
                                            <span className="mt-[0.62em] h-2 w-2 shrink-0 rotate-45 rounded-[2px]" style={{ background: cor }} aria-hidden />
                                            <span>{t}</span>
                                        </li>
                                    ))}
                                </ul>
                            ) : (
                                <p key={i} className={i === 0 && primeiroLead ? 'text-[18px] sm:text-[19px] leading-[1.7]' : 'mt-4'}>{b.texto}</p>
                            )
                        )}
                    </article>
                ) : <div className="hidden lg:block" />}

                <section id="inscricao" aria-label="Inscrição" className="scroll-mt-4 lg:sticky lg:top-6 overflow-hidden rounded-[28px] shadow-[0_10px_40px_rgba(0,0,0,.10)]"
                    style={{ background: cartao, border: `1px solid ${cor}40`, color: fundoEscuro ? '#f3eee6' : '#2b211c' }}>
                    <span className="block h-1.5 w-full" style={{ background: cor }} aria-hidden />
                    <div className="p-5 sm:p-7">
                        {abertas ? (
                            <FormInscricao
                                slug={e.slug}
                                cor={cor}
                                campos={campos}
                                prefill={prefill}
                                visitantes={e.aberto_visitantes}
                                preco={verPreco ? e.preco_eur : null}
                                pagamento={verPreco ? e.pagamento : null}
                                precoACombinar={!verPreco}
                                precisaConfirmacao={e.precisa_confirmacao}
                                tituloClasse={titulos.className}
                                escuro={fundoEscuro}
                            />
                        ) : (
                            <p className="text-center text-lg font-semibold py-4">
                                {fechadas ? 'As inscrições já fecharam.' : 'As inscrições ainda não abriram. Volta mais tarde!'}
                            </p>
                        )}
                    </div>
                </section>
            </div>

            <footer className="mx-auto max-w-5xl px-5 pt-12 text-center text-sm opacity-70">
                Assembleia de Deus Ministério Visão de Conquista ·{' '}
                <a href="/privacidade" className="underline">Privacidade</a>
            </footer>

            {abertas && <BotaoFixo alvo="inscricao" texto={textoBotao} fundo={fundo} cor={acento === cor ? cor : acento} />}
        </main>
    )
}

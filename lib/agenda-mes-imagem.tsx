// Desenho da "Programação do mês" com cartões e fotos (lib/agenda-mes.ts): o mesmo estilo da semana (claro/escuro, Oswald +
// Montserrat, cartões com foto). Em cima o título (ex.: "DEZEMBRO 2026"); um painel "TODAS AS SEMANAS" com os cultos fixos;
// os destaques em cartões (a data em grande, o dia da semana por cima); os que não cabem numa linha "Também".
// Post e story: painel em cima, destaques por baixo. Telão: painel à esquerda, destaques à direita.
import { ImageResponse } from 'next/og'
import { carregarFontes, carregarPomba } from '@/lib/divulgacao-imagem'
import { linhasDaGrelha, type Cartao } from '@/lib/agenda-semana'
import { MAX_DESTAQUES, type Mes } from '@/lib/agenda-mes'
import { CartaoDia, CORES, Rodape, Titulo, TAMANHOS_SEMANA, caber, rgba, type TamanhoSemana, type VarianteSemana } from '@/lib/agenda-semana-imagem'

const curtoDia = (c: Cartao) => `${c.dia.slice(8).replace(/^0/, '')}/${Number(c.dia.slice(5, 7))}`

function PainelFixos({ m, w, h, v, escala, cheio }: { m: Mes; w: number; h: number; v: VarianteSemana; escala: number; cheio: boolean }) {
    const k = CORES[v]
    const pad = Math.round(30 * escala)
    const linhas = m.fixos.length + (m.grupos ? 1 : 0)
    // Altura de cada linha: cabe no painel, sem passar de um máximo
    const altLinha = Math.max(30, Math.min(Math.round((cheio ? 96 : 62) * escala), Math.floor((h - pad * 2 - 40 * escala) / Math.max(1, linhas))))
    const larguraDia = Math.round(w * (w > 900 ? 0.27 : 0.36))
    const tamDia = Math.round(altLinha * 0.5)
    const tamLinha = (t: string) => caber(t.toUpperCase(), w - pad * 2 - larguraDia - 12, Math.round(altLinha * 0.36), 0.64, 13)
    return (
        <div style={{ width: w, height: h, borderRadius: Math.round(34 * escala), backgroundColor: k.cartao, display: 'flex', flexDirection: 'column', padding: pad, justifyContent: cheio ? 'center' : 'flex-start' }}>
            <div style={{ display: 'flex', fontFamily: 'Montserrat', fontWeight: 900, fontSize: Math.round(20 * escala), letterSpacing: 4, color: k.titulo === '#b4532a' ? '#e0875e' : k.titulo, marginBottom: Math.round(10 * escala) }}>TODAS AS SEMANAS</div>
            {m.fixos.length === 0 && <div style={{ display: 'flex', fontSize: Math.round(22 * escala), color: k.suave }}>Sem cultos fixos neste mês.</div>}
            {m.fixos.map((f) => (
                <div key={f.chave} style={{ display: 'flex', alignItems: 'center', height: altLinha, borderTop: `1px solid ${rgba(k.texto, 0.12)}` }}>
                    <div style={{ display: 'flex', width: larguraDia, fontFamily: 'Oswald', fontWeight: 700, fontSize: tamDia, color: k.dia, textTransform: 'uppercase' }}>{f.nomeDia}</div>
                    <div style={{ display: 'flex', flex: 1, fontFamily: 'Montserrat', fontWeight: 700, fontSize: tamLinha(f.linha), color: k.texto, textTransform: 'uppercase' }}>{f.linha}</div>
                </div>
            ))}
            {m.grupos && (
                <div style={{ display: 'flex', alignItems: 'center', height: altLinha, borderTop: `1px solid ${rgba(k.texto, 0.12)}` }}>
                    <div style={{ display: 'flex', width: larguraDia, fontFamily: 'Oswald', fontWeight: 700, fontSize: tamDia, color: k.dia, textTransform: 'uppercase' }}>Grupos</div>
                    <div style={{ display: 'flex', flex: 1, fontFamily: 'Montserrat', fontWeight: 700, fontSize: tamLinha(m.grupos), color: k.suave, textTransform: 'uppercase' }}>{m.grupos}</div>
                </div>
            )}
        </div>
    )
}

function Destaques({ cartoes, w, h, v, escala, marca, gap }: { cartoes: Cartao[]; w: number; h: number; v: VarianteSemana; escala: number; marca: string | null; gap: number }) {
    const grelha = linhasDaGrelha(cartoes.length, false)
    const altLinha = grelha.length ? Math.floor((h - gap * (grelha.length - 1)) / grelha.length) : 0
    let n = 0
    const filas = grelha.map((porLinha) => {
        const largura = Math.floor((w - gap * (porLinha - 1)) / porLinha)
        const desta = cartoes.slice(n, n + porLinha); n += porLinha
        const tamDia = Math.round(Math.min(altLinha * 0.4, ...desta.map((c) => caber(c.nomeDia.toUpperCase(), largura * (c.foto ? 0.55 : 0.85), 400, 0.5))))
        return { largura, desta, tamDia, escala: escala * (porLinha > 1 ? 0.82 : 1) }
    })
    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap, height: h, width: w }}>
            {filas.map((f, i) => (
                <div key={i} style={{ display: 'flex', gap, height: altLinha }}>
                    {f.desta.map((c) => <CartaoDia key={c.dia} c={c} w={f.largura} h={altLinha} v={v} escala={f.escala} tamDia={f.tamDia} marca={marca} />)}
                </div>
            ))}
        </div>
    )
}

function ProgramacaoMes({ m, tamanho, v, titulo, rodape, marca }: { m: Mes; tamanho: TamanhoSemana; v: VarianteSemana; titulo: string; rodape: string; marca: string | null }) {
    const k = CORES[v]
    const { w: W, h: H } = TAMANHOS_SEMANA[tamanho]
    const horizontal = tamanho === 'telao'
    const escala = tamanho === 'story' ? 1.15 : 1
    const margem = horizontal ? 64 : 56
    const gap = horizontal ? 26 : 24
    const altTitulo = horizontal ? 110 : tamanho === 'story' ? 150 : 124
    const altRodape = horizontal ? 96 : tamanho === 'story' ? 170 : 130
    const larguraUtil = W - margem * 2
    const altUtil = H - margem * 2 - altTitulo - altRodape - gap * 2
    const tamTitulo = caber(titulo.toUpperCase(), (horizontal ? 1150 : larguraUtil) - altTitulo * 0.6, Math.round(altTitulo * 0.6), 0.56)

    const max = MAX_DESTAQUES[tamanho]
    // Se não cabem todos: primeiro os que têm foto ou preletor (os mais trabalhados na Divulgação), depois por data
    const ordemDe = (c: Cartao) => (c.foto ? 0 : c.preletor ? 1 : 2)
    const escolhidos = new Set([...m.destaques].sort((a, b) => ordemDe(a) - ordemDe(b) || a.dia.localeCompare(b.dia)).slice(0, max).map((c) => c.dia))
    const cabem = m.destaques.filter((c) => escolhidos.has(c.dia))
    const sobram = m.destaques.filter((c) => !escolhidos.has(c.dia))
    const tambem = sobram.length ? `Também: ${sobram.map((c) => `${curtoDia(c)} ${c.linhas[0]?.split('|')[0].trim() ?? ''}`).join(' · ')}` : ''
    const altTambem = tambem ? Math.round(44 * escala) : 0
    const semDestaques = cabem.length === 0
    const linhasFixas = m.fixos.length + (m.grupos ? 1 : 0)

    // Onde fica cada parte
    const temPainel = linhasFixas > 0 || semDestaques
    const livre = altUtil - altTambem
    let painel = { w: 0, h: 0 }, dest = { w: 0, h: 0 }
    if (horizontal) {
        painel = { w: semDestaques ? larguraUtil : temPainel ? Math.round(larguraUtil * 0.38) : 0, h: livre }
        dest = { w: larguraUtil - (temPainel ? painel.w + gap : 0), h: livre }
    } else {
        const altPainel = semDestaques ? livre : temPainel ? Math.min(Math.round(altUtil * 0.42), Math.round((92 + linhasFixas * 62) * escala)) : 0
        painel = { w: larguraUtil, h: altPainel }
        dest = { w: larguraUtil, h: livre - (temPainel ? altPainel + gap : 0) }
    }

    return (
        <div style={{ width: W, height: H, display: 'flex', flexDirection: 'column', backgroundColor: k.fundo, padding: margem, fontFamily: 'Montserrat' }}>
            <Titulo titulo={titulo} altura={altTitulo} tam={tamTitulo} horizontal={horizontal} v={v} />
            <div style={{ display: 'flex', flexDirection: 'column', marginTop: gap, height: altUtil }}>
                <div style={{ display: 'flex', flexDirection: horizontal ? 'row' : 'column', gap }}>
                    {temPainel && <PainelFixos m={m} w={painel.w} h={painel.h} v={v} escala={escala} cheio={semDestaques || horizontal} />}
                    {!semDestaques && <Destaques cartoes={cabem} w={dest.w} h={dest.h} v={v} escala={escala} marca={marca} gap={gap} />}
                </div>
                {tambem && (
                    <div style={{ display: 'flex', height: altTambem, alignItems: 'flex-end', fontFamily: 'Montserrat', fontWeight: 700, fontSize: caber(tambem.toUpperCase(), larguraUtil, Math.round(22 * escala), 0.62, 14), color: k.rodape, textTransform: 'uppercase', opacity: 0.85 }}>{tambem}</div>
                )}
            </div>
            <Rodape altura={altRodape} marginTop={gap} escala={escala} rodape={rodape} marca={marca} v={v} />
        </div>
    )
}

export async function desenharMes(o: { m: Mes; tamanho: TamanhoSemana; variante: VarianteSemana; titulo: string; rodape: string }): Promise<ImageResponse> {
    const [fonts, marca] = await Promise.all([carregarFontes(), carregarPomba()])
    const { w, h } = TAMANHOS_SEMANA[o.tamanho]
    return new ImageResponse(<ProgramacaoMes {...o} v={o.variante} marca={marca} />, { width: w, height: h, fonts })
}

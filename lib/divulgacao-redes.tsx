// Artes das redes sociais de um culto (PNG): post 4:5, story 9:16 e capa da live do YouTube 16:9, com a foto do
// preletor. Mesmo desenho da skill divulgacao-admvc: foto + degradê da cor de fundo, título em Cinzel, faixa da data.
// Parâmetros (URLSearchParams): formato=post|story|youtube · paleta · titulo (| = quebra) · subtitulo · quando · hora ·
// preletor · foto=<Blob público> · fw/fh (tamanho da foto) · recorte=1 (PNG transparente) · fundo=palco|<Blob> · foco="x% y%" · tinta=0..0.6 (véu da cor de apoio sobre a foto)
// · aj=x,y,zoom ("Ajustar foto" deste formato; contas em lib/divulgacao-enquadrar.ts)
import { ImageResponse } from 'next/og'
import type { CSSProperties } from 'react'
import { REDES, lerPaleta, type Paleta, type RedeId } from '@/lib/divulgacao'
import { carregarFontes, carregarPomba, fotoPermitida, lerFundo, reduzido, rgba } from '@/lib/divulgacao-imagem'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { ajustePorOmissao, caixaFoto, enquadrarFoto, enquadrarRecorte, lerAjuste, type Ajuste } from '@/lib/divulgacao-enquadrar'
import { ModeloRede, TextoLivre } from '@/lib/divulgacao-redes-modelos'
import { lerModeloRedes } from '@/lib/divulgacao'

type Dados = { livre: string; livreTam: string; titulo: string; subtitulo: string; quando: string; hora: string; preletor: string; foto: string | null; fw: number; fh: number; foco: string; tinta: number; recorte: boolean; fundo: string | null; ajuste: Ajuste | null; modelo: string; tema: string; estadoCapa: string; selo: string; semData: boolean }

/** O selo do estado da capa do YouTube (canto de baixo à direita): vermelho em direto, a data no arquivo. Só com `estadoCapa` no pedido. */
function Selo({ estado, texto, p }: { estado: string; texto: string; p: Paleta }) {
    if (!texto) return null
    const vermelho = estado === 'direto' || estado === 'reserva'
    return (
        <div style={{ position: 'absolute', right: 40, bottom: 36, display: 'flex', alignItems: 'center', padding: '12px 22px', borderRadius: 6, fontFamily: 'Montserrat', fontWeight: 900, fontSize: 24, letterSpacing: 3,
            ...(vermelho ? { backgroundColor: '#D32F2F', color: '#fff' } : estado === 'arquivo' ? { backgroundColor: 'rgba(0,0,0,0.62)', color: '#fff', border: `3px solid ${p.acento}` } : { backgroundColor: p.acento, color: p.fundo }) }}>
            {vermelho && <div style={{ display: 'flex', width: 14, height: 14, borderRadius: 7, backgroundColor: '#fff', marginRight: 12 }} />}
            <div style={{ display: 'flex' }}>{texto}</div>
        </div>
    )
}

// Maiúsculas em Cinzel são largas (~0.8 em): o título cabe em até 2 linhas no espaço dado
function tamanhoTitulo(titulo: string, max: number, largura: number) {
    const linhas = titulo.split('|')
    const maiorPalavra = Math.max(...linhas.flatMap((l) => l.trim().split(/\s+/)).map((w) => w.length))
    const total = linhas.reduce((s, l) => s + l.trim().length, 0)
    const porLinha = linhas.length > 1 ? Math.max(...linhas.map((l) => l.trim().length)) : Math.ceil(total / 2)
    return Math.round(Math.max(56, Math.min(max, largura / (maiorPalavra * 0.8), largura / (porLinha * 0.8))))
}

const mistura = (cor: string, pct: number) => rgba(cor, pct / 100)

// O satori ignora object-position: corta-se à mão, com o tamanho real da foto. O ponto clicado (a cara) fica
// a meio na largura e a 30% da altura da caixa, sem deixar aparecer fundo. Sem tamanho (receitas antigas): corte ao centro.
function corte(d: Dados, caixa: { width: number; height: number }) {
    if (!d.foto) return null
    if (!d.fw || !d.fh) return <img alt="" src={d.foto} width={caixa.width} height={caixa.height} style={{ objectFit: 'cover' }} />
    const { left, top, width, height } = enquadrarFoto(d.fw, d.fh, caixa, d.ajuste ?? ajustePorOmissao(false, d.foco))
    return <img alt="" src={d.foto} width={width} height={height} style={{ position: 'absolute', left, top }} />
}

// Recorte (PNG transparente): a pessoa inteira, de pé, assente no fundo da caixa, com uma luz da cor da paleta atrás.
// A parte de baixo desaparece no degradê, onde fica o texto.
function recortado(d: Dados, caixa: { width: number; height: number }, p: Paleta) {
    if (!d.foto || !d.fw || !d.fh) return null
    const { left, top, width: w, height: h } = enquadrarRecorte(d.fw, d.fh, caixa, d.ajuste ?? ajustePorOmissao(true))
    const luz = Math.round(Math.max(w, h) * 1.1)
    return (
        <>
            <div style={{ position: 'absolute', left: Math.round(left + w / 2 - luz / 2), top: Math.round(top + h * 0.35 - luz / 2), width: luz, height: luz, borderRadius: luz / 2, display: 'flex', backgroundImage: `radial-gradient(circle, ${rgba(p.c1, 0.6)} 0%, ${rgba(p.c1, 0)} 62%)` }} />
            <img alt="" src={d.foto} width={w} height={h} style={{ position: 'absolute', left, top }} />
        </>
    )
}

function Rede({ formato, p, d, marca, letras }: { formato: RedeId; p: Paleta; d: Dados; marca: string | null; letras: { claras: string; escuras: string } }) {
    const f = REDES.find((r) => r.id === formato)!
    const W = f.largura, H = f.altura
    const base = p.fundo
    const horizontal = formato === 'youtube'
    const story = formato === 'story'
    const titulo = d.titulo.replace(/\|/g, ' ').replace(/\*/g, '')

    // Caixa da foto e degradê (o texto fica sobre a cor de fundo, nunca sobre o rosto)
    const caixa = caixaFoto(formato, d.modelo)

    // estilos novos: o tema da mensagem é o texto grande (o nome do culto passa a linha pequena)
    if (d.modelo !== 'classico') {
        const foto = d.foto ? (d.recorte ? recortado(d, caixa, p) : corte(d, caixa)) : null
        const arte = (
            <ModeloRede modelo={d.modelo} formato={formato} W={W} H={H} p={p} marca={marca} letras={letras.claras} letrasEscuras={letras.escuras} foto={foto} caixa={caixa}
                d={{ grande: d.tema || d.titulo, pequeno: d.tema ? d.titulo.replace(/[*|]/g, ' ').replace(/\s+/g, ' ').trim() : d.subtitulo, quando: d.quando, hora: d.hora, preletor: d.preletor, livre: d.livre, livreTam: d.livreTam, semData: d.semData }} />
        )
        if (!d.estadoCapa) return arte
        return <div style={{ width: W, height: H, display: 'flex', position: 'relative' }}>{arte}<Selo estado={d.estadoCapa} texto={d.selo} p={p} /></div>
    }
    const degrade = horizontal
        ? `linear-gradient(90deg, ${base} 0%, ${base} 40%, ${mistura(base, 65)} 55%, ${rgba(base, 0)} 78%)`
        : `linear-gradient(0deg, ${base} 0%, ${base} ${story ? 36 : 32}%, ${mistura(base, 70)} ${story ? 48 : 44}%, ${rgba(base, 0)} ${story ? 64 : 62}%)`
    const degradeTopo = story ? `, linear-gradient(180deg, ${base} 0%, ${base} 11%, ${rgba(base, 0)} 22%)` : ''

    const larg = horizontal ? 640 : 920
    const tam = tamanhoTitulo(d.titulo, horizontal ? 92 : story ? 132 : 118, larg)
    const centro = story
    const tamFaixa = horizontal ? 30 : story ? 42 : 38
    const tamPreletor = horizontal ? 32 : story ? 44 : 40
    const alinhar: CSSProperties = { alignItems: centro ? 'center' : 'flex-start', textAlign: centro ? 'center' : 'left' }

    const logo = (tamanho: number) => (
        <div style={{ display: 'flex', alignItems: 'center', fontFamily: 'Cinzel', fontWeight: 700, letterSpacing: tamanho * 0.12, color: p.texto, fontSize: tamanho }}>
            {marca && <img alt="" src={marca} width={Math.round(tamanho * 1.9)} height={Math.round(tamanho * 1.9)} style={{ objectFit: 'contain', marginRight: tamanho * 0.4 }} />}
            ADMVC
        </div>
    )

    const texto = (
        <div style={{ display: 'flex', flexDirection: 'column', gap: horizontal ? 22 : 26, width: larg, ...alinhar }}>
            {d.subtitulo && <div style={{ display: 'flex', fontFamily: 'Montserrat', fontWeight: 700, textTransform: 'uppercase', letterSpacing: horizontal ? 7 : 9, color: p.acento, fontSize: horizontal ? 22 : story ? 30 : 26 }}>{d.subtitulo}</div>}
            <div style={{ display: 'flex', fontFamily: 'Cinzel', fontWeight: 700, textTransform: 'uppercase', lineHeight: 1, letterSpacing: 2, color: p.texto, fontSize: tam, width: larg, justifyContent: centro ? 'center' : 'flex-start', ...(d.foto ? { textShadow: '0 4px 24px rgba(0,0,0,0.35)' } : {}) }}>{titulo}</div>
            {!d.semData && <div style={{ display: 'flex', backgroundColor: p.acento, color: base, fontFamily: 'Montserrat', fontWeight: 900, textTransform: 'uppercase', letterSpacing: 2, borderRadius: 6, padding: horizontal ? '10px 20px' : '13px 26px', fontSize: tamFaixa }}>{`${d.quando} · ${d.hora}`}</div>}
            {d.preletor && (
                <div style={{ display: 'flex', flexDirection: 'column', fontFamily: 'Montserrat', color: p.texto, ...alinhar }}>
                    <div style={{ display: 'flex', fontWeight: 500, textTransform: 'uppercase', letterSpacing: 7, opacity: 0.8, fontSize: Math.round(tamPreletor * 0.55) }}>Preletor</div>
                    <div style={{ display: 'flex', fontWeight: 700, fontSize: tamPreletor, whiteSpace: 'nowrap' }}>{d.preletor}</div>
                </div>
            )}
            <TextoLivre texto={d.livre} tam={d.livreTam} base={horizontal ? 24 : story ? 34 : 30} largura={larg} centro={centro}
                box={{ borderLeft: centro ? 'none' : `6px solid ${p.acento}`, paddingLeft: centro ? 0 : 16 }} estilo={{ color: p.texto, fontFamily: 'Montserrat', fontWeight: 500 }} />
        </div>
    )

    return (
        <div style={{ width: W, height: H, display: 'flex', position: 'relative', backgroundColor: base, fontFamily: 'Montserrat' }}>
            {d.fundo
                ? (
                    <div style={{ position: 'absolute', left: 0, top: 0, width: W, height: H, display: 'flex' }}>
                        <img alt="" src={d.fundo} width={W} height={H} style={{ objectFit: 'cover' }} />
                        <div style={{ position: 'absolute', left: 0, top: 0, width: W, height: H, display: 'flex', backgroundColor: rgba(base, 0.45) }} />
                    </div>
                )
                : !(d.foto && !d.recorte) && <div style={{ position: 'absolute', left: 0, top: 0, width: W, height: H, display: 'flex', backgroundImage: `radial-gradient(circle at 80% 22%, ${rgba(p.c1, 0.85)} 0%, ${rgba(p.c1, 0)} 45%), radial-gradient(circle at 15% 70%, ${rgba(p.c2, 0.55)} 0%, ${rgba(p.c2, 0)} 40%)` }} />}
            {d.foto && (
                <div style={{ position: 'absolute', display: 'flex', overflow: 'hidden', ...caixa }}>
                    {d.recorte ? recortado(d, caixa, p) : corte(d, caixa)}
                    {!d.recorte && <div style={{ position: 'absolute', left: 0, top: 0, width: caixa.width, height: caixa.height, display: 'flex', backgroundColor: rgba(p.c1, d.tinta) }} />}
                </div>
            )}
            <div style={{ position: 'absolute', left: 0, top: 0, width: W, height: H, display: 'flex', backgroundImage: degrade + degradeTopo }} />

            {horizontal && (
                <>
                    <div style={{ position: 'absolute', left: 150, top: 80, bottom: 80, width: larg, display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 22 }}>
                        {texto}
                        <div style={{ display: 'flex', marginTop: 6 }}>{logo(20)}</div>
                    </div>
                    {!d.estadoCapa && <div style={{ position: 'absolute', right: 150, top: 84, display: 'flex', backgroundColor: p.acento, color: base, fontWeight: 900, fontSize: 20, padding: '6px 14px', borderRadius: 6, textTransform: 'uppercase', letterSpacing: 1 }}>● Em direto</div>}
                </>
            )}
            {formato === 'post' && (
                <>
                    <div style={{ position: 'absolute', left: 80, top: 70, display: 'flex' }}>{logo(28)}</div>
                    <div style={{ position: 'absolute', left: 80, bottom: 90, width: larg, display: 'flex', flexDirection: 'column' }}>{texto}</div>
                </>
            )}
            {story && (
                <div style={{ position: 'absolute', left: 90, right: 90, bottom: 270, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 30 }}>
                    {texto}
                    <div style={{ display: 'flex', marginTop: 20 }}>{logo(30)}</div>
                </div>
            )}
            {d.estadoCapa && <Selo estado={d.estadoCapa} texto={d.selo} p={p} />}
        </div>
    )
}

// As letras "ADMVC" do logótipo (vetor), em branco e em escuro, como imagens para o satori
let letrasLidas: Promise<{ claras: string; escuras: string }> | null = null
const letrasAdmvc = () => (letrasLidas ??= readFile(path.join(process.cwd(), 'public', 'images', 'marca', 'admvc-letras.svg'), 'utf8').then((svg) => ({
    claras: `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`,
    escuras: `data:image/svg+xml;base64,${Buffer.from(svg.replace('fill="#fff"', 'fill="#1b1b1b"')).toString('base64')}`,
})))

export async function desenharRede(q: URLSearchParams, escala = 1): Promise<ImageResponse> {
    const formato = (REDES.find((r) => r.id === q.get('formato'))?.id ?? 'post') as RedeId
    const f = REDES.find((r) => r.id === formato)!
    const p = lerPaleta(q.get('paleta'))
    const corta = (k: string, max: number) => q.get(k)?.trim().slice(0, max) ?? ''
    const foco = /^\d{1,3}% \d{1,3}%$/.test(q.get('foco') ?? '') ? q.get('foco')! : '50% 30%'
    const tinta = Math.min(0.6, Math.max(0, Number(q.get('tinta') ?? 0.25) || 0))
    const d: Dados = {
        titulo: corta('titulo', 60) || 'Culto', subtitulo: corta('subtitulo', 40), quando: corta('quando', 30), hora: corta('hora', 10),
        preletor: corta('preletor', 60), foto: fotoPermitida(q.get('foto')), fw: Number(q.get('fw')) || 0, fh: Number(q.get('fh')) || 0, foco, tinta,
        recorte: q.get('recorte') === '1', fundo: null, ajuste: lerAjuste(q.get('aj')), modelo: lerModeloRedes(q.get('modelo')), tema: corta('tema', 120), livre: corta('livre', 120), livreTam: corta('livreTam', 1) || 'm', estadoCapa: corta('estadoCapa', 10), selo: corta('selo', 30), semData: q.get('semData') === '1',
    }
    const [fonts, marca, fundo] = await Promise.all([carregarFontes(), carregarPomba(), lerFundo(q.get('fundo'))])
    d.fundo = fundo
    // com foto, desenha-se em tamanho real (o satori não encolhe bem imagens posicionadas); a prévia reduz depois com o sharp
    const e = d.foto || d.fundo ? 1 : escala
    return new ImageResponse(reduzido(<Rede formato={formato} p={p} d={d} marca={marca} letras={await letrasAdmvc()} />, f.largura, f.altura, e), { width: Math.round(f.largura * e), height: Math.round(f.altura * e), fonts })
}

// Desenha as artes do telão (PNG 1920×1080) nos estilos que a Mídia usa no Holyrics. Usado pela rota
// /api/divulgacao/imagem (uma peça) e pelo ZIP do kit. Parâmetros (URLSearchParams):
//   peca=capa|oracao|oracao-dirigida|neutro|boas-vindas|oferta|palavra
//   capa=<título do culto>&quando=<Quarta, 21 out · 20h00> (capa do culto; preletor= opcional)
//   ct=<título>&cs=<linha>&cx=<texto legal> (repetido, até 4)&cf=<foto do Blob>&cfw=&cfh=&cfoco= (cantina)
//   estilo=manchas|foto|capsula|pastel|faixas|moldura|horizonte|editorial · paleta=<id em lib/divulgacao.ts>
//   alvo=familia|jovens|…  ou alvoTexto=…          (oração dirigida)
//   tema= ref= preletor=                           (palavra; sem tema = "Momento da Palavra")
//   sub=<linha de cima da capa> · livre=<texto livre a mais>&livreTam=p|m|g (nas peças com texto)
//   iban= (oferta) · qr=<link> (boas-vindas) · fundo=palco|<imagem do Blob público> (estilo foto)
//   retrato=<recorte PNG do preletor>&rw=&rh= (palavra: o preletor ao lado do texto)
//   verso=<texto>&verso_ref=<ref> ou verso=- (sem versículo) · dia=AAAA-MM-DD (roda o versículo)
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { ImageResponse } from 'next/og'
import type { CSSProperties, ReactElement, ReactNode } from 'react'
import { ESTILOS_CLAROS, FUNDOS_PRONTOS, conteudoDaPeca, lerEstilo, lerPaleta, lerPeca, type ConteudoArte, type EstiloId, type Paleta } from '@/lib/divulgacao'
import { qrSvg } from '@/lib/qr-svg'
import { ICONES_COMIDA } from '@/lib/icones-comida'
import { ajustePorOmissao, enquadrarFoto } from '@/lib/divulgacao-enquadrar'
import { enderecoOferta, epcPayload, ibanValido } from '@/lib/oferta'
import { assinarEnderecoOferta } from '@/lib/oferta-assinatura'
import { urlDoPortal } from '@/lib/redefinir-senha'


const W = 1920, H = 1080

const FONTES = [
    ['Montserrat', 'Montserrat-500.ttf', 500, 'normal'], ['Montserrat', 'Montserrat-700.ttf', 700, 'normal'], ['Montserrat', 'Montserrat-900.ttf', 900, 'normal'],
    ['Oswald', 'Oswald-500.ttf', 500, 'normal'], ['Oswald', 'Oswald-700.ttf', 700, 'normal'],
    ['Playfair', 'Playfair-700.ttf', 700, 'normal'], ['Playfair', 'Playfair-700i.ttf', 700, 'italic'],
    ['GreatVibes', 'GreatVibes-400.ttf', 400, 'normal'], ['Cinzel', 'Cinzel-700.ttf', 700, 'normal'],
    ['Anton', 'Anton-400.ttf', 400, 'normal'], ['DMSerif', 'DMSerifDisplay-400.ttf', 400, 'normal'], ['DMSerif', 'DMSerifDisplay-400i.ttf', 400, 'italic'],
] as const
type Fonte = { name: string; data: Buffer; weight: 400 | 500 | 700 | 900; style: 'normal' | 'italic' }
let fontes: Promise<Fonte[]> | null = null
export const carregarFontes = () => (fontes ??= Promise.all(FONTES.map(async ([name, f, weight, style]) => ({
    name, weight, style, data: await readFile(path.join(process.cwd(), 'public', 'fonts', 'divulgacao', f)),
}))))

let pomba: Promise<string | null> | null = null
export const carregarPomba = () => (pomba ??= readFile(path.join(process.cwd(), 'public', 'images', 'pomba_admvc.png'))
    .then((b) => `data:image/png;base64,${b.toString('base64')}`).catch(() => null))

// Fundo: um dos prontos (lido do disco, como data URL) ou uma imagem do nosso Blob público
const fundosLidos = new Map<string, Promise<string | null>>()
export async function lerFundo(v: string | null): Promise<string | null> {
    const pronto = FUNDOS_PRONTOS.find((f) => f.id === v)
    if (!pronto) return fotoPermitida(v)
    if (!fundosLidos.has(pronto.id)) {
        fundosLidos.set(pronto.id, readFile(path.join(process.cwd(), 'public', 'images', 'divulgacao', 'fundos', pronto.ficheiro))
            .then((b) => `data:image/jpeg;base64,${b.toString('base64')}`).catch(() => null))
    }
    return fundosLidos.get(pronto.id)!
}

/** Recorte do preletor (PNG transparente) para pôr ao lado do texto na peça "Palavra". */
export type Retrato = { src: string; w: number; h: number }
export function lerRetrato(q: URLSearchParams): Retrato | null {
    const src = fotoPermitida(q.get('retrato'))
    const w = Number(q.get('rw')), h = Number(q.get('rh'))
    return src && w > 0 && h > 0 ? { src, w, h } : null
}

export const rgba = (hex: string, a: number) => {
    const n = parseInt(hex.slice(1), 16)
    return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`
}

// Tipografia de cada estilo. porLetra = largura média de uma letra em "em", para o título caber numa linha por palavra.
const TIPO: Record<EstiloId, { titulo: CSSProperties; base: number; porLetra: number; pequena: CSSProperties; corpo: string }> = {
    manchas: {
        titulo: { fontFamily: 'Oswald', fontWeight: 700, textTransform: 'uppercase', lineHeight: 1.05 }, base: 250, porLetra: 0.5,
        pequena: { fontFamily: 'Oswald', fontWeight: 500, textTransform: 'uppercase', fontSize: 110, lineHeight: 1, marginBottom: 14 }, corpo: 'Oswald',
    },
    foto: {
        titulo: { fontFamily: 'Montserrat', fontWeight: 900, textTransform: 'uppercase', lineHeight: 0.92, letterSpacing: -4 }, base: 200, porLetra: 0.78,
        pequena: { fontFamily: 'GreatVibes', fontSize: 130, lineHeight: 1, marginBottom: -30 }, corpo: 'Montserrat',
    },
    capsula: {
        titulo: { fontFamily: 'Playfair', fontWeight: 700, lineHeight: 1 }, base: 180, porLetra: 0.56,
        pequena: { fontFamily: 'Montserrat', fontWeight: 500, textTransform: 'uppercase', fontSize: 46, letterSpacing: 14 }, corpo: 'Montserrat',
    },
    pastel: {
        titulo: { fontFamily: 'Playfair', fontWeight: 700, fontStyle: 'italic', lineHeight: 1 }, base: 210, porLetra: 0.52,
        pequena: { fontFamily: 'Montserrat', fontWeight: 700, textTransform: 'uppercase', fontSize: 40, letterSpacing: 12 }, corpo: 'Montserrat',
    },
    faixas: {
        titulo: { fontFamily: 'Anton', fontWeight: 400, textTransform: 'uppercase', lineHeight: 1, letterSpacing: 2 }, base: 270, porLetra: 0.5,
        pequena: { fontFamily: 'Montserrat', fontWeight: 700, textTransform: 'uppercase', fontSize: 44, letterSpacing: 12, marginBottom: 10 }, corpo: 'Montserrat',
    },
    moldura: {
        titulo: { fontFamily: 'Cinzel', fontWeight: 700, textTransform: 'uppercase', lineHeight: 1.05, letterSpacing: 4 }, base: 170, porLetra: 0.9,
        pequena: { fontFamily: 'Montserrat', fontWeight: 500, textTransform: 'uppercase', fontSize: 34, letterSpacing: 16, marginBottom: 18 }, corpo: 'Montserrat',
    },
    horizonte: {
        titulo: { fontFamily: 'Montserrat', fontWeight: 700, textTransform: 'uppercase', lineHeight: 1.02, letterSpacing: 6 }, base: 160, porLetra: 0.86,
        pequena: { fontFamily: 'Montserrat', fontWeight: 500, textTransform: 'uppercase', fontSize: 36, letterSpacing: 18, marginBottom: 16 }, corpo: 'Montserrat',
    },
    editorial: {
        titulo: { fontFamily: 'DMSerif', fontWeight: 400, lineHeight: 0.98, letterSpacing: -3 }, base: 240, porLetra: 0.5,
        pequena: { fontFamily: 'Montserrat', fontWeight: 700, textTransform: 'uppercase', fontSize: 34, letterSpacing: 12, marginBottom: 14 }, corpo: 'Montserrat',
    },
}

const mix = (a: string, b: string, t: number) => {
    const x = parseInt(a.slice(1), 16), y = parseInt(b.slice(1), 16)
    const c = (s: number) => Math.round(((x >> s) & 255) * (1 - t) + ((y >> s) & 255) * t)
    return `rgb(${c(16)},${c(8)},${c(0)})`
}

/** O texto livre: um lugar próprio em cada estilo (caixa + letra), com o tamanho escolhido (p/m/g) e a encolher se for comprido. */
function estiloLivre(estilo: EstiloId, p: Paleta, cor: string, acento: string, texto: string, tam: string): { box: CSSProperties; txt: CSSProperties } {
    const mult = tam === 'p' ? 0.78 : tam === 'g' ? 1.3 : 1
    const f = (base: number) => Math.round(base * mult * (texto.length > 80 ? 0.82 : texto.length > 50 ? 0.92 : 1))
    switch (estilo) {
        case 'manchas': return { box: { marginTop: 44, border: `3px solid ${acento}`, borderRadius: 16, padding: '10px 30px' }, txt: { fontFamily: 'Oswald', fontWeight: 500, textTransform: 'uppercase', letterSpacing: 3, fontSize: f(46), color: cor } }
        case 'foto': return { box: { marginTop: 44, borderLeft: `8px solid ${acento}`, paddingLeft: 24 }, txt: { fontFamily: 'Montserrat', fontWeight: 500, fontSize: f(40), color: cor } }
        case 'capsula': return { box: { marginTop: 44, backgroundColor: 'rgba(255,255,255,0.14)', borderRadius: 50, padding: '12px 38px' }, txt: { fontFamily: 'Montserrat', fontWeight: 500, fontSize: f(38), color: cor } }
        case 'pastel': return { box: { marginTop: 40 }, txt: { fontFamily: 'Playfair', fontStyle: 'italic', fontWeight: 700, fontSize: f(46), color: p.claroTexto } }
        case 'faixas': return { box: { marginTop: 44, backgroundColor: acento, padding: '6px 28px', borderRadius: 4 }, txt: { fontFamily: 'Anton', textTransform: 'uppercase', letterSpacing: 2, fontSize: f(46), color: p.fundo } }
        case 'moldura': return { box: { marginTop: 34 }, txt: { fontFamily: 'Playfair', fontStyle: 'italic', fontWeight: 700, fontSize: f(46), color: acento } }
        case 'horizonte': return { box: { marginTop: 36 }, txt: { fontFamily: 'Montserrat', fontWeight: 500, textTransform: 'uppercase', letterSpacing: 8, fontSize: f(34), color: acento } }
        case 'editorial': return { box: { marginTop: 40, borderTop: `5px solid ${p.c1}`, paddingTop: 16 }, txt: { fontFamily: 'DMSerif', fontStyle: 'italic', fontSize: f(50), color: p.claroTexto } }
    }
}

function tamanhoTitulo(t: string, base: number, porLetra: number, largura: number) {
    const maior = Math.max(...t.split(/\s+/).map((p) => p.length))
    const total = t.length > 12 ? base * Math.sqrt(12 / t.length) : base
    return Math.round(Math.max(80, Math.min(base, largura / (maior * porLetra), total)))
}

/** Quantas linhas ocupa o título (as palavras passam para a linha de baixo quando não cabem na largura). */
function linhasDoTitulo(t: string, tam: number, porLetra: number, largura: number) {
    let linhas = 1, atual = 0
    for (const w of t.split(/\s+/)) {
        const lw = w.length * porLetra * tam, espaco = tam * 0.28
        if (atual > 0 && atual + espaco + lw > largura) { linhas++; atual = lw } else atual += (atual ? espaco : 0) + lw
    }
    return linhas
}

function Fundo({ estilo, p, foto, largo, comRetrato }: { estilo: EstiloId; p: Paleta; foto: string | null; largo: boolean; comRetrato: boolean }) {
    const cheio: CSSProperties = { position: 'absolute', left: 0, top: 0, width: W, height: H, display: 'flex' }
    if (estilo === 'manchas') return (
        <div style={{
            ...cheio, backgroundColor: p.fundo,
            backgroundImage: `radial-gradient(circle at 0% 55%, ${rgba(p.c1, 0.9)} 0%, ${rgba(p.c1, 0)} 30%), radial-gradient(circle at 50% -8%, ${rgba(p.c1, 0.75)} 0%, ${rgba(p.c1, 0)} 24%), radial-gradient(circle at 94% 84%, ${rgba(p.c2, 0.9)} 0%, ${rgba(p.c2, 0)} 30%)`,
        }} />
    )
    if (estilo === 'foto') return (
        <div style={{ ...cheio, backgroundColor: p.fundo }}>
            {foto
                ? <img alt="" src={foto} width={W} height={H} style={{ position: 'absolute', left: 0, top: 0, objectFit: 'cover' }} />
                : <div style={{ ...cheio, backgroundImage: `radial-gradient(circle at 78% 40%, ${rgba(p.c1, 0.75)} 0%, ${rgba(p.c2, 0.25)} 28%, ${rgba(p.fundo, 0)} 55%)` }} />}
            <div style={{ ...cheio, backgroundImage: `linear-gradient(90deg, ${rgba(p.fundo, 0.92)} 0%, ${rgba(p.fundo, 0.6)} 50%, ${rgba(p.fundo, 0.2)} 100%)` }} />
        </div>
    )
    if (estilo === 'capsula') return (
        <div style={{ ...cheio, backgroundColor: p.fundo, backgroundImage: `radial-gradient(circle at 85% 0%, ${rgba(p.c1, 0.35)} 0%, ${rgba(p.c1, 0)} 40%), linear-gradient(160deg, ${rgba('#ffffff', 0.05)} 0%, ${rgba('#000000', 0.2)} 100%)` }}>
            <div style={{ position: 'absolute', left: -320, top: 640, width: 700, height: 700, borderRadius: 350, border: `2px solid ${rgba(p.c2, 0.35)}`, display: 'flex' }} />
            <div style={{ position: 'absolute', left: 1580, top: -380, width: 700, height: 700, borderRadius: 350, border: `2px solid ${rgba(p.c2, 0.35)}`, backgroundColor: rgba(p.c1, 0.25), display: 'flex' }} />
            <div style={{ position: 'absolute', left: comRetrato ? 110 : largo ? 160 : 310, top: 230, width: comRetrato ? 1100 : largo ? 1600 : 1300, height: 560, borderRadius: 280, backgroundImage: `linear-gradient(110deg, ${rgba(p.c1, 0.95)} 0%, ${rgba(p.c2, 0.45)} 100%)`, display: 'flex' }} />
        </div>
    )
    if (estilo === 'faixas') return (
        <div style={{ ...cheio, backgroundColor: p.fundo, backgroundImage: `radial-gradient(circle at 0% 100%, ${rgba(p.c1, 0.4)} 0%, ${rgba(p.c1, 0)} 45%)` }}>
            <div style={{ position: 'absolute', left: 1470, top: -400, width: 460, height: 1900, transform: 'rotate(15deg)', backgroundColor: rgba(p.c1, 0.96), display: 'flex' }} />
            <div style={{ position: 'absolute', left: 1385, top: -400, width: 64, height: 1900, transform: 'rotate(15deg)', backgroundColor: p.c2, display: 'flex' }} />
            <div style={{ position: 'absolute', left: 1340, top: -400, width: 18, height: 1900, transform: 'rotate(15deg)', backgroundColor: p.acento, display: 'flex' }} />
        </div>
    )
    if (estilo === 'moldura') {
        const canto = (x: number, y: number) => <div key={`${x}${y}`} style={{ position: 'absolute', left: x - 12, top: y - 12, width: 24, height: 24, transform: 'rotate(45deg)', backgroundColor: p.acento, display: 'flex' }} />
        return (
            <div style={{ ...cheio, backgroundColor: p.fundo, backgroundImage: `radial-gradient(circle at 50% 45%, ${rgba(p.c1, 0.5)} 0%, ${rgba(p.c1, 0)} 55%)` }}>
                <div style={{ position: 'absolute', left: 36, top: 36, width: W - 72, height: H - 72, border: `3px solid ${rgba(p.acento, 0.9)}`, display: 'flex' }} />
                <div style={{ position: 'absolute', left: 58, top: 58, width: W - 116, height: H - 116, border: `1px solid ${rgba(p.acento, 0.5)}`, display: 'flex' }} />
                {canto(36, 36)}{canto(W - 36, 36)}{canto(36, H - 36)}{canto(W - 36, H - 36)}
            </div>
        )
    }
    if (estilo === 'horizonte') return (
        <div style={{ ...cheio, backgroundColor: p.fundo, backgroundImage: `linear-gradient(180deg, ${rgba(p.fundo, 0)} 38%, ${rgba(p.c1, 0.75)} 76%, ${rgba(p.c2, 0.9)} 100%)` }}>
            {[720, 560].map((d, i) => (
                <div key={d} style={{ position: 'absolute', left: W / 2 - d / 2, top: 860 - d / 2, width: d, height: d, borderRadius: d / 2, display: 'flex', border: `2px solid ${rgba(p.acento, 0.16 + i * 0.1)}` }} />
            ))}
            <div style={{ position: 'absolute', left: W / 2 - 235, top: 625, width: 470, height: 470, borderRadius: 235, display: 'flex', backgroundImage: `radial-gradient(circle, ${rgba(p.acento, 1)} 0%, ${rgba(p.c2, 0.95)} 45%, ${rgba(p.c1, 0.9)} 100%)` }} />
            <div style={{ position: 'absolute', left: 0, top: 860, width: W, height: H - 860, backgroundColor: mix(p.fundo, '#000000', 0.35), borderTop: `3px solid ${rgba(p.acento, 0.9)}`, display: 'flex' }} />
        </div>
    )
    if (estilo === 'editorial') return (
        <div style={{ ...cheio, backgroundColor: p.claro[1] }}>
            <div style={{ position: 'absolute', left: 1530, top: 0, width: W - 1530, height: H, backgroundColor: p.claro[0], display: 'flex' }} />
            <div style={{ position: 'absolute', left: 1530, top: 0, width: 6, height: H, backgroundColor: p.c1, display: 'flex' }} />
            <div style={{ position: 'absolute', left: 0, top: 0, width: 36, height: H, backgroundColor: p.c1, display: 'flex' }} />
            <div style={{ position: 'absolute', left: 150, top: 200, width: 1230, height: 3, backgroundColor: rgba(p.claroTexto, 0.55), display: 'flex' }} />
        </div>
    )
    return (
        <div style={{
            ...cheio, backgroundColor: p.claro[1],
            backgroundImage: `radial-gradient(circle at 12% 18%, ${rgba(p.claro[0], 1)} 0%, ${rgba(p.claro[0], 0)} 45%), radial-gradient(circle at 88% 80%, ${rgba(p.claro[2], 1)} 0%, ${rgba(p.claro[2], 0)} 48%), radial-gradient(circle at 72% 8%, ${rgba(p.claro[0], 0.7)} 0%, ${rgba(p.claro[0], 0)} 35%)`,
        }}>
            <div style={{ position: 'absolute', left: 44, top: 44, width: W - 88, height: H - 88, borderRadius: 28, border: `2px solid ${rgba(p.claroTexto, 0.45)}`, display: 'flex' }} />
        </div>
    )
}

// ── Cantina: moldura de ícones de comida (laterais e fundo; em cima fica o cabeçalho) e a foto ao lado ──
const ICONES = Object.values(ICONES_COMIDA)
function Icone({ n, tam, cor, x, y, rodar = 0 }: { n: number; tam: number; cor: string; x: number; y: number; rodar?: number }) {
    return (
        <svg width={tam} height={tam} viewBox="0 0 24 24" fill="none" stroke={cor} strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round"
            style={{ position: 'absolute', left: x, top: y, transform: `rotate(${rodar}deg)` }}>
            {ICONES[n % ICONES.length].map(([t, a], i) => {
                const El = t as unknown as 'path'
                return <El key={i} {...(a as Record<string, string>)} />
            })}
        </svg>
    )
}
function MolduraComida({ cor, claro }: { cor: string; claro: boolean }) {
    const tam = 54, passo = 128, margem = claro ? 78 : 46
    const corIcone = rgba(cor, claro ? 0.5 : 0.42)
    const itens: ReactNode[] = []
    let n = 0
    // laterais (de cima a baixo, a partir de baixo do cabeçalho) e o fundo
    for (let y = 230; y < H - 150; y += passo) {
        itens.push(<Icone key={`e${y}`} n={n++} tam={tam} cor={corIcone} x={margem} y={y} rodar={-12} />)
        itens.push(<Icone key={`d${y}`} n={n++} tam={tam} cor={corIcone} x={W - margem - tam} y={y} rodar={12} />)
    }
    for (let x = margem; x <= W - margem - tam; x += passo) itens.push(<Icone key={`b${x}`} n={n++} tam={tam} cor={corIcone} x={x} y={H - margem - tam} rodar={(n % 3 - 1) * 10} />)
    return (
        <div style={{ position: 'absolute', left: 0, top: 0, width: W, height: H, display: 'flex' }}>
            {itens}
            <div style={{ position: 'absolute', left: margem + tam + 30, top: 190, width: W - 2 * (margem + tam + 30), height: H - 190 - margem - tam - 30, borderRadius: 40, border: `2px solid ${rgba(cor, 0.35)}`, display: 'flex' }} />
        </div>
    )
}
export type FotoLado = { src: string; w: number; h: number; foco: string }
const CAIXA_CANTINA = { left: 1230, top: 250, width: 580, height: 580 }
function FotoCantina({ f, cor }: { f: FotoLado; cor: string }) {
    const c = CAIXA_CANTINA
    const img = f.w && f.h
        ? (() => { const p = enquadrarFoto(f.w, f.h, c, ajustePorOmissao(false, f.foco)); return <img alt="" src={f.src} width={p.width} height={p.height} style={{ position: 'absolute', left: p.left, top: p.top }} /> })()
        : <img alt="" src={f.src} width={c.width} height={c.height} style={{ position: 'absolute', left: 0, top: 0, objectFit: 'cover' }} />
    return (
        <div style={{ position: 'absolute', left: c.left, top: c.top, width: c.width, height: c.height, borderRadius: c.width / 2, overflow: 'hidden', display: 'flex', border: `10px solid ${rgba(cor, 0.9)}` }}>
            {img}
        </div>
    )
}

// ── Cantina com cara de restaurante (20/11): cartão de menu em papel, título cursivo, pratos com preço e a foto ao lado ──
const PRECO = /^(.*?)[\s.\-–—:]*((?:\d+(?:[.,]\d{1,2})?\s?€)|(?:€\s?\d+(?:[.,]\d{1,2})?))\s*$/
export function linhaDoMenu(t: string): { nome: string; preco: string } | null {
    const m = PRECO.exec(t.trim())
    return m && m[1].trim() ? { nome: m[1].trim(), preco: m[2].replace(/\s/g, '') } : null
}
function Talheres({ cor, tam }: { cor: string; tam: number }) {
    return (
        <svg width={tam} height={tam} viewBox="0 0 24 24" fill="none" stroke={cor} strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round">
            {ICONES[0].map(([t, a], i) => { const El = t as unknown as 'path'; return <El key={i} {...(a as Record<string, string>)} /> })}
        </svg>
    )
}
function CantinaMenu({ p, c, marca, fotoLado }: { p: Paleta; c: ConteudoArte; marca: string | null; fotoLado: FotoLado | null }) {
    const papel = '#f7f0e3', tinta = p.claroTexto, destaque = p.c1
    const cartao = fotoLado ? { left: 140, top: 90, width: 1000, height: 900 } : { left: 360, top: 90, width: 1200, height: 900 }
    const linhas = (c.textosLegais ?? []).map((t) => ({ t, m: linhaDoMenu(t) }))
    const titulo = c.titulo || 'Cantina'
    const tamTitulo = titulo.length > 14 ? 130 : titulo.length > 9 ? 170 : 210
    const traco = (w: number) => <div style={{ display: 'flex', width: w, height: 2, background: rgba(tinta, 0.35) }} />
    return (
        <div style={{ width: W, height: H, display: 'flex', position: 'relative', background: p.fundo,
            backgroundImage: `radial-gradient(circle at 78% 30%, ${rgba(p.c2, 0.38)} 0%, ${rgba(p.c2, 0)} 50%), radial-gradient(circle at 20% 85%, ${rgba(p.c1, 0.35)} 0%, ${rgba(p.c1, 0)} 45%)` }}>
            {marca && <img alt="" src={marca} width={70} height={70} style={{ position: 'absolute', left: 40, top: 30, objectFit: 'contain' }} />}
            {/* o cartão de menu */}
            <div style={{ position: 'absolute', ...cartao, display: 'flex', background: papel, borderRadius: 18, boxShadow: '0 30px 80px rgba(0,0,0,0.55)' }}>
                <div style={{ position: 'absolute', left: 22, top: 22, width: cartao.width - 44, height: cartao.height - 44, border: `3px solid ${rgba(destaque, 0.8)}`, borderRadius: 10, display: 'flex' }} />
                <div style={{ position: 'absolute', left: 34, top: 34, width: cartao.width - 68, height: cartao.height - 68, border: `1px solid ${rgba(destaque, 0.55)}`, borderRadius: 6, display: 'flex' }} />
                <div style={{ position: 'absolute', left: 0, top: 0, width: cartao.width, height: cartao.height, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '60px 110px' }}>
                    <div style={{ display: 'flex', fontFamily: 'Montserrat', fontWeight: 700, fontSize: 24, letterSpacing: 10, color: rgba(tinta, 0.8) }}>IGREJA ADMVC</div>
                    <div style={{ display: 'flex', fontFamily: 'GreatVibes', fontSize: tamTitulo, lineHeight: 1.1, color: destaque, marginTop: 10 }}>{titulo}</div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 22, marginTop: 6 }}>{traco(170)}<Talheres cor={tinta} tam={44} />{traco(170)}</div>
                    {c.subtitulo && <div style={{ display: 'flex', fontFamily: 'DMSerif', fontStyle: 'italic', fontSize: 46, color: tinta, marginTop: 22, textAlign: 'center' }}>{c.subtitulo}</div>}
                    <div style={{ display: 'flex', flexDirection: 'column', width: '100%', marginTop: 44, gap: 26 }}>
                        {linhas.map(({ t, m }, i) => m ? (
                            <div key={i} style={{ display: 'flex', alignItems: 'flex-end', width: '100%' }}>
                                <div style={{ display: 'flex', fontFamily: 'Playfair', fontWeight: 700, fontSize: 44, color: tinta }}>{m.nome}</div>
                                <div style={{ display: 'flex', flexGrow: 1, margin: '0 18px 12px', borderBottom: `3px dashed ${rgba(tinta, 0.4)}` }} />
                                <div style={{ display: 'flex', fontFamily: 'Montserrat', fontWeight: 900, fontSize: 42, color: destaque }}>{m.preco}</div>
                            </div>
                        ) : (
                            <div key={i} style={{ display: 'flex', justifyContent: 'center', fontFamily: 'DMSerif', fontStyle: 'italic', fontSize: 34, color: rgba(tinta, 0.85), textAlign: 'center' }}>{t}</div>
                        ))}
                    </div>
                </div>
            </div>
            {fotoLado && <FotoCantina f={fotoLado} cor={papel} />}
        </div>
    )
}

function Arte({ estilo, p, c, foto, marca, retrato, fotoLado, livreTam }: { estilo: EstiloId; p: Paleta; c: ConteudoArte; foto: string | null; marca: string | null; retrato: Retrato | null; fotoLado?: FotoLado | null; livreTam: string }) {
    const tipo = TIPO[estilo]
    const claro = ESTILOS_CLAROS.includes(estilo)
    const cor = claro ? p.claroTexto : p.texto
    const acento = claro ? p.claroTexto : p.acento
    const aEsquerda = estilo === 'foto' || estilo === 'faixas' || estilo === 'editorial'
    const largura = fotoLado ? 880 : c.moldura ? 1300 : retrato ? (estilo === 'capsula' ? 950 : 1050) : c.qr ? (estilo === 'capsula' ? 900 : 1050) : estilo === 'capsula' ? 1150 : estilo === 'faixas' ? 1080 : estilo === 'moldura' ? 1300 : aEsquerda ? 1250 : 1450
    // espaço em cima (cabeçalho) e em baixo de cada estilo; o título encolhe até tudo (linha de cima, data, preletor, texto livre) caber
    const folgaCima = estilo === 'editorial' ? 215 : estilo === 'moldura' ? 165 : claro ? 175 : estilo === 'horizonte' ? 150 : 135
    const novo = estilo === 'faixas' || estilo === 'moldura' || estilo === 'horizonte' || estilo === 'editorial'   // os 4 estilos novos têm folgas próprias; os de antes ficam centrados como sempre
    const folgaBaixo = estilo === 'horizonte' ? 500 : c.versiculo ? 170 : 50
    let tam = c.titulo ? tamanhoTitulo(c.titulo, c.qr ? tipo.base * 0.8 : tipo.base, tipo.porLetra, largura) : 0
    if (c.titulo && !c.qr && !fotoLado && !c.moldura) {
        const livreFs = c.livre ? Math.round(46 * (livreTam === 'p' ? 0.78 : livreTam === 'g' ? 1.3 : 1)) : 0
        const livreAlt = c.livre ? 50 + livreFs * 1.3 * Math.max(1, Math.ceil(c.livre.length * livreFs * 0.5 / largura)) : 0
        const lh = Number(tipo.titulo.lineHeight) || 1
        const orcamento = novo ? H - folgaCima - folgaBaixo : H - 40 - 2 * folgaCima
        const altura = (t: number) => linhasDoTitulo(c.titulo!, t, tipo.porLetra, largura) * t * lh
            + (c.linhaPequena ? (estilo === 'manchas' ? t * 0.61 : 80) : 0) + (c.subtitulo ? 90 : 0) + (c.destaque ? 100 : 0) + (c.destaque2 ? 80 : 0) + (c.preletor ? 92 : 0) + livreAlt
        while (tam > 80 && altura(tam) > orcamento) tam = Math.max(80, Math.round(tam * 0.94))
    }
    // sombra (cara de desenhar) só quando há imagem por trás do texto; sobre as cores lisas não se nota
    const somb: CSSProperties = claro || !(foto || retrato) ? {} : { textShadow: '0 6px 30px rgba(0,0,0,0.45)' } // satori rebenta com textShadow: undefined
    // IBAN e afins numa só linha: a letra encolhe para caber
    const tamDestaque = c.destaque ? Math.min(estilo === 'manchas' ? 76 : 58, Math.floor(largura / (c.destaque.length * (estilo === 'manchas' ? 0.5 : 0.68)))) : 0
    const corPequena = estilo === 'manchas' ? cor : estilo === 'capsula' ? rgba(p.texto, 0.85) : acento
    const livre = c.livre ? estiloLivre(estilo, p, cor, acento, c.livre, livreTam) : null
    const espSub = estilo === 'pastel' ? 4 : estilo === 'capsula' ? 1 : 0
    const tamSub = c.subtitulo ? Math.min(estilo === 'manchas' ? 60 : 44, Math.floor((largura - c.subtitulo.length * espSub) / (c.subtitulo.length * (estilo === 'manchas' ? 0.42 : 0.62)))) : 0

    const texto: ReactNode = (c.titulo || c.linhaPequena) && (
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: aEsquerda ? 'flex-start' : 'center', maxWidth: largura }}>
            {c.linhaPequena && (
                <div style={{ display: 'flex', color: corPequena, ...somb, ...tipo.pequena, ...(estilo === 'manchas' ? { fontSize: Math.min(Math.round(tam * 0.45), Math.floor(largura / (c.linhaPequena.length * 0.52))), marginBottom: Math.round(tam * 0.16), whiteSpace: 'nowrap' } : {}) }}>{c.linhaPequena}</div>
            )}
            {c.titulo && (
                <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: aEsquerda ? 'flex-start' : 'center', textAlign: aEsquerda ? 'left' : 'center', color: cor, fontSize: tam, ...somb, ...tipo.titulo }}>{c.titulo}</div>
            )}
            {estilo === 'moldura' && c.titulo && (
                <div style={{ display: 'flex', alignItems: 'center', marginTop: 22, marginBottom: 4 }}>
                    <div style={{ display: 'flex', width: 150, height: 2, backgroundColor: rgba(p.acento, 0.8) }} />
                    <div style={{ display: 'flex', width: 16, height: 16, margin: '0 18px', transform: 'rotate(45deg)', backgroundColor: p.acento }} />
                    <div style={{ display: 'flex', width: 150, height: 2, backgroundColor: rgba(p.acento, 0.8) }} />
                </div>
            )}
            {c.subtitulo && (
                <div style={{ display: 'flex', marginTop: 18, color: cor, fontFamily: tipo.corpo, fontWeight: 500, fontSize: tamSub, textTransform: estilo === 'pastel' ? 'uppercase' : 'none', letterSpacing: espSub, textAlign: aEsquerda ? 'left' : 'center', whiteSpace: 'nowrap' }}>{c.subtitulo}</div>
            )}
            {c.destaque && (
                <div style={{ display: 'flex', marginTop: 22, color: cor, fontFamily: estilo === 'manchas' ? 'Oswald' : 'Montserrat', fontWeight: estilo === 'manchas' ? 500 : 700, fontSize: tamDestaque, letterSpacing: 2, whiteSpace: 'nowrap' }}>{c.destaque}</div>
            )}
            {c.destaque2 && (
                <div style={{ display: 'flex', marginTop: 14, color: cor, fontFamily: estilo === 'manchas' ? 'Oswald' : 'Montserrat', fontWeight: estilo === 'manchas' ? 500 : 700, fontSize: Math.round(tamDestaque * 0.8), letterSpacing: 2, whiteSpace: 'nowrap' }}>{c.destaque2}</div>
            )}
            {c.preletor && (
                <div style={{ display: 'flex', marginTop: 46, color: acento, fontFamily: 'Montserrat', fontWeight: 700, fontSize: 44, letterSpacing: 6, textTransform: 'uppercase' }}>{c.preletor}</div>
            )}
            {livre && c.livre && (
                <div style={{ display: 'flex', maxWidth: largura, ...livre.box }}>
                    <div style={{ display: 'flex', textAlign: aEsquerda ? 'left' : 'center', ...livre.txt }}>{c.livre}</div>
                </div>
            )}
        </div>
    )

    return (
        <div style={{ width: W, height: H, display: 'flex', position: 'relative', fontFamily: 'Montserrat' }}>
            <Fundo estilo={estilo} p={p} foto={foto} largo={!!c.qr} comRetrato={!!retrato || !!fotoLado} />
            {c.moldura === 'comida' && <MolduraComida cor={claro ? p.claroTexto : p.acento} claro={claro} />}
            {fotoLado && <FotoCantina f={fotoLado} cor={claro ? p.claroTexto : p.acento} />}
            {retrato && (() => {
                // o preletor em pé, à direita, assente no fundo da imagem, com uma luz da cor da paleta atrás
                let h = 960, w = Math.round(retrato.w * h / retrato.h)
                if (w > 820) { w = 820; h = Math.round(retrato.h * w / retrato.w) }
                const cx = W - 80 - w / 2
                return (
                    <div style={{ position: 'absolute', left: 0, top: 0, width: W, height: H, display: 'flex' }}>
                        {!claro && <div style={{ position: 'absolute', left: cx - 520, top: H - h - 120, width: 1040, height: 1040, borderRadius: 520, display: 'flex', backgroundImage: `radial-gradient(circle, ${rgba(p.c1, 0.55)} 0%, ${rgba(p.c1, 0)} 65%)` }} />}
                        <img alt="" src={retrato.src} width={w} height={h} style={{ position: 'absolute', left: Math.round(cx - w / 2), top: H - h }} />
                    </div>
                )
            })()}
            {/* cabeçalho: pomba à esquerda, IGREJA ADMVC ao centro */}
            {marca && (
                <div style={{ position: 'absolute', left: estilo === 'moldura' ? 100 : claro ? 86 : 70, top: estilo === 'moldura' ? 90 : claro ? 80 : 56, display: 'flex', width: claro ? 96 : 100, height: claro ? 96 : 100, borderRadius: 48, backgroundColor: claro ? p.claroTexto : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
                    <img alt="" src={marca} width={claro ? 66 : 100} height={claro ? 66 : 100} style={{ objectFit: 'contain' }} />
                </div>
            )}
            <div style={{ position: 'absolute', left: 0, top: estilo === 'moldura' ? 120 : claro ? 104 : 86, width: W, display: 'flex', justifyContent: 'center', color: cor, fontSize: 30, letterSpacing: 3 }}>
                <span style={{ fontWeight: 500 }}>IGREJA</span><span style={{ fontWeight: 900, marginLeft: 10 }}>ADMVC</span>
            </div>
            {/* conteúdo */}
            {texto && (
                <div style={{ position: 'absolute', left: fotoLado ? 190 : 0, top: 0, width: fotoLado ? 880 : retrato ? 1240 : W, height: H, display: 'flex', alignItems: 'center', justifyContent: aEsquerda || fotoLado ? 'flex-start' : 'center', padding: `${novo ? folgaCima : 0}px 0 ${estilo === 'horizonte' ? folgaBaixo : 40}px ${aEsquerda && !fotoLado ? 150 : 0}px`, gap: 90 }}>
                    {texto}
                    {c.qr && (
                        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                            <div style={{ display: 'flex', padding: 18, borderRadius: 24, backgroundColor: '#ffffff' }}>
                                <img alt="" src={qrSvg(c.qr, claro ? p.claroTexto : '#000000')} width={300} height={300} />
                            </div>
                            <div style={{ display: 'flex', marginTop: 18, color: cor, fontSize: 28, fontWeight: 700, letterSpacing: 1 }}>{c.qrLegenda ?? 'Primeira vez? Aponte a câmara'}</div>
                        </div>
                    )}
                </div>
            )}
            {/* rodapé da Cantina: os textos legais, pequenos */}
            {c.textosLegais && c.textosLegais.length > 0 && (
                <div style={{ position: 'absolute', left: 260, bottom: claro ? 190 : 170, width: W - 520, display: 'flex', flexDirection: 'column', alignItems: 'center', color: cor, gap: 4 }}>
                    {c.textosLegais.map((t, i) => <div key={i} style={{ display: 'flex', textAlign: 'center', fontSize: 24, fontWeight: 500, opacity: 0.85 }}>{t}</div>)}
                </div>
            )}
            {/* rodapé: versículo */}
            {c.versiculo && (
                <div style={{ position: 'absolute', left: retrato ? 120 : 260, bottom: claro ? 100 : 80, width: retrato ? 1000 : W - 520, display: 'flex', flexDirection: 'column', alignItems: 'center', color: cor }}>
                    <div style={{ display: 'flex', textAlign: 'center', fontSize: 28, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 1 }}>{`“${c.versiculo.texto}”`}</div>
                    <div style={{ display: 'flex', marginTop: 6, fontSize: 24, fontWeight: 900, textTransform: 'uppercase', letterSpacing: 2 }}>{c.versiculo.ref}</div>
                </div>
            )}
        </div>
    )
}

// Só imagens do nosso Blob público (o servidor vai buscá-las; não aceitar endereços quaisquer)
export function fotoPermitida(u: string | null): string | null {
    if (!u) return null
    try {
        const url = new URL(u)
        // em ensaio (YouTube simulado, nunca em produção) também uma foto servida pelo próprio computador
        if (url.protocol === 'http:' && url.hostname === 'localhost' && process.env.YOUTUBE_SIMULADO === '1' && process.env.NODE_ENV !== 'production') return url.href
        return url.protocol === 'https:' && url.hostname.endsWith('.public.blob.vercel-storage.com') ? url.href : null
    } catch { return null }
}

/** O que o QR da Oferta leva: a transferência (o banco preenche o IBAN) ou a página /oferta; sem IBAN válido, nada. */
function qrDaOferta(peca: string, q: URLSearchParams): string | undefined {
    const modo = q.get('qrOferta')
    const iban = q.get('iban')?.trim().slice(0, 40) ?? ''
    if (peca !== 'oferta' || !ibanValido(iban)) return undefined
    const titular = q.get('titular')?.trim().slice(0, 70) ?? ''
    if (modo === 'banco') return epcPayload({ iban, titular, descricao: 'Oferta ADMVC' }) ?? undefined
    if (modo === 'pagina') {
        const e = enderecoOferta(urlDoPortal(), { iban, titular, mbway: q.get('mbway')?.trim() ?? '' })
        return e ? assinarEnderecoOferta(e) : undefined
    }
    return undefined
}

/** A foto ao lado da Cantina (do nosso Blob público). */
function lerFotoLado(q: URLSearchParams): FotoLado | null {
    const src = fotoPermitida(q.get('cf'))
    if (!src) return null
    const foco = /^\d{1,3}% \d{1,3}%$/.test(q.get('cfoco') ?? '') ? q.get('cfoco')! : '50% 50%'
    return { src, w: Number(q.get('cfw')) || 0, h: Number(q.get('cfh')) || 0, foco }
}

/** Para as pré-visualizações: o mesmo desenho, reduzido (escala < 1), para o servidor não rasterizar nem comprimir 1920×1080 a cada miniatura. */
export function reduzido(el: ReactElement, w: number, h: number, escala: number): ReactElement {
    if (escala >= 1) return el
    return (
        <div style={{ display: 'flex', width: Math.round(w * escala), height: Math.round(h * escala), overflow: 'hidden' }}>
            <div style={{ display: 'flex', flexShrink: 0, width: w, height: h, transform: `scale(${escala})`, transformOrigin: 'top left' }}>{el}</div>
        </div>
    )
}

export async function desenharArte(q: URLSearchParams, escala = 1): Promise<ImageResponse> {
    const peca = lerPeca(q.get('peca'))
    const estilo = lerEstilo(q.get('estilo'))
    const p = lerPaleta(q.get('paleta'))
    const corta = (k: string, max = 80) => q.get(k)?.trim().slice(0, max) || undefined
    const verso = corta('verso', 220)
    const dia = q.get('dia') && /^\d{4}-\d{2}-\d{2}$/.test(q.get('dia')!) ? q.get('dia')! : new Date().toISOString().slice(0, 10)

    const c = conteudoDaPeca(peca, {
        alvo: corta('alvo', 20), alvoTexto: corta('alvoTexto', 40),
        tema: corta('tema'), ref: corta('ref'), preletor: corta('preletor', 60),
        capa: corta('capa', 60), quando: q.get('semData') === '1' ? undefined : corta('quando', 60), sub: corta('sub', 40), livre: corta('livre', 120),
        cantina: { titulo: corta('ct', 40), subtitulo: corta('cs', 60), textos: q.getAll('cx').slice(0, 4).map((t) => t.trim().slice(0, 90)) },
        iban: corta('iban', 40), qr: corta('qr', 300), mbway: corta('mbway', 20),
        qrOferta: qrDaOferta(peca, q),
        versiculo: verso === '-' ? null : verso ? { texto: verso, ref: corta('verso_ref', 60) ?? '' } : undefined,
        semente: `${dia}-${peca}`,
    })

    const [fonts, marca, fundo] = await Promise.all([carregarFontes(), carregarPomba(), estilo === 'foto' ? lerFundo(q.get('fundo')) : null])
    const retrato = peca === 'palavra' ? lerRetrato(q) : null
    const fotoLado = peca === 'cantina' ? lerFotoLado(q) : null
    const e = fundo || retrato || fotoLado ? 1 : escala   // com imagens, em tamanho real (o satori não as encolhe bem); a prévia reduz depois
    return new ImageResponse(
        reduzido(peca === 'cantina' ? <CantinaMenu p={p} c={c} marca={marca} fotoLado={fotoLado} /> : <Arte estilo={estilo} p={p} c={c} foto={fundo} marca={marca} retrato={retrato} fotoLado={fotoLado} livreTam={q.get('livreTam') ?? 'm'} />, W, H, e),
        { width: Math.round(W * e), height: Math.round(H * e), fonts },
    )
}

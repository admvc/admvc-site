// Contraste de cores (WCAG) para as páginas públicas dos eventos: o texto tem de ler-se
// sobre a cor que a organização escolheu, seja ela escura, clara ou dourada.

function rgb(hex: string): [number, number, number] {
    const h = /^#[0-9a-fA-F]{6}$/.test(hex) ? hex.slice(1) : '3F6B4F'
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)]
}

function hex(c: [number, number, number]): string {
    return `#${c.map(v => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('')}`
}

export function luminancia(cor: string): number {
    const [r, g, b] = rgb(cor).map(v => {
        const s = v / 255
        return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
    })
    return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

export function contraste(a: string, b: string): number {
    const [x, y] = [luminancia(a), luminancia(b)].sort((p, q) => q - p)
    return (x + 0.05) / (y + 0.05)
}

/** Mistura `a` com `b` (t = 0 dá `a`, t = 1 dá `b`). */
export function misturar(a: string, b: string, t: number): string {
    const [p, q] = [rgb(a), rgb(b)]
    return hex([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t])
}

export const TINTA_ESCURA = '#1f1712'
export const TINTA_CLARA = '#ffffff'

/** Texto (claro ou escuro) com melhor contraste sobre `fundo`. */
export function textoSobre(fundo: string): string {
    return contraste(fundo, TINTA_CLARA) >= contraste(fundo, TINTA_ESCURA) ? TINTA_CLARA : TINTA_ESCURA
}

/** A cor da organização, ajustada (escurecida ou clareada) até se ler bem como texto sobre `fundo`. */
export function legivelSobre(cor: string, fundo: string, minimo = 4.5): string {
    if (contraste(cor, fundo) >= minimo) return cor
    const alvo = luminancia(fundo) > 0.4 ? '#000000' : '#ffffff'
    for (let t = 0.05; t <= 1.0001; t += 0.05) {
        const c = misturar(cor, alvo, t)
        if (contraste(c, fundo) >= minimo) return c
    }
    return alvo
}

/** Um tom escuro da cor da organização, para o topo da página (a cor sobre ele continua a brilhar). */
export function tomEscuro(cor: string, quanto = 0.84): string {
    return misturar(cor, '#0b0806', quanto)
}

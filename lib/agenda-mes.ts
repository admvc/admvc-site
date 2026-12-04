// "Programação do mês" com cartões e fotos (como as igrejas fazem nas redes): os cultos de todas as semanas aparecem UMA vez
// ("Domingo · Culto da Família | 10h e 18h") e os eventos especiais ficam em destaque, por data, com foto e preletor
// (os mesmos do kit de Divulgação que a semana usa). As reuniões dos grupos vão numa linha só.
// Mudanças à mão vêm no endereço da imagem, como na semana (lib/agenda-semana.ts → lerEdicao), mais:
//   d_<dia>=1 põe esse dia em destaque (mesmo que só tenha cultos fixos) · xf_<chave>=1 esconde uma linha fixa · xg=1 esconde os grupos.
import { horaCurta } from '@/lib/agenda-midia'
import { reunioesDeGrupos } from '@/lib/agenda-reunioes'
import { limitesDoMes, segundaDaSemana } from '@/lib/agenda'
import { DIAS, eventosComExtras, juntarHoras, type Cartao, type EdicaoSemana, type EventoSemana, type ExtraEvento } from '@/lib/agenda-semana'

export const MESES_CURTOS = ['JAN', 'FEV', 'MAR', 'ABR', 'MAI', 'JUN', 'JUL', 'AGO', 'SET', 'OUT', 'NOV', 'DEZ']
const ORDEM_DIAS = [0, 1, 2, 3, 4, 5, 6]   // Domingo primeiro, como o calendário do mês

export type LinhaFixa = { chave: string; diaSemana: number; nomeDia: string; linha: string; datas: string[] }
export type Mes = { fixos: LinhaFixa[]; destaques: Cartao[]; grupos: string | null }
export type EdicaoMes = EdicaoSemana & { destacar: string[]; esconderFixos: string[]; esconderGrupos: boolean }

const normal = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim()
/** Chave estável de uma linha fixa: dia da semana + nome ("0-culto-da-familia"). */
export const chaveFixa = (diaSemana: number, nome: string) => `${diaSemana}-${normal(nome).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40)}`
const diaDe = (d: Date) => d.toISOString().slice(0, 10)
const minutos = (d: Date) => d.getUTCHours() * 60 + d.getUTCMinutes()

/**
 * Separa os eventos do mês: os que se repetem (mesmo nome, mesmo dia da semana, em 2+ semanas diferentes) são "fixos";
 * os outros são destaques (um cartão por dia, como na semana). `destacar` = dias que vão para destaque mesmo só com fixos.
 */
export function separarMes(eventos: EventoSemana[], extras: Map<number, ExtraEvento>, reunioes: { titulo: string; inicio: Date }[], destacar: string[] = []): Mes {
    const porChave = new Map<string, EventoSemana[]>()
    for (const e of eventos) {
        const k = chaveFixa(e.data.getUTCDay(), e.nome)
        porChave.set(k, [...(porChave.get(k) ?? []), e])
    }
    const chavesFixas = new Set([...porChave.entries()].filter(([, l]) => new Set(l.map((e) => segundaDaSemana(diaDe(e.data)))).size >= 2).map(([k]) => k))

    const fixos: LinhaFixa[] = [...chavesFixas].map((k) => {
        const l = porChave.get(k)!.sort((a, b) => a.data.getTime() - b.data.getTime())
        const ds = l[0].data.getUTCDay()
        return { chave: k, diaSemana: ds, nomeDia: DIAS[ds], linha: `${l[0].nome.trim()} | ${juntarHoras([...l].sort((a, b) => minutos(a.data) - minutos(b.data)).map((e) => horaCurta(e.data)))}`, datas: [...new Set(l.map((e) => diaDe(e.data)))] }
    }).sort((a, b) => ORDEM_DIAS.indexOf(a.diaSemana) - ORDEM_DIAS.indexOf(b.diaSemana) || a.linha.localeCompare(b.linha, 'pt'))

    // Destaques: por dia, os eventos não fixos (e, nos dias escolhidos, também os fixos)
    const porDia = new Map<string, EventoSemana[]>()
    for (const e of [...eventos].sort((a, b) => a.data.getTime() - b.data.getTime())) {
        const dia = diaDe(e.data)
        const fixo = chavesFixas.has(chaveFixa(e.data.getUTCDay(), e.nome))
        if (fixo && !destacar.includes(dia)) continue
        porDia.set(dia, [...(porDia.get(dia) ?? []), e])
    }
    const destaques: Cartao[] = [...porDia.entries()].map(([dia, lista]) => {
        const porNome = new Map<string, string[]>()
        for (const e of lista) porNome.set(e.nome.trim(), [...(porNome.get(e.nome.trim()) ?? []), horaCurta(e.data)])
        const comExtra = lista.map((e) => extras.get(e.id)).find((x) => x?.preletor || x?.foto)
        const d = new Date(`${dia}T12:00:00Z`)
        return {
            dia, nomeDia: `${d.getUTCDate()} ${MESES_CURTOS[d.getUTCMonth()]}`, sobre: DIAS[d.getUTCDay()],
            linhas: [...porNome.entries()].map(([nome, horas]) => `${nome} | ${juntarHoras(horas)}`),
            preletor: comExtra?.preletor ?? null, foto: comExtra?.foto ?? null,
        }
    })

    // Grupos: "Homens 7/12 · Mulheres 14/12"
    const grupos = reunioes.length
        ? [...reunioes].sort((a, b) => a.inicio.getTime() - b.inicio.getTime()).map((r) => `${r.titulo.trim()} ${r.inicio.getUTCDate()}/${r.inicio.getUTCMonth() + 1}`).join(' · ')
        : null
    return { fixos, destaques, grupos }
}

/** O mês `mes` (AAAA-MM), da casa `cong` (ou todas), sem as mudanças à mão exceto os dias postos em destaque. */
export async function programacaoDoMes(tenantId: number, mes: string, cong: number | null, destacar: string[] = []): Promise<Mes> {
    const { inicio, fim } = limitesDoMes(mes)
    const [{ eventos, extras }, reunioes] = await Promise.all([
        eventosComExtras(tenantId, inicio, fim, cong),
        reunioesDeGrupos(tenantId, inicio, fim, { congregacaoId: cong }),
    ])
    return separarMes(eventos, extras, reunioes.map((r) => ({ titulo: r.titulo, inicio: r.inicio })), destacar)
}

/** Lê as mudanças próprias do mês (d_, xf_, xg) — as dos cartões (t, r, l_, p_, f_, x_) vêm de lerEdicao. */
export function lerEdicaoMes(q: URLSearchParams, base: EdicaoSemana): EdicaoMes {
    const destacar: string[] = [], esconderFixos: string[] = []
    for (const [k, v] of q.entries()) {
        let m = /^d_(\d{4}-\d{2}-\d{2})$/.exec(k)
        if (m && v === '1') destacar.push(m[1])
        m = /^xf_([0-9a-z-]{1,45})$/.exec(k)
        if (m && v === '1') esconderFixos.push(m[1])
    }
    return { ...base, destacar: destacar.slice(0, 31), esconderFixos, esconderGrupos: q.get('xg') === '1' }
}

/** Aplica as mudanças do mês: linhas fixas escondidas e grupos escondidos (os destaques usam editarCartoes, como a semana). */
export function editarMes(m: Mes, e: EdicaoMes): Mes {
    return { ...m, fixos: m.fixos.filter((f) => !e.esconderFixos.includes(f.chave)), grupos: e.esconderGrupos ? null : m.grupos }
}

/** Quantos destaques cabem em cada tamanho (os outros vão para a linha "Também"). */
export const MAX_DESTAQUES = { post: 4, story: 5, telao: 4 } as const

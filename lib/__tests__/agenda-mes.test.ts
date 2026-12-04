// "Programação do mês": cultos fixos uma vez, especiais em destaque, grupos numa linha e as mudanças à mão do mês.
import { describe, it, expect } from 'vitest'
import { chaveFixa, editarMes, lerEdicaoMes, separarMes } from '@/lib/agenda-mes'
import { lerEdicao } from '@/lib/agenda-semana'

const ev = (id: number, nome: string, iso: string) => ({ id, nome, data: new Date(iso) })
const FOTO = 'https://abc.public.blob.vercel-storage.com/divulgacao/1/foto.jpg'

// Dezembro de 2026: domingos 6, 13, 20, 27; quartas 2, 9, 16, 23, 30
const EVENTOS = [
    ev(1, 'Culto da Família', '2026-12-06T10:00:00Z'), ev(2, 'Culto da Família', '2026-12-06T18:00:00Z'),
    ev(3, 'Culto da Família', '2026-12-13T10:00:00Z'), ev(4, 'Culto da Família', '2026-12-20T10:00:00Z'),
    ev(5, 'Quarta Profética', '2026-12-02T20:00:00Z'), ev(6, 'Quarta Profética', '2026-12-09T20:00:00Z'),
    ev(7, 'Cantata de Natal', '2026-12-20T18:00:00Z'),
    ev(8, 'Culto de Passagem de Ano', '2026-12-31T22:00:00Z'),
    ev(9, 'Jantar de Natal', '2026-12-12T19:30:00Z'),
]

describe('separarMes', () => {
    it('os que se repetem em 2+ semanas são fixos, por ordem do dia (domingo primeiro), com as horas juntas e por ordem', () => {
        const m = separarMes(EVENTOS, new Map(), [])
        expect(m.fixos.map((f) => `${f.nomeDia} · ${f.linha}`)).toEqual(['Domingo · Culto da Família | 10h e 18h', 'Quarta · Quarta Profética | 20h'])
        expect(m.fixos[0].datas).toEqual(['2026-12-06', '2026-12-13', '2026-12-20'])
        expect(m.fixos[0].chave).toBe(chaveFixa(0, 'Culto da Família'))
    })
    it('os outros são destaques por data, com o dia da semana por cima e a foto/preletor do kit', () => {
        const extras = new Map([[7, { preletor: null, foto: { url: FOTO, recorte: false } }]])
        const m = separarMes(EVENTOS, extras, [])
        expect(m.destaques.map((d) => [d.nomeDia, d.sobre, d.linhas[0]])).toEqual([
            ['12 DEZ', 'Sábado', 'Jantar de Natal | 19h30'],
            ['20 DEZ', 'Domingo', 'Cantata de Natal | 18h'],
            ['31 DEZ', 'Quinta', 'Culto de Passagem de Ano | 22h'],
        ])
        expect(m.destaques[1].foto?.url).toBe(FOTO)
    })
    it('um dia posto em destaque leva também os cultos fixos desse dia', () => {
        const m = separarMes(EVENTOS, new Map(), [], ['2026-12-20'])
        expect(m.destaques.find((d) => d.dia === '2026-12-20')?.linhas).toEqual(['Culto da Família | 10h', 'Cantata de Natal | 18h'])
        expect(m.fixos).toHaveLength(2)   // a linha fixa continua
    })
    it('um evento que só aparece numa semana não é fixo, mesmo com o nome de um culto', () => {
        const m = separarMes([ev(1, 'Culto de Jovens', '2026-12-05T20:00:00Z')], new Map(), [])
        expect(m.fixos).toHaveLength(0); expect(m.destaques).toHaveLength(1)
    })
    it('as reuniões dos grupos ficam numa linha, por data', () => {
        const m = separarMes([], new Map(), [{ titulo: 'Mulheres', inicio: new Date('2026-12-14T20:00:00Z') }, { titulo: 'Homens', inicio: new Date('2026-12-07T20:00:00Z') }])
        expect(m.grupos).toBe('Homens 7/12 · Mulheres 14/12')
    })
})

describe('edição do mês', () => {
    it('lê d_, xf_ e xg e esconde linhas fixas e os grupos', () => {
        const q = new URLSearchParams({ t: 'Dezembro', d_2026_12_20: 'x', 'd_2026-12-20': '1', 'xf_0-culto-da-familia': '1', xg: '1' })
        const e = lerEdicaoMes(q, lerEdicao(q))
        expect(e.destacar).toEqual(['2026-12-20']); expect(e.esconderFixos).toEqual(['0-culto-da-familia']); expect(e.esconderGrupos).toBe(true)
        expect(e.titulo).toBe('Dezembro')
        const m = editarMes(separarMes(EVENTOS, new Map(), [{ titulo: 'Homens', inicio: new Date('2026-12-07T20:00:00Z') }]), e)
        expect(m.fixos.map((f) => f.chave)).toEqual(['3-quarta-profetica']); expect(m.grupos).toBeNull()
    })
})

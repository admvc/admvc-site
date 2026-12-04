import { describe, expect, it } from 'vitest'
import { blocoDaEquipa, duracaoPorExtenso, equipasDaDeixa, escreverDuracao, horasPrevistas, lerDuracao, lerHora, limparNotas, personagemDe } from '@/lib/roteiros-tipos'

describe('roteiros: duração', () => {
    it('lê vários formatos', () => {
        expect(lerDuracao('90')).toBe(90)
        expect(lerDuracao('1:30')).toBe(90)
        expect(lerDuracao('1m30')).toBe(90)
        expect(lerDuracao('1m 30s')).toBe(90)
        expect(lerDuracao('2 min')).toBe(120)
        expect(lerDuracao('45s')).toBe(45)
        expect(lerDuracao('')).toBeNull()
        expect(lerDuracao('abc')).toBeNaN()
    })
    it('escreve', () => {
        expect(escreverDuracao(90)).toBe('1:30')
        expect(escreverDuracao(3725)).toBe('1:02:05')
        expect(escreverDuracao(null)).toBe('')
        expect(duracaoPorExtenso(4320)).toBe('1 h 12 min')
        expect(duracaoPorExtenso(300)).toBe('5 min')
    })
})

describe('roteiros: horas previstas', () => {
    it('soma a partir da hora de início e conta os blocos sem tempo', () => {
        const r = horasPrevistas([{ duracaoSeg: 300 }, { duracaoSeg: null }, { duracaoSeg: 3600 }, { duracaoSeg: 60 }], '20:00')
        expect(r.horas).toEqual(['20:00', '20:05', '20:05', '21:05'])
        expect(r.totalSeg).toBe(3960)
        expect(r.fim).toBe('21:06')
        expect(r.semTempo).toBe(1)
    })
    it('sem hora de início só dá o total', () => {
        const r = horasPrevistas([{ duracaoSeg: 60 }], null)
        expect(r.horas).toEqual([null]); expect(r.fim).toBeNull(); expect(r.totalSeg).toBe(60)
    })
    it('lê horas', () => {
        expect(lerHora('20:00')).toBe(1200); expect(lerHora('9h30')).toBe(570); expect(lerHora('25:00')).toBeNull()
    })
})

describe('roteiros: equipas', () => {
    it('reconhece a equipa das deixas soltas', () => {
        expect(equipasDaDeixa('Som e luz')).toEqual(['luz', 'som'])
        expect(equipasDaDeixa('Luz')).toEqual(['luz'])
        expect(equipasDaDeixa('Abertura', 'Blackout. Sobe o choro de um bebê.')).toEqual(['luz'])
        expect(equipasDaDeixa('Palco', 'Colocar a manjedoura no palco.')).toEqual(['palco'])
        expect(equipasDaDeixa('Outra coisa', 'nada')).toEqual(['palco'])
    })
    it('bloco da equipa', () => {
        expect(blocoDaEquipa({ tipo: 'FALA', rotulo: 'HISTÓRIA', texto: '', notas: { luz: 'foco' } }, 'luz')).toBe(true)
        expect(blocoDaEquipa({ tipo: 'FALA', rotulo: 'HISTÓRIA', texto: '', notas: {} }, 'luz')).toBe(false)
        expect(blocoDaEquipa({ tipo: 'VIDEO', rotulo: 'x', texto: '', notas: {} }, 'video')).toBe(true)
        expect(blocoDaEquipa({ tipo: 'TECNICA', rotulo: 'Som', texto: '', notas: {} }, 'som')).toBe(true)
    })
    it('personagem e notas', () => {
        expect(personagemDe('História (somente voz)')).toBe('HISTÓRIA')
        expect(limparNotas({ luz: ' foco ', som: '', outra: 'x' })).toEqual({ luz: 'foco' })
    })
})

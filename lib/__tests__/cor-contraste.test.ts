import { describe, it, expect } from 'vitest'
import { contraste, legivelSobre, textoSobre, TINTA_ESCURA } from '@/lib/cor-contraste'
import { resumoDaDescricao, quandoDoEvento, vagasRestantes } from '@/lib/inscricoes'

describe('contraste das cores do evento', () => {
    it('o dourado pede texto escuro e o verde escuro pede texto claro', () => {
        expect(textoSobre('#B8860B')).toBe(TINTA_ESCURA)
        expect(textoSobre('#3F6B4F')).toBe('#ffffff')
    })
    it('a cor como texto sobre fundo claro fica legível (>= 4.5)', () => {
        expect(contraste(legivelSobre('#B8860B', '#F5F1EA'), '#F5F1EA')).toBeGreaterThanOrEqual(4.5)
    })
})

describe('página de inscrição', () => {
    it('resumo: primeiro parágrafo, curto, sem títulos nem listas', () => {
        expect(resumoDaDescricao('## T\n• a\n\nOlá mundo.\n\nOutro')).toBe('Olá mundo.')
        const r = resumoDaDescricao('palavra '.repeat(60), 50)!
        expect(r.length).toBeLessThanOrEqual(51)
        expect(r.endsWith('…')).toBe(true)
        expect(resumoDaDescricao(null)).toBeNull()
    })
    it('data a definir esconde o dia e a hora', () => {
        expect(quandoDoEvento({ inicio: new Date('2027-02-01T20:00:00Z'), data_a_definir: true })).toBe('Data a definir')
        expect(quandoDoEvento({ inicio: new Date('2027-02-01T20:00:00Z') })).toContain('20:00')
    })
    it('vagas restantes', () => {
        expect(vagasRestantes(null, 3)).toBeNull()
        expect(vagasRestantes(7, 2)).toBe(5)
        expect(vagasRestantes(2, 5)).toBe(0)
    })
})

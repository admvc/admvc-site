// "Copiar de outro culto": fica tudo menos a data escrita à mão (geral e por formato).
import { describe, it, expect } from 'vitest'
import { normalizarReceita, receitaParaCopiar, receitaVazia } from '@/lib/divulgacao-kit'

describe('receitaParaCopiar', () => {
    it('mantém estilo, cores, títulos, fotos e textos; tira a data escrita à mão', () => {
        const r = normalizarReceita({
            ...receitaVazia(), estilo: 'moldura', paleta: 'azul-branco', titulo: 'Congresso de Mulheres', subtitulo: 'Dia 1', preletor: 'Pra. Ana',
            quandoTexto: 'Sábado, 14 nov · 19h30', textoLivre: 'Entrada livre',
            afinar: { post: { quando: 'Sáb 14 nov', titulo: 'Congresso' }, story: { quando: 'Sáb' } },
        })
        const c = receitaParaCopiar(r)
        expect(c.estilo).toBe('moldura'); expect(c.paleta).toBe('azul-branco')
        expect(c.titulo).toBe('Congresso de Mulheres'); expect(c.preletor).toBe('Pra. Ana'); expect(c.textoLivre).toBe('Entrada livre')
        expect(c.quandoTexto).toBe('')
        expect(c.afinar).toEqual({ post: { titulo: 'Congresso' } })
        expect(r.quandoTexto).toBe('Sábado, 14 nov · 19h30')   // a original não muda
    })
})

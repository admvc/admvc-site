import { describe, expect, it } from 'vitest'
import { ESTILOS, PALETAS } from '@/lib/divulgacao'
import { LIMITES_TEXTO } from '@/lib/divulgacao-kit'
import { TIPOS_ARTE, cortar, enderecoDaArte, paraLivre, textosAutomaticos, textosFinais, enderecosDaArte, juntar, legendaDaArte, lerDados, receitaDaArte, receitaInicial, tipoDaArte, tituloDaArte, whatsappDaArte } from '@/lib/artes'

const tipo = (id: string) => tipoDaArte(id)!

describe('tipos de arte', () => {
    it('há 9 tipos, com ids únicos, estilos e paletas que existem', () => {
        expect(TIPOS_ARTE).toHaveLength(9)
        expect(new Set(TIPOS_ARTE.map((t) => t.id)).size).toBe(9)
        for (const t of TIPOS_ARTE) {
            expect(ESTILOS.some((e) => e.id === t.estilo)).toBe(true)
            expect(PALETAS.some((p) => p.id === t.paleta)).toBe(true)
            expect(t.campos.length).toBeGreaterThan(1)
            expect(new Set(t.campos.map((c) => c.id)).size).toBe(t.campos.length)
        }
    })
    it('montar nunca passa dos limites do motor', () => {
        for (const t of TIPOS_ARTE) {
            const grande = Object.fromEntries(t.campos.map((c) => [c.id, 'palavra '.repeat(80)]))
            const m = t.montar(grande)
            expect(m.titulo.length).toBeLessThanOrEqual(LIMITES_TEXTO.titulo)
            expect(m.subtitulo.length).toBeLessThanOrEqual(LIMITES_TEXTO.subtitulo)
            expect(m.quandoTexto.length).toBeLessThanOrEqual(LIMITES_TEXTO.quando)
            expect(m.textoLivre.length).toBeLessThanOrEqual(LIMITES_TEXTO.livre)
            expect(m.preletor.length).toBeLessThanOrEqual(60)
        }
    })
})

describe('mapeamento dos campos', () => {
    it('aniversário', () => {
        expect(tipo('aniversario').montar({ nome: 'Maria', quando: 'Sáb, 14 dez', mensagem: 'Parabéns!' })).toEqual({ titulo: 'Feliz aniversário', subtitulo: 'Maria', quandoTexto: 'Sáb, 14 dez', textoLivre: 'Parabéns!', preletor: '' })
    })
    it('convite junta onde e confirmar', () => {
        const m = tipo('convite').montar({ para: 'Jantar de casais', quando: 'Sáb', onde: 'Salão', confirmar: 'até dia 10' })
        expect(m.titulo).toBe('Jantar de casais'); expect(m.subtitulo).toBe('Convite'); expect(m.textoLivre).toBe('Salão · até dia 10')
    })
    it('só junta o que está preenchido', () => { expect(juntar('a', '', ' b ')).toBe('a · b'); expect(tipo('curso').montar({ nome: 'X', horario: '8 aulas' }).textoLivre).toBe('8 aulas') })
    it('congresso leva os preletores no campo do preletor', () => {
        const m = tipo('congresso').montar({ nome: 'Mulheres de Fé', quando: '14 e 15 nov · 19h30', preletores: 'Ana e Rita', local: 'Sede' })
        expect(m).toMatchObject({ subtitulo: 'Congresso', preletor: 'Ana e Rita', textoLivre: 'Sede', quandoTexto: '14 e 15 nov · 19h30' })
    })
    it('reunião, formatura, culto especial, evento de rua e aviso', () => {
        expect(tipo('reuniao').montar({ departamento: 'Mídia', local: 'Sala 2', pauta: 'Natal' })).toMatchObject({ titulo: 'Reunião', subtitulo: 'Mídia', textoLivre: 'Sala 2 · Natal' })
        expect(tipo('formatura').montar({ curso: 'Discipulado', formandos: 'A, B' })).toMatchObject({ titulo: 'Formatura', subtitulo: 'Discipulado', textoLivre: 'A, B' })
        expect(tipo('culto-especial').montar({ nome: 'Ação de graças', preletor: 'Pr. João' })).toMatchObject({ subtitulo: 'Culto especial', preletor: 'Pr. João' })
        expect(tipo('evento-rua').montar({ nome: 'Sopa', local: 'Praça' })).toMatchObject({ subtitulo: 'Evento de rua', textoLivre: 'Praça' })
        expect(tipo('aviso').montar({ titulo: 'Mudança', texto: 'Hoje não há EBD' })).toMatchObject({ subtitulo: 'Aviso', textoLivre: 'Hoje não há EBD' })
    })
})

describe('lerDados e cortar', () => {
    it('ignora campos desconhecidos, limpa e limita', () => {
        const d = lerDados(tipo('aviso'), { titulo: '  Olá\n  mundo ', texto: 'x'.repeat(500), outro: 'não', quando: 7 })
        expect(Object.keys(d).sort()).toEqual(['quando', 'texto', 'titulo'])
        expect(d.titulo).toBe('Olá mundo'); expect(d.texto).toHaveLength(120); expect(d.quando).toBe('')
    })
    it('aguenta lixo', () => { expect(lerDados(tipo('aviso'), null).titulo).toBe(''); expect(lerDados(tipo('aviso'), 'x').texto).toBe('') })
    it('cortar não parte palavras quando dá', () => { expect(cortar('uma frase comprida demais', 14)).toBe('uma frase'); expect(cortar(undefined, 5)).toBe('') })
    it('título da arte = 1.º campo', () => { expect(tituloDaArte(tipo('congresso'), { nome: 'Tema' })).toBe('Tema'); expect(tituloDaArte(tipo('congresso'), {})).toBe('Congresso') })
})

describe('receita e endereços', () => {
    it('a receita inicial usa o estilo e a paleta sugeridos', () => {
        const r = receitaInicial(tipo('aniversario'))
        expect(r.estilo).toBe('pastel'); expect(r.paleta).toBe('pessego')
    })
    it('o "quando" vazio fica vazio (sem selo falso, nunca a data de hoje) e os endereços levam semData=1', () => {
        const r = receitaDaArte(tipo('aviso'), { titulo: 'X', texto: 'Y' }, {})
        expect(r.quandoTexto).toBe('')
        const e = enderecosDaArte(tipo('aviso'), { titulo: 'X', texto: 'Y' }, {})
        for (const f of ['telao', 'post', 'story', 'youtube'] as const) { expect(e[f]).toContain('semData=1'); expect(e[f]).not.toMatch(/quando=|hora=/) }
    })
    it('os 4 endereços levam os textos', () => {
        const e = enderecosDaArte(tipo('congresso'), { nome: 'Mulheres de Fé', quando: '14 e 15 nov · 19h30', preletores: 'Ana' }, receitaInicial(tipo('congresso')), new Date('2026-11-01T10:00:00Z'))
        expect(Object.keys(e)).toEqual(['telao', 'post', 'story', 'youtube'])
        expect(e.telao).toContain('peca=capa'); expect(e.telao).toContain('Mulheres')
        for (const f of ['post', 'story', 'youtube'] as const) expect(e[f]).toContain(`formato=${f}`)
        expect(decodeURIComponent(e.post.replace(/\+/g, ' '))).toContain('14 e 15 nov')
        expect(decodeURIComponent(e.post.replace(/\+/g, ' '))).toContain('preletor=Ana')
    })
})

describe('legenda e WhatsApp (a partir dos 5 textos)', () => {
    const dados = { _textos: { titulo: 'Reunião de Casais', subtitulo: 'Jantar de Natal', quandoTexto: 'Sábado, 14 dez · 19h30', textoLivre: 'Traz um prato', preletor: 'Pr. João' } }
    it('pt-PT, com os textos escritos e as etiquetas, sem inventar', () => {
        const l = legendaDaArte('livre', dados)
        for (const x of ['Reunião de Casais', 'Jantar de Natal', 'Traz um prato', '🗓 Sábado, 14 dez · 19h30', 'Preletor: Pr. João', '#ADMVC']) expect(l).toContain(x)
        const w = whatsappDaArte('livre', dados)
        for (const x of ['*REUNIÃO DE CASAIS*', '*Sábado, 14 dez · 19h30*', 'Preletor: *Pr. João*', 'Traz um amigo']) expect(w).toContain(x)
    })
    it('sem textos não parte nem mostra a data de hoje', () => {
        for (const f of [legendaDaArte, whatsappDaArte]) { const t = f('livre', {}); expect(t).toContain('ADMVC'); expect(t).not.toContain('🗓') }
    })
    it('sem data a legenda e o WhatsApp não têm a linha da data', () => {
        const d = { _textos: { titulo: 'Reunião de Casais', preletor: 'Ivano' } }
        expect(legendaDaArte('livre', d)).not.toContain('🗓'); expect(whatsappDaArte('livre', d)).not.toContain('🗓')
    })
    it('tipo desconhecido = vazio', () => { expect(legendaDaArte('xx' as never, {})).toBe('') })
})

describe('arte livre', () => {
    const livre = tipoDaArte('livre')!
    it('existe, sem campos, e só guarda os 5 textos', () => {
        expect(livre.campos).toHaveLength(0)
        const d = lerDados(livre, { nome: 'não', _textos: { titulo: ' Olá ', subtitulo: '', outro: 'x' } })
        expect(d).toEqual({ _textos: { titulo: 'Olá' } })
        expect(tituloDaArte(livre, {})).toBe('Sem título'); expect(tituloDaArte(livre, d)).toBe('Olá')
    })
    it('os textos livres chegam aos 4 endereços; sem data não há selo nem data', () => {
        const e = enderecosDaArte(livre, { _textos: { titulo: 'Noite de Louvor', subtitulo: 'Todos convidados', textoLivre: 'Entrada livre', preletor: 'Ana' } }, receitaInicial(livre))
        for (const f of ['telao', 'post', 'story', 'youtube'] as const) {
            const u = decodeURIComponent(e[f].replace(/\+/g, ' '))
            expect(u).toContain('Noite de Louvor'); expect(u).not.toContain('Em breve'); expect(u).not.toContain('ADMVC'); expect(u).toContain('semData=1')
        }
        expect(e.telao).toContain('peca=capa')
    })
    it('com data, os endereços levam quando e hora e não levam semData', () => {
        const e = enderecosDaArte(livre, { _textos: { titulo: 'X', quandoTexto: 'Sábado, 14 dez · 19h30' } }, receitaInicial(livre))
        for (const f of ['post', 'story', 'youtube'] as const) { expect(e[f]).toContain('quando=S'); expect(e[f]).toContain('hora=19h30'); expect(e[f]).not.toContain('semData') }
        expect(e.telao).not.toContain('semData')
    })
    it('o estilo pedido muda só o estilo', () => {
        const r = { ...receitaInicial(livre), estilo: 'moldura' as const }
        expect(enderecoDaArte(livre, { _textos: { titulo: 'X' } }, r, 'post')).toContain('modelo=moldura')
    })
    it('limites respeitados', () => {
        const d = lerDados(livre, { _textos: { titulo: 't'.repeat(300), subtitulo: 's'.repeat(300), quandoTexto: 'q'.repeat(300), textoLivre: 'l'.repeat(300), preletor: 'p'.repeat(300) } })
        const f = textosFinais(livre, d)
        expect([f.titulo.length, f.subtitulo.length, f.quandoTexto.length, f.textoLivre.length, f.preletor.length].every((n, i) => n <= [60, 40, 40, 120, 60][i])).toBe(true)
    })
    it('uma arte antiga (congresso) passa a livre com os textos que tinha', () => {
        const antigo = tipo('congresso')
        const d = paraLivre(antigo, { nome: 'Mulheres de Fé', quando: '14 e 15 nov · 19h30', preletores: 'Ana', local: 'Sede', _textos: { subtitulo: 'Congresso 2026' } })
        expect(d._textos).toEqual({ titulo: 'Mulheres de Fé', subtitulo: 'Congresso 2026', quandoTexto: '14 e 15 nov · 19h30', textoLivre: 'Sede', preletor: 'Ana' })
        // o resultado, lido como livre, desenha o mesmo que o antigo
        expect(textosFinais(livre, d)).toEqual(textosFinais(antigo, { nome: 'Mulheres de Fé', quando: '14 e 15 nov · 19h30', preletores: 'Ana', local: 'Sede', _textos: { subtitulo: 'Congresso 2026' } }))
    })
})

describe('textos mudados à mão (dados._textos)', () => {
    const reuniao = { departamento: 'Casais', quando: 'Sáb, 14 dez', local: 'Sala 2', pauta: 'Natal' }
    it('o que se escreve manda sobre o do tipo e chega aos 4 endereços, ao título da lista e à legenda', () => {
        const dados = { ...reuniao, _textos: { titulo: 'Reunião de Casais' } }
        const t = tipo('reuniao')
        expect(textosAutomaticos(t, dados).titulo).toBe('Reunião')
        expect(textosFinais(t, dados)).toMatchObject({ titulo: 'Reunião de Casais', subtitulo: 'Casais' })
        const e = enderecosDaArte(t, dados, receitaInicial(t))
        for (const f of ['telao', 'post', 'story', 'youtube'] as const) expect(decodeURIComponent(e[f].replace(/\+/g, ' '))).toContain('Reunião de Casais')
        expect(tituloDaArte(t, dados)).toBe('Reunião de Casais')
        expect(legendaDaArte(t, dados)).toContain('Reunião de Casais')
        expect(whatsappDaArte(t, dados)).toContain('REUNIÃO DE CASAIS')
    })
    it('campo apagado volta ao automático', () => {
        const dados = { ...reuniao, _textos: { titulo: '   ', subtitulo: '' } }
        const lidos = lerDados(tipo('reuniao'), dados)
        expect(lidos._textos).toBeUndefined()
        expect(textosFinais(tipo('reuniao'), dados).titulo).toBe('Reunião')
        expect(tituloDaArte(tipo('reuniao'), dados)).toBe('Casais')
    })
    it('data, texto livre e preletor à mão também mandam', () => {
        const dados = { ...reuniao, _textos: { quandoTexto: 'Dom, 15 dez · 10h', textoLivre: 'Traz um prato', preletor: 'Pr. João' } }
        const f = textosFinais(tipo('reuniao'), dados)
        expect(f).toMatchObject({ quandoTexto: 'Dom, 15 dez · 10h', textoLivre: 'Traz um prato', preletor: 'Pr. João' })
        const l = legendaDaArte('reuniao', dados)
        expect(l).toContain('🗓 Dom, 15 dez · 10h'); expect(l).toContain('Traz um prato'); expect(l).toContain('Preletor: Pr. João')
    })
    it('lerDados limita e ignora chaves desconhecidas', () => {
        const d = lerDados(tipo('reuniao'), { _textos: { titulo: 'x'.repeat(200), subtitulo: 'y'.repeat(200), quandoTexto: 'z'.repeat(200), textoLivre: 'w'.repeat(500), preletor: 'p'.repeat(200), outro: 'não', tema: 'não' } })
        expect(Object.keys(d._textos!).sort()).toEqual(['preletor', 'quandoTexto', 'subtitulo', 'textoLivre', 'titulo'])
        expect(d._textos!.titulo!.length).toBeLessThanOrEqual(60); expect(d._textos!.subtitulo!.length).toBeLessThanOrEqual(40)
        expect(d._textos!.quandoTexto!.length).toBeLessThanOrEqual(40); expect(d._textos!.textoLivre!.length).toBeLessThanOrEqual(120); expect(d._textos!.preletor!.length).toBeLessThanOrEqual(60)
    })
    it('sem _textos nada muda', () => { expect(lerDados(tipo('aviso'), { titulo: 'a' })._textos).toBeUndefined() })
})

// Inscrições em eventos: texto da página, membro pelo telefone, código, WhatsApp e CSV.
import { describe, it, expect } from 'vitest'
import { lerDescricao, lerCampos, membroPeloTelefone, novoCodigo, inscricoesAbertas, conviteDivulgado, motivoConviteEscondido, linkWhatsApp, csvInscricoes, mensagemWhatsApp, lerRespostasCampos, respostaDoCampo } from '@/lib/inscricoes'

describe('lerDescricao', () => {
    it('títulos, listas e parágrafos (sem HTML)', () => {
        expect(lerDescricao('Olá\nirmãs!\n\n## Participação\n• 5 €\n• prato\nFim <b>x</b>')).toEqual([
            { tipo: 'paragrafo', texto: 'Olá irmãs!' },
            { tipo: 'titulo', texto: 'Participação' },
            { tipo: 'lista', itens: ['5 €', 'prato'] },
            { tipo: 'paragrafo', texto: 'Fim <b>x</b>' },
        ])
    })
})

describe('lerCampos', () => {
    it('só campos válidos', () => {
        expect(lerCampos([{ id: 'a', rotulo: 'A', tipo: 'aceite', obrigatorio: true }, { id: 1 }, 'x'])).toHaveLength(1)
        expect(lerCampos(null)).toEqual([])
    })
})

describe('membroPeloTelefone', () => {
    const membros = [
        { id: 5, phone_1: '912 345 678', phone_2: null, is_active: true, password: null },        // conta do censo
        { id: 2, phone_1: null, phone_2: '+351912345678', is_active: true, password: 'hash' },   // conta com senha
        { id: 9, phone_1: '913000000', phone_2: null, is_active: false, password: 'hash' },
    ]
    it('reconhece com ou sem indicativo e prefere a conta ativa com senha', () => {
        expect(membroPeloTelefone('00351 912 345 678', membros)?.id).toBe(2)
    })
    it('desconhecido = visitante', () => {
        expect(membroPeloTelefone('960000000', membros)).toBeNull()
    })
})

describe('novoCodigo', () => {
    it('5 caracteres sem 0/O/1/I/L', () => {
        const c = novoCodigo()
        expect(c).toMatch(/^[A-Z2-9]{5}$/)
        expect(c).not.toMatch(/[01OIL]/)
    })
})

describe('inscricoesAbertas', () => {
    const agora = new Date('2026-11-01T12:00:00Z')
    it('estado e prazo', () => {
        expect(inscricoesAbertas({ estado: 'ABERTO', inscricoes_ate: null }, agora)).toBe(true)
        expect(inscricoesAbertas({ estado: 'RASCUNHO', inscricoes_ate: null }, agora)).toBe(false)
        expect(inscricoesAbertas({ estado: 'ABERTO', inscricoes_ate: new Date('2026-10-31T00:00:00Z') }, agora)).toBe(false)
    })
})

describe('WhatsApp e CSV', () => {
    it('número português ganha o 351', () => {
        expect(linkWhatsApp('912 345 678', 'olá')).toBe('https://wa.me/351912345678?text=ol%C3%A1')
        expect(linkWhatsApp('+55 11 98765-4321', 'x')).toBe('https://wa.me/5511987654321?text=x')
    })
    it('mensagem lembra o pagamento enquanto não pagou', () => {
        const e = { titulo: 'Chá de Mulheres', inicio: new Date('2026-11-27T19:30:00Z'), preco_eur: 5, pagamento: 'MB WAY para o +351 965 039 027' }
        const m = mensagemWhatsApp({ nome: 'Ana Werly', codigo: 'K7QX2', estado: 'CONFIRMADA', pago: false }, e)
        expect(m).toContain('Olá Ana!')
        expect(m).toContain('confirmada')
        expect(m).toContain('referência K7QX2')
        expect(mensagemWhatsApp({ nome: 'Ana', codigo: 'K7QX2', estado: 'CONFIRMADA', pago: true }, e)).not.toContain('pagamento')
    })
    it('CSV com ; e aspas quando é preciso', () => {
        const csv = csvInscricoes([{ codigo: 'A', nome: 'Ana; Werly', telefone: '1', email: null, estado: 'PENDENTE', pago: false, membro: true, quer_contacto: false, criado_em: new Date('2026-10-14T10:00:00Z') }])
        expect(csv.startsWith('﻿Código;Nome')).toBe(true)
        expect(csv).toContain('A;"Ana; Werly";1;;PENDENTE;não;sim;não;')
    })
})

describe('conviteDivulgado', () => {
    // 15/11/2026 12:00 em Lisboa (inverno: = UTC)
    const agora = new Date('2026-11-15T12:00:00Z')
    it('visível e sem data: aparece', () => {
        expect(conviteDivulgado({ convite_visivel: true, divulgar_em: null }, agora)).toBe(true)
    })
    it('escondido nunca aparece, mesmo com a data já passada', () => {
        expect(conviteDivulgado({ convite_visivel: false, divulgar_em: null }, agora)).toBe(false)
        expect(conviteDivulgado({ convite_visivel: false, divulgar_em: new Date('2026-11-01T09:00:00Z') }, agora)).toBe(false)
    })
    it('com data: só a partir dela (hora de Lisboa)', () => {
        expect(conviteDivulgado({ convite_visivel: true, divulgar_em: new Date('2026-11-15T12:01:00Z') }, agora)).toBe(false)
        expect(conviteDivulgado({ convite_visivel: true, divulgar_em: new Date('2026-11-15T12:00:00Z') }, agora)).toBe(true)
        expect(conviteDivulgado({ convite_visivel: true, divulgar_em: new Date('2026-11-01T09:00:00Z') }, agora)).toBe(true)
    })
    it('no verão conta a hora de Lisboa (UTC+1), não a UTC', () => {
        const verao = new Date('2026-07-10T08:30:00Z') // 09:30 em Lisboa
        expect(conviteDivulgado({ convite_visivel: true, divulgar_em: new Date('2026-07-10T09:00:00Z') }, verao)).toBe(true)
        expect(conviteDivulgado({ convite_visivel: true, divulgar_em: new Date('2026-07-10T10:00:00Z') }, verao)).toBe(false)
    })
    it('o motivo para a organização', () => {
        expect(motivoConviteEscondido({ convite_visivel: true, divulgar_em: null }, agora)).toBeNull()
        expect(motivoConviteEscondido({ convite_visivel: false, divulgar_em: null }, agora)).toMatch(/escondido/)
        expect(motivoConviteEscondido({ convite_visivel: true, divulgar_em: new Date('2026-11-20T09:00:00Z') }, agora)).toMatch(/a partir de 20 de novembro, às 09:00/)
    })
})

describe('campos de texto curto', () => {
    const campos = lerCampos([
        { id: 'c1', rotulo: 'Aceito', tipo: 'aceite', obrigatorio: true },
        { id: 'c2', rotulo: 'Nome do cônjuge', tipo: 'texto', obrigatorio: true },
        { id: 'c3', rotulo: 'Notas', tipo: 'texto' },
        { id: 'x', rotulo: 'Estranho', tipo: 'outro' },
    ])
    const ler = (o: Record<string, string>) => (k: string) => o[k] ?? null
    it('lerCampos aceita texto e ignora tipos desconhecidos', () => expect(campos).toHaveLength(3))
    it('limpa espaços e grava com o id', () => {
        const r = lerRespostasCampos(campos, ler({ campo_c1: 'on', campo_c2: '  Teste   Dois ' }))
        expect(r).toEqual({ ok: true, respostas: { c1: true, c2: 'Teste Dois', c3: '' } })
    })
    it('obrigatório vazio falha', () => {
        const r = lerRespostasCampos(campos, ler({ campo_c1: 'on', campo_c2: '   ' }))
        expect(r.ok).toBe(false)
    })
    it('mais de 120 caracteres falha', () => {
        expect(lerRespostasCampos(campos, ler({ campo_c1: 'on', campo_c2: 'x'.repeat(121) })).ok).toBe(false)
    })
    it('respostaDoCampo e CSV com colunas extra', () => {
        const resp = { c1: true, c2: 'Teste Dois' }
        expect(respostaDoCampo(campos[1], resp)).toBe('Teste Dois')
        expect(respostaDoCampo(campos[0], resp)).toBe('sim')
        const csv = csvInscricoes([{ codigo: 'A', nome: 'N', telefone: '1', email: null, estado: 'PENDENTE', pago: false, membro: false, quer_contacto: false, criado_em: new Date(), respostas: resp }], campos)
        expect(csv).toContain('Nome do cônjuge')
        expect(csv).toContain('Teste Dois')
    })
})

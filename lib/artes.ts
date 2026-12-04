// Estúdio de artes (Mídia) — artes livres: os 5 textos que o motor das artes já desenha (título, subtítulo, quando, texto livre,
// preletor) escritos à mão em `dados._textos`. Os 9 tipos antigos ficam só para abrir artes já guardadas (`paraLivre`).
// Puro: sem base de dados, sem React.
import type { EstiloId } from '@/lib/divulgacao'
import { LIMITES_TEXTO, normalizarReceita, paramsDaPeca, paramsDaRede, receitaVazia, type Receita } from '@/lib/divulgacao-kit'

export type CampoArte = { id: string; rotulo: string; ajuda?: string; max: number; longo?: boolean }
/** Os campos de um tipo (texto simples). */
export type Campos = Record<string, string>
/** Os 5 textos da imagem escritos à mão: quando existem, mandam sobre os que o tipo monta. */
export type TextosEditados = Partial<TextosMontados>
/** Campos do tipo + `_textos` (os textos da imagem mudados à mão; guardados em `dados._textos`). */
export type DadosArte = Record<string, any> & { _textos?: TextosEditados }
/** Os textos que o motor das artes já sabe desenhar. */
export type TextosMontados = { titulo: string; subtitulo: string; quandoTexto: string; textoLivre: string; preletor: string }

export type TipoArteId = 'livre' | 'aniversario' | 'convite' | 'evento-rua' | 'curso' | 'aviso' | 'congresso' | 'reuniao' | 'formatura' | 'culto-especial'

export type TipoArte = {
    id: TipoArteId; nome: string; descricao: string
    campos: CampoArte[]
    estilo: EstiloId; paleta: string                       // sugestão ao criar (a Mídia pode mudar)
    montar: (d: Campos) => TextosMontados
}

/** Corta (sem partir a meio de uma palavra se der) e limpa espaços. */
export function cortar(texto: string | undefined, max: number): string {
    const t = (texto ?? '').replace(/\s+/g, ' ').trim()
    if (t.length <= max) return t
    const corte = t.slice(0, max)
    const i = corte.lastIndexOf(' ')
    return (i > max * 0.6 ? corte.slice(0, i) : corte).trim()
}
/** "a · b" só com o que está preenchido. */
export const juntar = (...partes: (string | undefined)[]): string => partes.map((p) => (p ?? '').trim()).filter(Boolean).join(' · ')

const L = LIMITES_TEXTO
const montado = (t: Partial<TextosMontados>): TextosMontados => ({
    titulo: cortar(t.titulo, L.titulo), subtitulo: cortar(t.subtitulo, L.subtitulo), quandoTexto: cortar(t.quandoTexto, L.quando),
    textoLivre: cortar(t.textoLivre, L.livre), preletor: cortar(t.preletor, 60),
})

export const TIPOS_ARTE: TipoArte[] = [
    {
        id: 'aniversario', nome: 'Aniversário', descricao: 'Parabéns a quem faz anos', estilo: 'pastel', paleta: 'pessego',
        campos: [
            { id: 'nome', rotulo: 'Nome de quem faz anos', max: 40 },
            { id: 'quando', rotulo: 'Quando', ajuda: 'Ex.: Sábado, 14 dez', max: 40 },
            { id: 'mensagem', rotulo: 'Mensagem', ajuda: 'Uma frase curta de carinho (opcional).', max: 120, longo: true },
        ],
        montar: (d) => montado({ titulo: 'Feliz aniversário', subtitulo: d.nome, quandoTexto: d.quando, textoLivre: d.mensagem }),
    },
    {
        id: 'convite', nome: 'Convite', descricao: 'Convite para um encontro', estilo: 'editorial', paleta: 'bordo-ambar',
        campos: [
            { id: 'para', rotulo: 'O convite é para…', ajuda: 'Ex.: Jantar de casais', max: 60 },
            { id: 'quando', rotulo: 'Quando', ajuda: 'Ex.: Sábado, 14 dez · 19h30', max: 40 },
            { id: 'onde', rotulo: 'Onde', max: 55 },
            { id: 'confirmar', rotulo: 'Confirmar até', ajuda: 'Ex.: confirmar até dia 10', max: 55 },
        ],
        montar: (d) => montado({ titulo: d.para, subtitulo: 'Convite', quandoTexto: d.quando, textoLivre: juntar(d.onde, d.confirmar) }),
    },
    {
        id: 'evento-rua', nome: 'Evento de rua', descricao: 'Ação fora do templo', estilo: 'faixas', paleta: 'colorido',
        campos: [
            { id: 'nome', rotulo: 'Nome do evento', max: 60 },
            { id: 'quando', rotulo: 'Quando', ajuda: 'Ex.: Sábado, 14 dez · 15h00', max: 40 },
            { id: 'local', rotulo: 'Local', ajuda: 'Sítio e, se ajudar, a morada.', max: 120, longo: true },
        ],
        montar: (d) => montado({ titulo: d.nome, subtitulo: 'Evento de rua', quandoTexto: d.quando, textoLivre: d.local }),
    },
    {
        id: 'curso', nome: 'Curso', descricao: 'Aulas e formações', estilo: 'moldura', paleta: 'formacao',
        campos: [
            { id: 'nome', rotulo: 'Nome do curso', max: 60 },
            { id: 'quando', rotulo: 'Início', ajuda: 'Ex.: Começa 12 jan · 20h00', max: 40 },
            { id: 'horario', rotulo: 'Horário e número de aulas', ajuda: 'Ex.: Quartas, 8 aulas', max: 60 },
            { id: 'inscricoes', rotulo: 'Inscrições', ajuda: 'Ex.: até 8 jan, na secretaria', max: 55 },
        ],
        montar: (d) => montado({ titulo: d.nome, subtitulo: 'Curso', quandoTexto: d.quando, textoLivre: juntar(d.horario, d.inscricoes) }),
    },
    {
        id: 'aviso', nome: 'Aviso', descricao: 'Um comunicado à igreja', estilo: 'manchas', paleta: 'azul-branco',
        campos: [
            { id: 'titulo', rotulo: 'Título do aviso', max: 60 },
            { id: 'texto', rotulo: 'Texto', ajuda: 'Curto: cabe melhor na imagem.', max: 120, longo: true },
            { id: 'quando', rotulo: 'Quando (opcional)', max: 40 },
        ],
        montar: (d) => montado({ titulo: d.titulo, subtitulo: 'Aviso', quandoTexto: d.quando, textoLivre: d.texto }),
    },
    {
        id: 'congresso', nome: 'Congresso', descricao: 'Vários dias, vários preletores', estilo: 'horizonte', paleta: 'mulheres',
        campos: [
            { id: 'nome', rotulo: 'Tema do congresso', max: 60 },
            { id: 'quando', rotulo: 'Quando', ajuda: 'Vários dias: 14 e 15 nov · 19h30', max: 40 },
            { id: 'preletores', rotulo: 'Preletores', ajuda: 'Ex.: Pra. Ana e Pr. João', max: 60 },
            { id: 'local', rotulo: 'Local', max: 120, longo: true },
        ],
        montar: (d) => montado({ titulo: d.nome, subtitulo: 'Congresso', quandoTexto: d.quando, textoLivre: d.local, preletor: d.preletores }),
    },
    {
        id: 'reuniao', nome: 'Reunião de departamento', descricao: 'Reunião da equipa ou do grupo', estilo: 'moldura', paleta: 'petroleo',
        campos: [
            { id: 'departamento', rotulo: 'Departamento', ajuda: 'Ex.: Louvor, Mídia, Jovens', max: 40 },
            { id: 'quando', rotulo: 'Quando', ajuda: 'Ex.: Domingo, 15 dez · 12h30', max: 40 },
            { id: 'local', rotulo: 'Local', max: 55 },
            { id: 'pauta', rotulo: 'Pauta', ajuda: 'Os pontos principais, em poucas palavras.', max: 120, longo: true },
        ],
        montar: (d) => montado({ titulo: 'Reunião', subtitulo: d.departamento, quandoTexto: d.quando, textoLivre: juntar(d.local, d.pauta) }),
    },
    {
        id: 'formatura', nome: 'Formatura', descricao: 'Conclusão de um curso', estilo: 'editorial', paleta: 'verde-dourado',
        campos: [
            { id: 'curso', rotulo: 'Curso', max: 40 },
            { id: 'quando', rotulo: 'Quando', ajuda: 'Ex.: Domingo, 15 dez · 10h00', max: 40 },
            { id: 'formandos', rotulo: 'Formandos', ajuda: 'Os nomes, separados por vírgulas.', max: 120, longo: true },
        ],
        montar: (d) => montado({ titulo: 'Formatura', subtitulo: d.curso, quandoTexto: d.quando, textoLivre: d.formandos }),
    },
    {
        id: 'culto-especial', nome: 'Culto especial', descricao: 'Um culto fora do normal', estilo: 'manchas', paleta: 'preto-laranja',
        campos: [
            { id: 'nome', rotulo: 'Tema do culto', max: 60 },
            { id: 'quando', rotulo: 'Quando', ajuda: 'Ex.: Domingo, 15 dez · 10h00', max: 40 },
            { id: 'preletor', rotulo: 'Preletor', max: 60 },
        ],
        montar: (d) => montado({ titulo: d.nome, subtitulo: 'Culto especial', quandoTexto: d.quando, preletor: d.preletor }),
    },
]

/** A arte livre: sem campos de tipo, só os 5 textos escritos à mão (`dados._textos`). É o que o Estúdio cria agora. */
export const TIPO_LIVRE: TipoArte = {
    id: 'livre', nome: 'Arte livre', descricao: 'Texto livre', campos: [], estilo: 'manchas', paleta: 'preto-laranja',
    montar: () => montado({}),
}

/** Os 9 tipos antigos só servem para abrir artes já guardadas (ver `paraLivre`); o resto é arte livre. */
export const tipoDaArte = (id: unknown): TipoArte | null => (id === 'livre' ? TIPO_LIVRE : TIPOS_ARTE.find((t) => t.id === id) ?? null)

/** Uma arte de um tipo antigo vira livre: os textos finais passam a ser os 5 textos escritos à mão. */
export function paraLivre(tipo: TipoArte, dados: unknown): DadosArte {
    const f = textosFinais(tipo, lerDados(tipo, dados))
    return lerDados(TIPO_LIVRE, { _textos: f })
}

/** Lê os campos de um tipo vindos do browser ou da base: só os campos do tipo, em texto, limpos e cortados. */
export const CHAVES_TEXTO = ['titulo', 'subtitulo', 'quandoTexto', 'textoLivre', 'preletor'] as const satisfies readonly (keyof TextosMontados)[]
export const LIMITES_TEXTOS_ARTE: Record<(typeof CHAVES_TEXTO)[number], number> = { titulo: L.titulo, subtitulo: L.subtitulo, quandoTexto: L.quando, textoLivre: L.livre, preletor: 60 }
/** Os textos da imagem: título, subtítulo, data e hora, texto livre, preletor (para o editor). */
export const ROTULOS_TEXTO: Record<(typeof CHAVES_TEXTO)[number], string> = { titulo: 'Título', subtitulo: 'Subtítulo', quandoTexto: 'Data e hora', textoLivre: 'Texto livre', preletor: 'Preletor' }

// eslint-disable-next-line no-control-regex
const SEM_CONTROLO = /[\u0000-\u0008\u000b-\u001f\u007f]/g

/** Lê os campos de um tipo (e os textos mudados à mão) vindos do browser ou da base: só o que é do tipo, em texto, limpo e cortado. */
export function lerDados(tipo: TipoArte, x: unknown): DadosArte {
    const o = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>
    const saida: DadosArte = {}
    for (const c of tipo.campos) {
        const v = typeof o[c.id] === 'string' ? (o[c.id] as string) : ''
        const limpo = v.replace(SEM_CONTROLO, '')
        saida[c.id] = c.longo ? limpo.replace(/[ \t]+/g, ' ').trim().slice(0, c.max) : limpo.replace(/\s+/g, ' ').trim().slice(0, c.max)
    }
    const t = (o._textos && typeof o._textos === 'object' ? o._textos : {}) as Record<string, unknown>
    const editados: TextosEditados = {}
    for (const k of CHAVES_TEXTO) {
        const v = typeof t[k] === 'string' ? cortar((t[k] as string).replace(SEM_CONTROLO, ''), LIMITES_TEXTOS_ARTE[k]) : ''
        if (v) editados[k] = v
    }
    if (Object.keys(editados).length) saida._textos = editados
    return saida
}

/** Só os campos do tipo (sem `_textos`), para `montar`. */
export function camposDe(tipo: TipoArte, dados: DadosArte): Campos {
    return Object.fromEntries(tipo.campos.map((c) => [c.id, typeof dados[c.id] === 'string' ? (dados[c.id] as string) : ''])) as Campos
}

/** Os 5 textos que o tipo monta sozinho a partir dos campos (a sugestão). */
export function textosAutomaticos(tipo: TipoArte, dados: DadosArte): TextosMontados {
    return tipo.montar(camposDe(tipo, lerDados(tipo, dados)))
}

/** Os 5 textos finais da imagem: o que foi escrito à mão manda; o resto vem do tipo. */
export function textosFinais(tipo: TipoArte, dados: DadosArte): TextosMontados {
    const d = lerDados(tipo, dados)
    const auto = tipo.montar(camposDe(tipo, d))
    const m = d._textos ?? {}
    return montado({ titulo: m.titulo || auto.titulo, subtitulo: m.subtitulo || auto.subtitulo, quandoTexto: m.quandoTexto || auto.quandoTexto, textoLivre: m.textoLivre || auto.textoLivre, preletor: m.preletor || auto.preletor })
}

/** O título da arte na lista: o 1.º campo preenchido (ou o nome do tipo). */
export function tituloDaArte(tipo: TipoArte, dados: DadosArte): string {
    const d = lerDados(tipo, dados)
    return cortar(d._textos?.titulo || (tipo.campos[0] ? d[tipo.campos[0].id] : ''), 80) || (tipo.id === 'livre' ? 'Sem título' : tipo.nome)
}

/** A receita de uma arte nova: a vazia com o estilo e as cores sugeridos para o tipo. */
export function receitaInicial(tipo: TipoArte): Receita {
    return normalizarReceita({ ...receitaVazia(), estilo: tipo.estilo, paleta: tipo.paleta, redes: ['post', 'story', 'youtube'] })
}

/** A receita pronta a desenhar: a guardada com os textos do tipo por cima (o "quando" vazio fica vazio: a imagem sai sem data, nunca a de hoje). */
export function receitaDaArte(tipo: TipoArte, dados: DadosArte, receita: unknown): Receita {
    const r = normalizarReceita(receita)
    const t = textosFinais(tipo, dados)
    return { ...r, titulo: t.titulo, subtitulo: t.subtitulo, quandoTexto: t.quandoTexto, textoLivre: t.textoLivre, preletor: t.preletor, afinar: {} }
}

export const FORMATOS_ARTE = [
    { id: 'telao', nome: 'Telão', proporcao: '16 / 9', ficheiro: 'telao' },
    { id: 'post', nome: 'Post', proporcao: '4 / 5', ficheiro: 'post' },
    { id: 'story', nome: 'Story', proporcao: '9 / 16', ficheiro: 'story' },
    { id: 'youtube', nome: 'Capa YouTube', proporcao: '16 / 9', ficheiro: 'capa-youtube' },
] as const
export type FormatoArte = (typeof FORMATOS_ARTE)[number]['id']

/** O endereço de uma só imagem (para a galeria de modelos e a pré-visualização grande). */
export function enderecoDaArte(tipo: TipoArte, dados: DadosArte, receita: unknown, formato: FormatoArte, data: Date = new Date()): string {
    return enderecosDaArte(tipo, dados, receita, data)[formato]
}

/** Os endereços das 4 imagens (sem &previa nem &download). `data` = a do evento ligado ou hoje. */
export function enderecosDaArte(tipo: TipoArte, dados: DadosArte, receita: unknown, data: Date = new Date()): Record<FormatoArte, string> {
    const r = receitaDaArte(tipo, dados, receita)
    const t = textosFinais(tipo, dados)
    // as horas das artes são "escritas" em UTC: hoje, com a hora do dia certa em Lisboa
    const ev = { nome: t.titulo || tipo.nome, data }
    const dia = data.toISOString().slice(0, 10)
    const base = '/api/divulgacao/imagem?'
    const op = { semData: !t.quandoTexto }   // sem data escrita: as imagens não desenham data nem hora (nem a de hoje)
    return {
        telao: base + paramsDaPeca(r, 'capa', dia, ev, op).toString(),
        post: base + paramsDaRede(r, 'post', ev, op).toString(),
        story: base + paramsDaRede(r, 'story', ev, op).toString(),
        youtube: base + paramsDaRede(r, 'youtube', ev, op).toString(),
    }
}

// ---- legenda das redes e mensagem de WhatsApp (pt-PT, tom acolhedor; só o que a Mídia escreveu na arte) ------------------------------

const resolver = (tipo: TipoArte | TipoArteId): TipoArte | null => (typeof tipo === 'string' ? tipoDaArte(tipo) : tipo)

/** Legenda para o Instagram/Facebook, a partir dos 5 textos da arte. */
export function legendaDaArte(tipo: TipoArte | TipoArteId, dados: DadosArte): string {
    const t = resolver(tipo)
    if (!t) return ''
    const f = textosFinais(t, dados)
    return [
        `${f.titulo || 'Há novidades na ADMVC!'} 🙏`,
        f.subtitulo,
        f.textoLivre,
        [f.quandoTexto ? `🗓 ${f.quandoTexto}` : '', f.preletor ? `🎙 Preletor: ${f.preletor}` : '', '📍 ADMVC, Figueira da Foz'].filter(Boolean).join('\n'),
        'Marca aqui aquele amigo que vai gostar e partilha nos teus stories! 💛',
        '#ADMVC #FigueiraDaFoz #IgrejaEmPortugal #Fé #Jesus',
    ].filter(Boolean).join('\n\n')
}

/** Mensagem de WhatsApp: curta, com *negrito* no principal. */
export function whatsappDaArte(tipo: TipoArte | TipoArteId, dados: DadosArte): string {
    const t = resolver(tipo)
    if (!t) return ''
    const f = textosFinais(t, dados)
    return [
        `🙏 *${(f.titulo || 'Há novidades na ADMVC!').toUpperCase()}* 🙏`,
        f.subtitulo,
        [f.quandoTexto ? `🗓 *${f.quandoTexto}*` : '', f.preletor ? `🎙 Preletor: *${f.preletor}*` : ''].filter(Boolean).join('\n'),
        f.textoLivre,
        '👉 *Traz um amigo!* Reencaminha esta mensagem.',
        'Esperamos por ti! 💛\n_ADMVC_',
    ].filter(Boolean).join('\n\n')
}

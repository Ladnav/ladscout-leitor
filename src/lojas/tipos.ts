import { z } from "zod";

/** Selos que a loja põe no produto. */
export const SELOS = ["relampago", "brinde", "openbox", "prevenda", "fretegratis"] as const;
export type Selo = (typeof SELOS)[number];

/**
 * Promoção informada pela loja. Chaves curtas porque vai igual para o banco (produtos.promocao)
 * e para a vitrine.
 */
export const promocaoSchema = z.object({
  /** Nome da campanha, ex.: "Ofertas KaBuM". */
  n: z.string().max(100).nullable(),
  /** Fim da campanha (segundos Unix), quando a loja informa. */
  ate: z.number().int().nullable(),
  /** Preço no Pix só para assinantes (Prime do KaBuM), em centavos. O preço principal é o de todos. */
  pp: z.number().int().positive().nullable(),
  s: z.array(z.enum(SELOS)).max(SELOS.length),
  /** Tamanhos à venda no preço principal (tênis): desconto que só vale no 34 precisa dizer isso. */
  t: z.array(z.string().min(1).max(12)).max(60).optional(),
});
export type Promocao = z.infer<typeof promocaoSchema>;

/** Texto que vai para o banco; null quando não há nada a guardar. */
export function promocaoParaBanco(p: Promocao | null | undefined): string | null {
  if (!p || (p.n == null && p.pp == null && p.s.length === 0 && !p.t?.length)) return null;
  return JSON.stringify({ n: p.n, ate: p.ate, pp: p.pp, s: [...p.s].sort(), ...(p.t?.length ? { t: p.t } : {}) });
}

/** Um produto lido da página de uma loja, já normalizado. Valores em centavos. */
export const produtoColetadoSchema = z.object({
  loja: z.string().min(1).max(40),
  idExterno: z.string().min(1).max(100),
  nome: z.string().min(1).max(500),
  url: z.url().max(1000),
  imagem: z.string().max(1000).nullable(),
  categoria: z.string().max(300).nullable(),
  marca: z.string().max(200).nullable(),
  ean: z.string().max(30).nullable(),
  vendedor: z.string().max(200).nullable(),
  nota: z.number().min(0).max(5).nullable(),
  avaliacoes: z.number().int().min(0).nullable(),
  /** Preço cheio (cartão / parcelado). */
  preco: z.number().int().positive(),
  /** Preço à vista / Pix. */
  precoPix: z.number().int().positive(),
  emEstoque: z.boolean(),
  /** Promoção e selos que a própria loja informa. Só informativo: não muda preço nem oferta. */
  promocao: promocaoSchema.nullable().default(null),
});
export type ProdutoColetado = z.input<typeof produtoColetadoSchema>;

export interface PaginaColetada {
  produtos: ProdutoColetado[];
  paginaAtual: number;
  totalPaginas: number;
  /** Códigos que a loja mostra sem preço porque esgotaram (a VTEX manda preço 0). */
  semPreco?: string[];
}

/** Converte reais (número com casas decimais) para centavos inteiros. */
export function centavos(reais: number): number {
  return Math.round(reais * 100);
}

import { z } from "zod";
import { centavos, type PaginaColetada, type ProdutoColetado, type Promocao, type Selo } from "./tipos";

export const LOJA_KABUM = "kabum";
const BASE = "https://www.kabum.com.br";
export const TAMANHO_PAGINA = 100;

/** URL de uma página de categoria, ex.: caminho "hardware/placa-de-video-vga". */
export function urlCategoriaKabum(caminho: string, pagina: number): string {
  const limpo = caminho.replace(/^\/+|\/+$/g, "");
  return `${BASE}/${limpo}?page_number=${pagina}&page_size=${TAMANHO_PAGINA}`;
}

// Só validamos os campos que usamos; o resto do JSON do KaBuM é ignorado.
const ofertaSchema = z.object({
  name: z.string().nullish(),
  isPrimeExclusive: z.boolean().nullish(),
  price: z.number(),
  priceWithDiscount: z.number(),
  startsAt: z.number().nullish(),
  endsAt: z.number().nullish(),
}).nullish();

const itemSchema = z.object({
  code: z.number(),
  name: z.string(),
  friendlyName: z.string(),
  sellerName: z.string().nullish(),
  category: z.string().nullish(),
  manufacturer: z.object({ name: z.string().nullish() }).nullish(),
  image: z.string().nullish(),
  price: z.number(),
  priceWithDiscount: z.number(),
  available: z.boolean().nullish(),
  quantity: z.number().nullish(),
  averageRating: z.number().nullish(),
  ratingCount: z.number().nullish(),
  offer: ofertaSchema,
  flags: z.object({
    isFlash: z.boolean().nullish(),
    hasGift: z.boolean().nullish(),
    isOpenbox: z.boolean().nullish(),
    isPreOrder: z.boolean().nullish(),
    isFreeShipping: z.boolean().nullish(),
  }).nullish(),
});

const dadosSchema = z.object({
  catalogServer: z.object({
    pagination: z.object({ current: z.number(), total: z.number() }),
    data: z.array(z.unknown()),
  }),
});

export class ErroColeta extends Error {}

/** Extrai os produtos do JSON `__NEXT_DATA__` que o KaBuM coloca na página. */
export function lerPaginaKabum(html: string, agoraSeg: number): PaginaColetada {
  const m = html.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/);
  if (!m?.[1]) throw new ErroColeta("KaBuM: __NEXT_DATA__ não encontrado (página mudou ou bloqueio)");

  const next = JSON.parse(m[1]) as { props?: { pageProps?: { data?: unknown } } };
  let data = next.props?.pageProps?.data;
  if (typeof data === "string") data = JSON.parse(data);
  const dados = dadosSchema.parse(data);

  const produtos: ProdutoColetado[] = [];
  for (const bruto of dados.catalogServer.data) {
    const r = itemSchema.safeParse(bruto);
    if (!r.success) continue; // item estranho: pula sem derrubar a página inteira
    produtos.push(normalizar(r.data, agoraSeg));
  }

  return {
    produtos,
    paginaAtual: dados.catalogServer.pagination.current,
    totalPaginas: dados.catalogServer.pagination.total,
  };
}

function normalizar(item: z.infer<typeof itemSchema>, agoraSeg: number): ProdutoColetado {
  // Oferta ativa substitui o preço normal, menos a exclusiva para assinantes Prime:
  // essa não vale para todo mundo, então fica só como informação (promocao.pp).
  const o = item.offer;
  const ofertaAtiva = !!o && (o.startsAt ?? 0) <= agoraSeg && agoraSeg <= (o.endsAt ?? Infinity);
  const soPrime = ofertaAtiva && o?.isPrimeExclusive === true;
  const usaOferta = ofertaAtiva && !soPrime;
  const preco = usaOferta ? o!.price : item.price;
  const precoPix = usaOferta ? o!.priceWithDiscount : item.priceWithDiscount;

  return {
    loja: LOJA_KABUM,
    idExterno: String(item.code),
    nome: item.name,
    url: `${BASE}/produto/${item.code}/${item.friendlyName}`,
    imagem: item.image ?? null,
    categoria: item.category ?? null,
    marca: item.manufacturer?.name ?? null,
    ean: null, // a listagem não traz EAN; dá para buscar na página do produto depois
    vendedor: item.sellerName ?? null,
    nota: item.ratingCount ? (item.averageRating ?? null) : null,
    avaliacoes: item.ratingCount ?? null,
    preco: centavos(preco),
    precoPix: centavos(Math.min(precoPix, preco)),
    // "quantity" vem 0 em produto à venda (vendedor parceiro não informa, e às vezes nem o KaBuM).
    // A listagem só mostra o que está disponível; vale o "available".
    emEstoque: item.available ?? false,
    promocao: promocaoKabum(item, ofertaAtiva ? o : null, soPrime),
  };
}

function promocaoKabum(
  item: z.infer<typeof itemSchema>, oferta: z.infer<typeof ofertaSchema>, soPrime: boolean,
): Promocao {
  const f = item.flags ?? {};
  const s: Selo[] = [];
  if (f.isFlash) s.push("relampago");
  if (f.hasGift) s.push("brinde");
  if (f.isOpenbox) s.push("openbox");
  if (f.isPreOrder) s.push("prevenda");
  if (f.isFreeShipping) s.push("fretegratis");
  return {
    n: oferta?.name ? nomeDaCampanha(oferta.name) : null,
    ate: oferta?.endsAt ?? null,
    pp: soPrime && oferta ? centavos(Math.min(oferta.priceWithDiscount, oferta.price)) : null,
    s,
  };
}

/** "OFERTAS KABUM" -> "Ofertas KaBuM" (o KaBuM manda o nome em maiúsculas). */
export function nomeDaCampanha(nome: string): string {
  let t = nome.trim().replace(/\s+/g, " ");
  if (t === t.toUpperCase()) t = t.charAt(0) + t.slice(1).toLowerCase();
  return t.replace(/kabum!?/gi, "KaBuM").slice(0, 100);
}

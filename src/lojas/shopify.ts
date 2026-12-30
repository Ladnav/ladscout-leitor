/**
 * Lojas canadenses na plataforma Shopify. Cartas: 401 Games, Face to Face Games, GameZilla, Hairy Tarantula,
 * Hobbiesville e Deck Out Gaming.
 * Games: Video Games Plus.
 *
 * O catálogo público de cada seção sai em JSON (/collections/<seção>/products.json). O robots.txt das sete, conferido em
 * 29/12/2026, libera as seções e só proíbe ordenação e filtros combinados. Preço em dólar canadense, sem imposto.
 * Nas de cartas, só a seção de lacrados de cada jogo é lida; mesmo nela aparecem acessórios, que saem pelo nome.
 */
import { z } from "zod";
import { centavos, type PaginaColetada, type ProdutoColetado } from "./tipos";

export const LOJAS_SHOPIFY: Record<string, string> = {
  games401: "https://store.401games.ca",
  facetoface: "https://facetofacegames.com",
  gamezilla: "https://gamezilla.ca",
  hairyt: "https://hairyt.com",
  hobbiesville: "https://hobbiesville.com",
  deckout: "https://deckoutgaming.ca",
  vgplus: "https://videogamesplus.ca",
};

/** Lojas em que o filtro de cartas lacradas não vale. */
const SEM_FILTRO = new Set(["vgplus"]);

/** Produtos por página. Cada um pode ter várias versões; o coletor divide o envio. */
const POR_PAGINA = 200;

/** country=CA: sem isso, a Deck Out e a Hobbiesville respondem em dólar americano para quem está fora do Canadá (visto em 30/12/2026). */
export function urlSecaoShopify(loja: string, secao: string, pagina: number): string {
  return `${LOJAS_SHOPIFY[loja]}/collections/${secao}/products.json?limit=${POR_PAGINA}&page=${pagina}&country=CA`;
}

/** A loja diz a moeda da resposta num cookie. Outra moeda vira queda falsa de quase 30%: melhor não ler. */
export function conferirMoeda(loja: string, cabecalhos: Headers): void {
  const moeda = cabecalhos.get("set-cookie")?.match(/\bcart_currency=([A-Z]{3})/)?.[1];
  if (moeda && moeda !== "CAD") throw new Error(`${loja} respondeu em ${moeda}, não em dólar canadense`);
}

const respostaSchema = z.object({
  products: z.array(z.object({
    title: z.string(),
    handle: z.string(),
    vendor: z.string().nullish(),
    product_type: z.string().nullish(),
    images: z.array(z.object({ src: z.string() })).default([]),
    variants: z.array(z.object({ id: z.number(), title: z.string(), price: z.string(), available: z.boolean().default(false) })),
  })),
});

/** Acessório, brinde, carta solta ou embalagem vazia no meio dos lacrados. */
const NAO_E_LACRADO =
  /\b(sleeves?|toploaders?|playmats?|play mat|binders?|portfolio|protectors?|acrylic|deck ?box(es)?|card display|supplies only|promo pack|bulk|empty|opened|code cards?|sound loader|plush|yu-?gi-?oh|single card|psa|bgs|cgc)\b/i;

export const ehLacradoCanadense = (nome: string) => !NAO_E_LACRADO.test(nome);

export function lerPaginaShopify(loja: string, corpo: string, pagina: number): PaginaColetada {
  const { products } = respostaSchema.parse(JSON.parse(corpo));
  if (pagina === 1 && products.length === 0) throw new Error(`seção vazia ${loja}: conferir se mudou de endereço`);
  const produtos = products.filter((p) => SEM_FILTRO.has(loja) || ehLacradoCanadense(p.title)).flatMap((p) => p.variants.flatMap((v): ProdutoColetado[] => {
    const preco = centavos(Number(v.price));
    if (!(preco > 0)) return [];
    // Cada versão (idioma, caixa ou pacote) é um anúncio: juntar daria queda falsa quando a mais cara esgota.
    const unica = p.variants.length === 1;
    const nome = (unica ? p.title : `${p.title} (${v.title})`).replace(/\s+/g, " ").trim();
    return [{
      loja, idExterno: String(v.id), nome: nome.slice(0, 500),
      url: `${LOJAS_SHOPIFY[loja]}/products/${encodeURIComponent(p.handle)}${unica ? "" : `?variant=${v.id}`}`,
      imagem: p.images[0]?.src ?? null, categoria: p.product_type || null, marca: p.vendor || null, ean: null, vendedor: null,
      nota: null, avaliacoes: null, preco, precoPix: preco, emEstoque: v.available,
      promocao: /pre-?order/i.test(p.title) ? { n: null, ate: null, pp: null, s: ["prevenda"] } : null,
    }];
  }));
  // A loja não diz o total e às vezes manda página incompleta: segue até vir uma vazia.
  return { produtos, paginaAtual: pagina, totalPaginas: products.length ? pagina + 1 : pagina };
}

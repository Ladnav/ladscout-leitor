/**
 * Akko: a loja oficial da marca (en.akkogear.com), com teclados e mouses que quase nenhuma loja canadense aberta à leitura vende.
 * É WooCommerce e o catálogo público sai em JSON. robots.txt conferido em 30/12/2026: só proíbe /wp-admin/.
 *
 * O preço vem em dólar canadense pela própria loja (`wmc-currency=CAD`), que usa um câmbio fixo dela (1,40 na conferência).
 * Lê só o que está à venda; o que some da lista é marcado como sem estoque no fim da coleta (`confereAusentes`).
 */
import { z } from "zod";
import { textoDoHtml } from "./texto";
import type { PaginaColetada, ProdutoColetado } from "./tipos";

export const LOJA_AKKO = "akko";
export const PAUSA_AKKO_MS = 3000;
const POR_PAGINA = 100;

/** `caminho` é o número da categoria na loja. `_fields` corta a resposta de 11 MB para o que usamos. */
export const urlCategoriaAkko = (caminho: string, pagina: number) =>
  `https://en.akkogear.com/wp-json/wc/store/v1/products?category=${caminho}&stock_status=instock&per_page=${POR_PAGINA}&page=${pagina}` +
  "&wmc-currency=CAD&_fields=id,name,permalink,prices,is_in_stock,images";

const respostaSchema = z.array(z.object({
  id: z.number(),
  name: z.string(),
  permalink: z.string().startsWith("https://en.akkogear.com/"),
  is_in_stock: z.boolean(),
  prices: z.object({
    price: z.string(),
    currency_code: z.string(),
    currency_minor_unit: z.literal(2),
    price_range: z.object({ min_amount: z.string(), max_amount: z.string() }).nullish(),
  }),
  images: z.array(z.object({ src: z.string() })).default([]),
}));

export function lerPaginaAkko(corpo: string, pagina: number, totalPaginas: number): PaginaColetada {
  const itens = respostaSchema.parse(JSON.parse(corpo));
  if (pagina === 1 && itens.length === 0) throw new Error("seção vazia na Akko: conferir se mudou de número");
  const produtos = itens.flatMap((x): ProdutoColetado[] => {
    // Se a loja ignorar o pedido de moeda, o preço viria em dólar americano e pareceria uma queda de 29%.
    if (x.prices.currency_code !== "CAD") throw new Error(`a Akko mandou o preço em ${x.prices.currency_code}, não em CAD`);
    const preco = Number(x.prices.price);
    if (!(preco > 0)) return [];
    const nome = textoDoHtml(x.name);
    const link = new URL(x.permalink);
    link.searchParams.set("wmc-currency", "CAD");
    return [{
      loja: LOJA_AKKO, idExterno: String(x.id),
      // O preço é o da versão mais barata (o switch, em geral); o nome avisa quando as outras custam mais.
      nome: `${/akko|monsgeek/i.test(nome) ? "" : "Akko "}${nome}${x.prices.price_range ? " (versão mais barata)" : ""}`.slice(0, 500),
      url: link.href, imagem: x.images[0]?.src ?? null, categoria: null, marca: "Akko", ean: null, vendedor: null,
      nota: null, avaliacoes: null, preco, precoPix: preco, emEstoque: x.is_in_stock, promocao: null,
    }];
  });
  return { produtos, paginaAtual: pagina, totalPaginas: Math.max(1, totalPaginas) };
}

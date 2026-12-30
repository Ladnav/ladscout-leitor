/**
 * CDW Canadá: notebooks, monitores, peças e periféricos. robots.txt conferido em 29/12/2026: libera as categorias e proíbe
 * /search/, que não usamos. Lê só o que está em estoque (instock=1, o filtro da loja), do mais barato ao mais caro: na ordem
 * padrão, "mais relevantes", um produto pode trocar de página no meio da leitura. O que some da lista é marcado como sem
 * estoque no fim da coleta (`confereAusentes`). Vale o preço anunciado ("Advertised Price"), em dólar canadense, sem imposto.
 */
import { textoDoHtml } from "./texto";
import { centavos, type PaginaColetada, type ProdutoColetado } from "./tipos";

export const LOJA_CDW = "cdw";
/** A loja não pede pausa; esta é nossa, porque cada página dela é pesada. */
export const PAUSA_CDW_MS = 2000;
const SITE = "https://www.cdw.ca";
const POR_PAGINA = 72;

/** O caminho leva o código da categoria: "computers/laptops-2-in-1s/?w=CB". Sem ele, a loja devolve uma busca geral. */
export const urlCategoriaCdw = (caminho: string, pagina: number) =>
  `${SITE}/category/${caminho}&instock=1&SortBy=PriceAsc&maxrecords=${POR_PAGINA}${pagina > 1 ? `&pcurrent=${pagina}` : ""}`;

const numero = (s: string) => Number(s.replace(/,/g, ""));

export function lerPaginaCdw(corpo: string, pagina: number): PaginaColetada {
  const faixa = corpo.match(/search-scope-pagination-range"[^>]*>\s*<strong>([\d,]+) - ([\d,]+)<\/strong>\s*of ([\d,]+)/);
  if (!faixa) throw new Error("a página da CDW mudou de formato");
  const [de, ate, total] = faixa.slice(1).map(numero) as [number, number, number];
  const blocos = corpo.split('<div class="search-result coupon-check"').slice(1);
  // Página incompleta faria produto à venda parecer esgotado: melhor falhar e tentar na próxima coleta.
  if (blocos.length !== ate - de + 1) throw new Error(`a CDW mandou ${blocos.length} produtos onde diz ter ${ate - de + 1}`);
  if (de !== (pagina - 1) * POR_PAGINA + 1) throw new Error(`a CDW mandou outra página no lugar da ${pagina}`);
  const produtos = blocos.flatMap((bloco): ProdutoColetado[] => {
    const id = bloco.match(/data-product-code="(\d+)"/)?.[1];
    const link = bloco.match(/<a class="search-result-product-url"[^>]*href="(\/product\/[^"?]+)[^"]*"[^>]*>([^<]+)<\/a>/);
    const valor = bloco.match(/class="price-type-price"[^>]*>\s*\$([\d,]+\.\d{2})/)?.[1];
    if (!id || !link || !valor) return []; // sem preço à vista ("ligue para saber")
    const preco = centavos(numero(valor));
    if (!(preco > 0)) return [];
    return [{
      loja: LOJA_CDW, idExterno: id, nome: textoDoHtml(link[2]!).slice(0, 500), url: SITE + link[1]!,
      imagem: bloco.match(/<img src="(https:[^"]+)"/)?.[1]?.replace(/&amp;/g, "&") ?? null,
      categoria: null, marca: null, ean: null, vendedor: null, nota: null, avaliacoes: null,
      preco, precoPix: preco, emEstoque: true,
    }];
  });
  return { produtos, paginaAtual: pagina, totalPaginas: Math.ceil(total / POR_PAGINA) };
}

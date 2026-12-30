/**
 * Vuugo: computador e eletrônicos no Canadá. robots.txt conferido em 29/12/2026: libera as categorias e pede 2 segundos
 * entre os pedidos. Lê só o que está à venda (?instock=true, o filtro da própria loja): a lista completa tem dez vezes
 * mais páginas, quase tudo esgotado. O que some dessa lista é marcado como sem estoque no fim da coleta
 * (`confereAusentes`, ver src/lojas/index.ts). Preço em dólar canadense, sem imposto.
 */
import { textoDoHtml } from "./texto";
import { centavos, type PaginaColetada, type ProdutoColetado } from "./tipos";

export const LOJA_VUUGO = "vuugo";
export const PAUSA_VUUGO_MS = 2000;
const SITE = "https://www.vuugo.com";

export const urlCategoriaVuugo = (caminho: string, pagina: number) =>
  `${SITE}/category/${caminho}/?instock=true${pagina > 1 ? `&page=${pagina}` : ""}`;

export function lerPaginaVuugo(corpo: string, pagina: number): PaginaColetada {
  if (!corpo.includes('id="category-product-grid"')) throw new Error("a página da Vuugo mudou de formato");
  const produtos = corpo.split('<div class="product-wrap').slice(1).flatMap((bloco): ProdutoColetado[] => {
    const id = bloco.match(/data-product-id="(\d+)"/)?.[1];
    const link = bloco.match(/class="product-name">\s*<a href="(\/product\/[^"]+)"[^>]*>([^<]+)<\/a>/);
    const valor = bloco.match(/class="new-price">\s*\$([\d,]+\.\d{2})/)?.[1];
    if (!id || !link || !valor || !bloco.includes('class="in-stock"')) return [];
    const preco = centavos(Number(valor.replace(/,/g, "")));
    if (!(preco > 0)) return [];
    return [{
      loja: LOJA_VUUGO, idExterno: id, nome: textoDoHtml(link[2]!).slice(0, 500), url: SITE + link[1]!,
      imagem: bloco.match(/<img src="(https:[^"]+)"/)?.[1] ?? null,
      categoria: null, marca: null, ean: null, vendedor: null, nota: null, avaliacoes: null,
      preco, precoPix: preco, emEstoque: true,
    }];
  });
  const paginas = [...corpo.matchAll(/[?;&]page=(\d+)/g)].map((m) => Number(m[1]));
  return { produtos, paginaAtual: pagina, totalPaginas: Math.max(1, pagina, ...paginas) };
}

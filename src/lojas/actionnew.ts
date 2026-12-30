/**
 * Leitor da Action New (plataforma Loja Integrada), pela página pública de cada categoria. Testado em 28/12/2026.
 *
 * O robots.txt libera as categorias e pede 10 segundos entre os pedidos (`PAUSA_ACTIONNEW_MS`). Filtros com
 * "fq=" e a busca são proibidos lá e não são usados. A loja aceita a leitura sem cabeçalho de navegador.
 */
import { ehCartaLacrada } from "../analise/cartas";
import { centavos, type PaginaColetada, type ProdutoColetado } from "./tipos";

export const LOJA_ACTIONNEW = "actionnew";
export const PAUSA_ACTIONNEW_MS = 10_000;
const HOST = "https://www.actionnew.com.br";

export function urlCategoriaActionNew(caminho: string, pagina: number): string {
  return `${HOST}/${caminho}${pagina > 1 ? `?pagina=${pagina}` : ""}`;
}

const texto = (s: string) => s.replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&").trim();
const reais = (s: string | undefined) => (s ? centavos(Number(s.replace(/\./g, "").replace(",", "."))) : 0);

/**
 * Produto com opções (o blister com mais de uma carta promocional) mostra "a partir de": vale o menor preço, como na VTEX.
 * Quem está "indisponível" ou "sob consulta" vai em `semPreco`, para sair de "à venda".
 */
export function lerPaginaActionNew(corpo: string, pagina: number): PaginaColetada {
  const blocos = corpo.split('<div class="listagem-item ').slice(1);
  // Categoria vazia não acontece aqui: sem nenhum item, a página mudou ou a loja recusou. Melhor dar erro que calar.
  if (blocos.length === 0) throw new Error("nenhum produto na página da Action New");
  const produtos: ProdutoColetado[] = [];
  const semPreco: string[] = [];
  for (const bloco of blocos) {
    const id = bloco.match(/data-id="(\d+)"/)?.[1];
    const link = bloco.match(/href="(https:\/\/www\.actionnew\.com\.br\/[^"]+)" class="produto-sobrepor" title="([^"]+)"/);
    if (!id || !link) continue;
    const classes = bloco.slice(0, bloco.indexOf('"'));
    const pix = reais(bloco.match(/class="desconto-a-vista"[^>]*>\s*ou\s*<strong[^>]*>\s*R\$\s*([\d.]+,\d{2})\s*<\/strong>\s*via Pix/i)?.[1]);
    if (/\bindisponivel\b/.test(classes) || pix <= 0) {
      semPreco.push(id);
      continue;
    }
    const nome = texto(link[2]!);
    // Só a categoria Pokémon é lida, e parte dos nomes não cita o jogo ("Kit Colecionável - Celebração de 30 Anos").
    if (!ehCartaLacrada(`Pokémon ${nome}`)) continue;
    const cheio = bloco.match(/data-sell-price="(\d+(?:\.\d{1,2})?)"/)?.[1];
    const preco = cheio ? centavos(Number(cheio)) : reais(bloco.match(/class="preco-venda[^"]*">\s*R\$\s*([\d.]+,\d{2})/)?.[1]);
    produtos.push({
      loja: LOJA_ACTIONNEW,
      idExterno: id,
      nome: nome.slice(0, 500),
      url: link[1]!,
      imagem: bloco.match(/<img\s+src="(https:\/\/[^"]+)"/)?.[1] ?? null,
      categoria: null, marca: null, ean: null, vendedor: null, nota: null, avaliacoes: null,
      preco: Math.max(preco, pix),
      precoPix: pix,
      emEstoque: true,
    });
  }
  const paginas = [...corpo.matchAll(/href="\?pagina=(\d+)"/g)].map((m) => Number(m[1]));
  return { produtos, paginaAtual: pagina, totalPaginas: Math.max(pagina, ...paginas), semPreco };
}

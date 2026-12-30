/**
 * Dell Canadá: notebooks, computadores e monitores da própria marca. robots.txt conferido em 29/12/2026: libera as listas e só
 * proíbe filtros combinados. Os produtos vêm num JSON dentro da página. Preço em dólar canadense, sem imposto.
 *
 * Computador e notebook têm várias configurações, e a lista mostra o preço de uma delas (`isVariant`): o nome avisa.
 */
import { z } from "zod";
import { textoDoHtml } from "./texto";
import { centavos, type PaginaColetada, type ProdutoColetado } from "./tipos";

export const LOJA_DELL = "dell";
/** A loja não pede pausa; esta é nossa, porque cada página dela é pesada. */
export const PAUSA_DELL_MS = 2000;
const POR_PAGINA = 12;

export const urlCategoriaDell = (caminho: string, pagina: number) =>
  `https://www.dell.com/en-ca/shop/${caminho}${pagina > 1 ? `?page=${pagina}` : ""}`;

const listaSchema = z.record(z.string(), z.object({
  dellPrice: z.string().nullish(),
  image: z.string().nullish(),
  pdUrl: z.string().nullish(),
  productId: z.string(),
  title: z.string(),
  isVariant: z.boolean().default(false),
}));

export function lerPaginaDell(corpo: string, pagina: number): PaginaColetada {
  const json = corpo.match(/ProductsDetailInfo = JSON\.parse\("(.*?)"\);/)?.[1];
  const faixa = corpo.match(/class="pageinfo">\s*(\d+) to (\d+) of ([\d,]+) Results/);
  if (!json || !faixa) throw new Error("a página da Dell mudou de formato");
  if (Number(faixa[1]) !== (pagina - 1) * POR_PAGINA + 1) throw new Error(`a Dell mandou outra página no lugar da ${pagina}`);
  const lista = Object.values(listaSchema.parse(JSON.parse(JSON.parse(`"${json}"`) as string)));
  const produtos = lista.flatMap((p): ProdutoColetado[] => {
    const valor = p.dellPrice?.match(/^CAD \$([\d,]+\.\d{2})$/)?.[1];
    if (!valor || !p.pdUrl?.startsWith("https://www.dell.com/en-ca/")) return [];
    const preco = centavos(Number(valor.replace(/,/g, "")));
    if (!(preco > 0)) return [];
    const titulo = textoDoHtml(p.title);
    const nome = `${/\b(dell|alienware)\b/i.test(titulo) ? "" : "Dell "}${titulo}${p.isVariant ? " (preço da configuração em destaque)" : ""}`;
    return [{
      loja: LOJA_DELL, idExterno: p.productId, nome: nome.slice(0, 500), url: p.pdUrl, imagem: p.image ?? null,
      categoria: null, marca: "Dell", ean: null, vendedor: null, nota: null, avaliacoes: null,
      preco, precoPix: preco, emEstoque: true,
    }];
  });
  return { produtos, paginaAtual: pagina, totalPaginas: Math.ceil(Number(faixa[3]!.replace(/,/g, "")) / POR_PAGINA) };
}

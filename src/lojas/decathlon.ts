/**
 * Decathlon: esporte. robots.txt conferido em 29/12/2026: libera as seções e proíbe busca, ordenação e o filtro de marca.
 * Os produtos vêm nos dados que a loja publica para buscadores (JSON-LD, ItemList), só com o que está à venda.
 * O desconto de Pix da loja depende do valor da compra, então vale o preço anunciado.
 */
import { z } from "zod";
import { textoDoHtml } from "./texto";
import { centavos, type PaginaColetada, type ProdutoColetado } from "./tipos";

export const LOJA_DECATHLON = "decathlon";
/** A loja não pede pausa; esta é nossa, porque cada página dela passa de 1 MB. */
export const PAUSA_DECATHLON_MS = 2000;
const POR_PAGINA = 24;

export const urlCategoriaDecathlon = (caminho: string, pagina: number) =>
  `https://www.decathlon.com.br/${caminho}${pagina > 1 ? `?page=${pagina}` : ""}`;

const listaSchema = z.object({
  "@type": z.literal("ItemList"),
  itemListElement: z.array(z.object({
    position: z.number(),
    item: z.object({
      url: z.string(), name: z.string(), image: z.string().nullish(),
      brand: z.object({ name: z.string() }).nullish(),
      offers: z.object({ price: z.coerce.number(), priceCurrency: z.literal("BRL"), availability: z.string() }),
    }),
  })),
});

export function lerPaginaDecathlon(corpo: string, pagina: number): PaginaColetada {
  const total = corpo.match(/>(\d+)(?:<!-- -->)?\s*(?:<!-- -->)?itens</)?.[1];
  const bruto = [...corpo.matchAll(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]!).find((x) => x.includes('"ItemList"'));
  if (!total || !bruto) throw new Error("a página da Decathlon mudou de formato");
  const lista = listaSchema.parse(JSON.parse(bruto)).itemListElement;
  if (lista[0]?.position !== (pagina - 1) * POR_PAGINA + 1) throw new Error(`a Decathlon mandou outra página no lugar da ${pagina}`);
  const produtos = lista.flatMap(({ item }): ProdutoColetado[] => {
    // O código do anúncio são os dígitos antes da marca, no fim do endereço: ".../bicicleta-aro-20-8989653-btwin/p".
    // Os poucos sem código valem pelo endereço.
    const id = item.url.match(/-(\d{6,})(?:-[^/]*)?\/p$/)?.[1] ?? item.url.match(/\/([^/]+)\/p$/)?.[1]?.slice(0, 100);
    const preco = centavos(item.offers.price);
    if (!id || !(preco > 0) || !item.url.startsWith("https://www.decathlon.com.br/")) return [];
    return [{
      loja: LOJA_DECATHLON, idExterno: id, nome: textoDoHtml(item.name).slice(0, 500), url: item.url, imagem: item.image ?? null,
      categoria: null, marca: item.brand?.name || null, ean: null, vendedor: null, nota: null, avaliacoes: null,
      preco, precoPix: preco, emEstoque: item.offers.availability.endsWith("/InStock"),
    }];
  });
  // A lista repete o anúncio para cada cor e tamanho: fica um só, com o menor preço.
  const unicos = new Map<string, ProdutoColetado>();
  for (const p of produtos) {
    const u = unicos.get(p.idExterno);
    if (!u || p.preco < u.preco) unicos.set(p.idExterno, p);
  }
  return { produtos: [...unicos.values()], paginaAtual: pagina, totalPaginas: Math.max(1, Math.ceil(Number(total) / POR_PAGINA)) };
}

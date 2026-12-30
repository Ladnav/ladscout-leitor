/**
 * Leitor das lojas na plataforma VTEX, pelo catálogo público em JSON
 * (/api/catalog_system/pub/products/search). Testado em 08/12/2026 do PC de casa.
 *
 * Só entram lojas cujo robots.txt não proíbe esse caminho (a iByte proíbe e ficou de fora).
 * O caminho de cada categoria é o filtro da VTEX, ex.: "C:/12/34/".
 * A VTEX entrega 50 produtos por página e no máximo 2.500 por filtro; categorias maiores
 * são divididas em subcategorias ao cadastrar (scripts/acervo-local.sql).
 */
import { z } from "zod";
import { ehCartaLacrada } from "../analise/cartas";
import { centavos, type PaginaColetada, type ProdutoColetado } from "./tipos";

export const POR_PAGINA_VTEX = 50;
const MAXIMO_VTEX = 2500;
/** A Fast Shop põe um número absurdo no produto que ainda não tem preço. Acima de R$ 1 milhão, vale como sem preço. */
const PRECO_MAXIMO = 1_000_000;

/** Lojas VTEX que o LadScout lê: código interno -> endereço. */
export const LOJAS_VTEX: Record<string, string> = {
  waz: "www.waz.com.br",
  infostore: "www.infostore.com.br",
  fujioka: "www.fujioka.com.br",
  copag: "www.copagloja.com.br",
  rihappy: "www.rihappy.com.br",
  // Conferidas em 29/12/2026: o robots.txt de todas as abaixo libera o catálogo.
  samsung: "shop.samsung.com",
  acer: "br-store.acer.com",
  motorola: "www.motorola.com.br",
  fastshop: "site.fastshop.com.br",
  electrolux: "loja.electrolux.com.br",
  brastemp: "www.brastemp.com.br",
  consul: "www.consul.com.br",
  arno: "www.arno.com.br",
  kitchenaid: "www.kitchenaid.com.br",
  panasonic: "loja.panasonic.com.br",
  lego: "www.lego.com.br",
};

/** Loja que fica numa pasta do endereço, e não na raiz: vale para o catálogo e para a página do produto. */
const PASTA: Record<string, string> = { samsung: "/br" };

/**
 * Lojas em que só interessa parte da categoria: o produto que não passa no filtro é ignorado.
 * Só vale com soInteressa ligado: o NavCollector importa este leitor e precisa da lista completa.
 */
const FILTROS: Record<string, (nome: string) => boolean> = {
  copag: ehCartaLacrada,
  rihappy: ehCartaLacrada,
};

export function urlCategoriaVtex(loja: string, caminho: string, pagina: number): string {
  const host = LOJAS_VTEX[loja];
  if (!host) throw new Error(`loja VTEX desconhecida: ${loja}`);
  const de = (pagina - 1) * POR_PAGINA_VTEX;
  return `https://${host}${PASTA[loja] ?? ""}/api/catalog_system/pub/products/search?fq=${encodeURIComponent(caminho)}&_from=${de}&_to=${de + POR_PAGINA_VTEX - 1}`;
}

const ofertaSchema = z.object({
  Price: z.number(),
  ListPrice: z.number().nullish(),
  AvailableQuantity: z.number().nullish(),
  IsAvailable: z.boolean().nullish(),
  Installments: z.array(z.object({
    Value: z.number(),
    NumberOfInstallments: z.number(),
    PaymentSystemName: z.string(),
  }).passthrough()).nullish(),
}).passthrough();

const produtoSchema = z.object({
  productId: z.string(),
  productName: z.string(),
  brand: z.string().nullish(),
  link: z.string(),
  categories: z.array(z.string()).nullish(),
  items: z.array(z.object({
    ean: z.string().nullish(),
    images: z.array(z.object({ imageUrl: z.string() }).passthrough()).nullish(),
    sellers: z.array(z.object({
      sellerId: z.string(),
      sellerName: z.string(),
      sellerDefault: z.boolean().nullish(),
      commertialOffer: ofertaSchema,
    }).passthrough()),
  }).passthrough()),
}).passthrough();

/** "0-49/2693" -> 2693 */
export function totalDoCabecalho(resources: string | null): number | null {
  const m = resources?.match(/\/(\d+)$/);
  return m ? Number(m[1]) : null;
}

/**
 * Lê uma página do catálogo. `total` vem do cabeçalho "resources" da resposta.
 * Cada produto vira um item; quando há variações (cor, voltagem), vale a mais barata à venda.
 */
export function lerPaginaVtex(loja: string, corpo: string, pagina: number, total: number | null, soInteressa = false): PaginaColetada {
  const lista = z.array(z.unknown()).parse(JSON.parse(corpo));
  const produtos: ProdutoColetado[] = [];
  const semPreco: string[] = [];
  const interessa = soInteressa ? FILTROS[loja] : undefined;
  for (const bruto of lista) {
    const p = produtoSchema.safeParse(bruto);
    if (!p.success) continue;
    if (interessa && !interessa(p.data.productName)) continue;
    const opcoes = p.data.items.flatMap((item) => {
      const s = item.sellers.find((x) => x.sellerDefault) ?? item.sellers[0];
      if (!s || s.commertialOffer.Price <= 0 || s.commertialOffer.Price > PRECO_MAXIMO) return [];
      const o = s.commertialOffer;
      // Pix (ou boleto) à vista quando a loja informa; senão, o preço normal.
      const aVista = (o.Installments ?? [])
        .filter((i) => i.NumberOfInstallments === 1 && /pix/i.test(i.PaymentSystemName))
        .map((i) => i.Value);
      const pix = Math.min(o.Price, ...aVista);
      const emEstoque = Boolean(o.IsAvailable) && (o.AvailableQuantity ?? 1) > 0;
      return [{ item, s, preco: o.Price, pix, emEstoque }];
    });
    if (opcoes.length === 0) {
      semPreco.push(p.data.productId);
      continue;
    }
    opcoes.sort((a, b) => Number(b.emEstoque) - Number(a.emEstoque) || a.pix - b.pix);
    const melhor = opcoes[0]!;
    // EAN falso: só zeros, ou zeros + o próprio código do produto (a Waz faz isso quando não tem).
    const e = melhor.item.ean ?? "";
    const ean = /^\d{8,14}$/.test(e) && !/^0+$/.test(e) && e.replace(/^0+/, "") !== p.data.productId ? e : null;
    // A Ri Happy manda o link com o endereço interno (secure.rihappy.com.br); vale o da loja.
    const url = new URL(p.data.link, `https://${LOJAS_VTEX[loja]}`);
    url.hostname = LOJAS_VTEX[loja]!;
    const pasta = PASTA[loja];
    if (pasta && !url.pathname.startsWith(`${pasta}/`)) url.pathname = pasta + url.pathname;
    produtos.push({
      loja,
      idExterno: p.data.productId,
      nome: p.data.productName.slice(0, 500),
      url: url.href,
      imagem: melhor.item.images?.[0]?.imageUrl ?? null,
      categoria: p.data.categories?.[0]?.replace(/^\/|\/$/g, "").replace(/\//g, " > ").slice(0, 300) ?? null,
      marca: p.data.brand && !/^gen[ée]rico$/i.test(p.data.brand) ? p.data.brand.slice(0, 200) : null,
      ean,
      // Na VTEX o vendedor "1" é a própria loja; os outros são parceiros (marketplace).
      vendedor: melhor.s.sellerId === "1" ? null : melhor.s.sellerName.slice(0, 200),
      nota: null, // o catálogo não traz avaliações
      avaliacoes: null,
      preco: centavos(melhor.preco),
      precoPix: centavos(melhor.pix),
      emEstoque: melhor.emEstoque,
    });
  }
  const totalPaginas = total == null
    ? (lista.length < POR_PAGINA_VTEX ? pagina : pagina + 1)
    : Math.max(1, Math.ceil(Math.min(total, MAXIMO_VTEX) / POR_PAGINA_VTEX));
  return { produtos, paginaAtual: pagina, totalPaginas, semPreco };
}

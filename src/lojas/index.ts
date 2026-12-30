import { LOJA_ACTIONNEW, PAUSA_ACTIONNEW_MS, lerPaginaActionNew, urlCategoriaActionNew } from "./actionnew";
import { LOJA_AKKO, PAUSA_AKKO_MS, lerPaginaAkko, urlCategoriaAkko } from "./akko";
import { LOJA_CDW, PAUSA_CDW_MS, lerPaginaCdw, urlCategoriaCdw } from "./cdw";
import { LOJA_DECATHLON, PAUSA_DECATHLON_MS, lerPaginaDecathlon, urlCategoriaDecathlon } from "./decathlon";
import { LOJA_DELL, PAUSA_DELL_MS, lerPaginaDell, urlCategoriaDell } from "./dell";
import { LOJA_DUTRA, PAUSA_DUTRA_MS, lerPaginaDutra, urlCategoriaDutra } from "./dutra";
import { LOJAS_SHOPIFY, conferirMoeda, lerPaginaShopify, urlSecaoShopify } from "./shopify";
import { LOJA_KABUM, lerPaginaKabum, urlCategoriaKabum } from "./kabum";
import type { PaginaColetada } from "./tipos";
import { LOJA_VUUGO, PAUSA_VUUGO_MS, lerPaginaVuugo, urlCategoriaVuugo } from "./vuugo";
import { LOJAS_CALCADO, LOJAS_VTEX, lerPaginaVtex, totalDoCabecalho, urlCategoriaVtex } from "./vtex";

/** O que o coletor recebeu da loja: o corpo e os cabeçalhos (a VTEX manda o total num deles). */
export interface Resposta { corpo: string; cabecalhos: Headers }

export interface Leitor {
  url: (caminho: string, pagina: number) => string;
  ler: (resposta: Resposta, pagina: number, agoraSeg: number) => PaginaColetada;
  /** Cabeçalhos do pedido; padrão: os de um navegador comum. */
  cabecalhos?: Record<string, string>;
  /** Pausa mínima entre páginas, quando a loja pede uma maior que a padrão (Crawl-delay do robots.txt). */
  pausaMs?: number;
  /** Anúncio que acaba some da lista da loja: no fim da coleta, o que não apareceu é marcado como sem estoque. */
  confereAusentes?: boolean;
}

export const CABECALHOS_NAVEGADOR = {
  "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36",
  "accept-language": "pt-BR,pt;q=0.9",
  accept: "text/html,application/xhtml+xml",
};

/** Leitores de cada loja. Usados tanto no Worker quanto no coletor externo (GitHub Actions / PC). */
export const LEITORES: Record<string, Leitor> = {
  [LOJA_KABUM]: { url: urlCategoriaKabum, ler: (r, _p, agora) => lerPaginaKabum(r.corpo, agora) },
  // Sem cabeçalho de navegador: a loja aceita, e assim o pedido não se passa por uma pessoa.
  [LOJA_ACTIONNEW]: {
    url: urlCategoriaActionNew, ler: (r, pagina) => lerPaginaActionNew(r.corpo, pagina), cabecalhos: {}, pausaMs: PAUSA_ACTIONNEW_MS,
  },
  // Sem confereAusentes: a lista da Dutra varia de uma leitura para outra, e quem acaba aparece como "Esgotado no site".
  [LOJA_DUTRA]: {
    url: urlCategoriaDutra, ler: (r, pagina) => lerPaginaDutra(r.corpo, pagina), cabecalhos: {}, pausaMs: PAUSA_DUTRA_MS,
  },
  [LOJA_DECATHLON]: {
    url: urlCategoriaDecathlon, ler: (r, pagina) => lerPaginaDecathlon(r.corpo, pagina), cabecalhos: {}, pausaMs: PAUSA_DECATHLON_MS, confereAusentes: true,
  },
  // Canadá. Sem cabeçalho de navegador: todas aceitam.
  [LOJA_VUUGO]: {
    url: urlCategoriaVuugo, ler: (r, pagina) => lerPaginaVuugo(r.corpo, pagina), cabecalhos: {}, pausaMs: PAUSA_VUUGO_MS, confereAusentes: true,
  },
  [LOJA_CDW]: {
    url: urlCategoriaCdw, ler: (r, pagina) => lerPaginaCdw(r.corpo, pagina), cabecalhos: {}, pausaMs: PAUSA_CDW_MS, confereAusentes: true,
  },
  [LOJA_DELL]: {
    url: urlCategoriaDell, ler: (r, pagina) => lerPaginaDell(r.corpo, pagina), cabecalhos: {}, pausaMs: PAUSA_DELL_MS, confereAusentes: true,
  },
  [LOJA_AKKO]: {
    url: urlCategoriaAkko, ler: (r, pagina) => lerPaginaAkko(r.corpo, pagina, Number(r.cabecalhos.get("x-wp-totalpages") ?? 1)),
    cabecalhos: {}, pausaMs: PAUSA_AKKO_MS, confereAusentes: true,
  },
  ...Object.fromEntries(Object.keys(LOJAS_SHOPIFY).map((loja) => [loja, {
    url: (secao: string, pagina: number) => urlSecaoShopify(loja, secao, pagina),
    ler: (r: Resposta, pagina: number) => { conferirMoeda(loja, r.cabecalhos); return lerPaginaShopify(loja, r.corpo, pagina); },
    cabecalhos: {}, confereAusentes: true,
  } satisfies Leitor])),
  ...Object.fromEntries(Object.keys(LOJAS_VTEX).map((loja) => [loja, {
    url: (caminho: string, pagina: number) => urlCategoriaVtex(loja, caminho, pagina),
    ler: (r: Resposta, pagina: number) => lerPaginaVtex(loja, r.corpo, pagina, totalDoCabecalho(r.cabecalhos.get("resources")), true),
    cabecalhos: { ...CABECALHOS_NAVEGADOR, accept: "application/json" },
    // Nessas, a leitura só pede o que está à venda: quem não vem na lista acabou.
    ...(LOJAS_CALCADO.has(loja) ? { confereAusentes: true } : {}),
  } satisfies Leitor])),
};

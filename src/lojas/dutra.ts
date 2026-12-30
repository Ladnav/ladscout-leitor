/**
 * Dutra Máquinas: ferramentas. A loja não tem robots.txt (o endereço devolve a página inicial), conferido em 29/12/2026.
 * A página vem em ISO-8859-1: o coletor decodifica pelo cabeçalho.
 *
 * Cada seção mostra só a primeira página para quem não usa o JavaScript dela. Por isso só entram seções pequenas,
 * que cabem inteiras nessa página (scripts/areas-local.sql).
 */
import { textoDoHtml } from "./texto";
import { centavos, type PaginaColetada, type ProdutoColetado } from "./tipos";

export const LOJA_DUTRA = "dutra";
/** A loja não pede pausa; esta é nossa, porque cada página dela é pesada. */
export const PAUSA_DUTRA_MS = 2000;
const SITE = "https://www.dutramaquinas.com.br";

export const urlCategoriaDutra = (caminho: string) => `${SITE}/c/${caminho}`;

export function lerPaginaDutra(corpo: string, pagina: number): PaginaColetada {
  // Depois da lista vem a vitrine "Produtos mais vendidos", com itens de outras seções.
  const lista = corpo.split("vitrine_dinamica_recomendacao")[0]!;
  const blocos = lista.split('class="monta-div-produto-cache"').slice(1);
  const produtos = blocos.flatMap((b): ProdutoColetado[] => {
    const campo = (nome: string) => textoDoHtml(b.match(new RegExp(`name="${nome}" value="([^"]*)"`))?.[1] ?? "");
    const id = campo("scd_id_produto"), nome = campo("scd_vc_produto"), slug = campo("scd_vc_slug"), imagem = campo("scd_vc_url_imagem");
    const valor = b.match(/class="valor-total">\s*<span[^>]*>R\$&nbsp;<\/span>([\d.]+)<span[^>]*>,(\d{2})<\/span>/);
    if (!id || !nome || !slug || !valor) return [];
    const preco = centavos(Number(`${valor[1]!.replace(/\./g, "")}.${valor[2]}`));
    if (!(preco > 0)) return [];
    return [{
      loja: LOJA_DUTRA, idExterno: id, nome: nome.slice(0, 500), url: `${SITE}/p/${slug}`, imagem: imagem ? new URL(imagem, SITE).href : null,
      categoria: null, marca: campo("scd_vc_fornecedor") || null, ean: null, vendedor: null, nota: null, avaliacoes: null,
      preco, precoPix: preco, emEstoque: !b.includes("Esgotado no site"),
    }];
  });
  if (produtos.length === 0) throw new Error("a página da Dutra veio sem produtos: conferir se mudou de formato");
  return { produtos, paginaAtual: pagina, totalPaginas: 1 };
}

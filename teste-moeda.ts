/** Confere a partir do GitHub se as duas lojas agora respondem em dólar canadense, com o leitor de verdade. */
import { baixar, esperar } from "./src/baixar";
import { CABECALHOS_NAVEGADOR, LEITORES } from "./src/lojas/index";
for (const [loja, secao] of [["deckout", "pokemon-sealed"], ["hobbiesville", "pokemon-booster-boxes"]] as const) {
  const l = LEITORES[loja]!;
  const r = l.ler(await baixar(l.url(secao, 1), l.cabecalhos ?? CABECALHOS_NAVEGADOR, 2000), 1, 0);
  console.log("PRECOS", loja, JSON.stringify(r.produtos.map((p) => [p.idExterno, p.precoPix])));
  await esperar(2000);
}

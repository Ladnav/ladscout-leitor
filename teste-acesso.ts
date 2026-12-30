/**
 * Lê uma página de cada loja, uma única vez, para saber quais aceitam a leitura a partir daqui. Não grava nada.
 * Recusa (403, 429) só é anotada: sem nova tentativa e sem contornar.
 */
import { CABECALHOS_NAVEGADOR, LEITORES } from "./src/lojas/index";

const SECOES: [loja: string, caminho: string][] = [
  ["kabum", "hardware/placa-de-video-vga"], ["waz", "C:/1/"], ["fujioka", "C:/1/"], ["infostore", "C:/1/"],
  ["samsung", "C:/7/71/"], ["acer", "C:/36/"], ["motorola", "C:/1/"], ["fastshop", "C:/14/97/"],
  ["rihappy", "C:/1655/1657/1672/"], ["copag", "C:/35741/"], ["actionnew", "pokemon"], ["lego", "C:/1000003/"],
  ["electrolux", "C:/1000102/1000103/"], ["brastemp", "C:/1/7/"], ["consul", "C:/1/7/"], ["arno", "C:/121/134/"],
  ["kitchenaid", "C:/1/"], ["panasonic", "C:/2/3/"], ["dutra", "ferramentas-ferramentas-eletricas-furadeiras-eletricas"],
  ["decathlon", "bicicletas"],
  ["artwalk", "C:/1000064/&isAvailablePerSalesChannel_1:1"], ["authenticfeet", "C:/1000053/&isAvailablePerSalesChannel_1:1"], ["asics", "C:/1/&isAvailablePerSalesChannel_1:1"], ["mizuno", "C:/1/5/&isAvailablePerSalesChannel_1:1"], ["olympikus", "C:/1/5/&isAvailablePerSalesChannel_1:1"],
  ["vuugo", "video-cards-563"], ["cdw", "computers/laptops-2-in-1s/?w=CB"], ["dell", "dell-laptops/scr/laptop"], ["akko", "17"],
  ["games401", "pokemon-sealed-product"], ["facetoface", "pokemon-sealed"], ["gamezilla", "sealed-products-pokemon-all-products"],
  ["hairyt", "pokemon-sealed-product"], ["hobbiesville", "pokemon-booster-boxes"], ["deckout", "pokemon-sealed"], ["vgplus", "all-ps5"],
];

const SO = (process.env.LOJAS ?? "").split(",").filter(Boolean);
const esperar = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
let aceitas = 0;

for (const [loja, caminho] of SECOES.filter(([l]) => SO.length === 0 || SO.includes(l))) {
  const leitor = LEITORES[loja];
  if (!leitor) { console.log(`${loja}: sem leitor`); continue; }
  const inicio = Date.now();
  try {
    const r = await fetch(leitor.url(caminho, 1), {
      headers: leitor.cabecalhos ?? CABECALHOS_NAVEGADOR, signal: AbortSignal.timeout(30_000),
    });
    if (!r.ok) {
      const texto = (await r.text()).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 200);
      throw new Error(`HTTP ${r.status}, servidor "${r.headers.get("server") ?? "não informado"}": ${texto}`);
    }
    const latin1 = /charset=iso-8859-1/i.test(r.headers.get("content-type") ?? "");
    const corpo = latin1 ? new TextDecoder("iso-8859-1").decode(await r.arrayBuffer()) : await r.text();
    const lida = leitor.ler({ corpo, cabecalhos: r.headers }, 1, Math.floor(Date.now() / 1000));
    if (lida.produtos.length === 0) throw new Error("respondeu, mas sem nenhum produto");
    aceitas++;
    console.log(`ok       ${loja}: ${lida.produtos.length} produtos, ${lida.totalPaginas} páginas, ${Date.now() - inicio} ms`);
  } catch (e) {
    console.log(`FALHOU   ${loja}: ${(e as Error).message.slice(0, 300)}`);
  }
  await esperar(3000);
}
console.log(`${aceitas} lojas lidas`);

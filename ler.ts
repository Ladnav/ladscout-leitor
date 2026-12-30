/**
 * Lê todas as seções das lojas pedidas e grava uma leitura por loja em leituras/<loja>.json.
 *   npx tsx ler.ts kabum            uma loja
 *   npx tsx ler.ts games401,vgplus  várias, uma depois da outra
 *
 * Uma página por vez, com pausa. Falha passageira (erro 5xx, queda de conexão) tem até três tentativas.
 * Recusa (403 ou 429) não: a loja para ali e só volta na próxima coleta.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { LojaRecusou, baixar, esperar } from "./src/baixar";
import { CABECALHOS_NAVEGADOR, LEITORES } from "./src/lojas/index";
import type { ProdutoColetado } from "./src/lojas/tipos";

const PAUSA_MS = 1500;
const MAX_PAGINAS = Number(process.env.MAX_PAGINAS || Infinity);

interface Secao { caminho: string; lidaEm: number; paginas: number; concluida: boolean; erro?: string; produtos: ProdutoColetado[]; semPreco: string[] }

const secoes = JSON.parse(readFileSync(new URL("./secoes.json", import.meta.url), "utf8")) as Record<string, string[]>;
const lojas = (process.argv[2] ?? "").split(",").filter(Boolean);
if (lojas.length === 0 || lojas.some((l) => !secoes[l] || !LEITORES[l])) throw new Error(`loja desconhecida: "${process.argv[2] ?? ""}"`);
mkdirSync("leituras", { recursive: true });

for (const loja of lojas) {
  const leitor = LEITORES[loja]!;
  const pausa = Math.max(PAUSA_MS, leitor.pausaMs ?? 0);
  const inicio = Date.now();
  const lidas: Secao[] = [];
  let paginas = 0, recusou: string | undefined;

  for (const caminho of secoes[loja]!) {
    const s: Secao = { caminho, lidaEm: Math.floor(Date.now() / 1000), paginas: 0, concluida: false, produtos: [], semPreco: [] };
    lidas.push(s);
    if (recusou) { s.erro = `não lida: a loja recusou antes (${recusou})`; continue; }
    try {
      for (let pagina = 1; paginas < MAX_PAGINAS; pagina++) {
        const resposta = await baixar(leitor.url(caminho, pagina), leitor.cabecalhos ?? CABECALHOS_NAVEGADOR, pausa);
        const lida = leitor.ler(resposta, pagina, Math.floor(Date.now() / 1000));
        paginas++; s.paginas++;
        s.produtos.push(...lida.produtos);
        if (lida.semPreco) s.semPreco.push(...lida.semPreco);
        await esperar(pausa);
        if (pagina >= lida.totalPaginas) { s.concluida = true; break; }
      }
    } catch (e) {
      s.erro = `p${s.paginas + 1}: ${(e as Error).message.slice(0, 300)}`;
      if (e instanceof LojaRecusou) recusou = (e as Error).message;
      await esperar(pausa);
    }
  }

  writeFileSync(`leituras/${loja}.json`, JSON.stringify({ loja, inicio: Math.floor(inicio / 1000), fim: Math.floor(Date.now() / 1000), secoes: lidas }));
  const erros = lidas.filter((s) => s.erro);
  console.log(`${loja}: ${paginas} páginas, ${lidas.reduce((n, s) => n + s.produtos.length, 0)} produtos, ` +
    `${lidas.filter((s) => s.concluida).length} de ${lidas.length} seções, ${Math.round((Date.now() - inicio) / 1000)}s`);
  for (const s of erros) console.log(`  ✗ ${s.caminho} ${s.erro}`);
}

/**
 * Leitura de hora em hora dos produtos que alguém pediu para acompanhar de perto. O LadScout diz quais seções ler e
 * quais endereços procurar (nunca quem pediu) e recebe os preços de volta. Para de ler a seção quando achou tudo.
 *   ACOMPANHAR_URL=https://... ACOMPANHAR_TOKEN=... npx tsx acompanhar.ts
 */
import { LojaRecusou, baixar, esperar } from "./src/baixar";
import { CABECALHOS_NAVEGADOR, LEITORES } from "./src/lojas/index";

const SITE = (process.env.ACOMPANHAR_URL ?? "").replace(/\/+$/, "");
const TOKEN = process.env.ACOMPANHAR_TOKEN ?? "";
if (!SITE || !TOKEN) { console.log("Acompanhamento ainda não configurado."); process.exit(0); }
const PAUSA_MS = 1500;
/** A próxima hora já vem: melhor entregar o que leu do que passar do tempo. */
const FIM = Date.now() + 35 * 60_000;

async function api<T>(metodo: string, caminho: string, corpo?: unknown): Promise<T> {
  const r = await fetch(SITE + caminho, {
    method: metodo, headers: { authorization: `Bearer ${TOKEN}`, "content-type": "application/json" },
    body: corpo === undefined ? undefined : JSON.stringify(corpo), signal: AbortSignal.timeout(30_000),
  });
  if (!r.ok) throw new Error(`${metodo} ${caminho}: HTTP ${r.status}`);
  return r.json() as Promise<T>;
}

const { secoes } = await api<{ secoes: { loja: string; caminho: string; urls: string[] }[] }>("GET", "/acompanhar/lista");
const achados = new Map<string, { url: string; preco: number; emEstoque: boolean }>();
const recusaram = new Set<string>();
let paginas = 0, erros = 0;

for (const { loja, caminho, urls } of secoes) {
  const leitor = LEITORES[loja];
  if (!leitor || recusaram.has(loja)) continue;
  const pausa = Math.max(PAUSA_MS, leitor.pausaMs ?? 0);
  const faltam = new Set(urls.filter((u) => !achados.has(u)));
  try {
    for (let pagina = 1; faltam.size > 0 && Date.now() < FIM; pagina++) {
      const lida = leitor.ler(await baixar(leitor.url(caminho, pagina), leitor.cabecalhos ?? CABECALHOS_NAVEGADOR, pausa), pagina, Math.floor(Date.now() / 1000));
      paginas++;
      for (const p of lida.produtos) {
        if (faltam.delete(p.url)) achados.set(p.url, { url: p.url, preco: p.precoPix, emEstoque: p.emEstoque });
      }
      await esperar(pausa);
      if (pagina >= lida.totalPaginas) break;
    }
  } catch (e) {
    erros++;
    if (e instanceof LojaRecusou) recusaram.add(loja);
    console.log(`  ✗ ${loja}: ${(e as Error).message.slice(0, 200)}`);
  }
}

// Mesmo sem nada para ler: é aqui que os prazos vencidos são encerrados.
const r = await api<{ acompanhados: number; avisos: number; encerrados: number; falhas: number }>("POST", "/acompanhar/leitura", { itens: [...achados.values()].slice(0, 200) });
console.log(`${secoes.length} seções, ${paginas} páginas, ${achados.size} produtos achados, ${r.avisos} avisos, ${r.encerrados} encerrados, ${r.falhas + erros} erros`);

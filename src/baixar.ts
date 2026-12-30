import type { Resposta } from "./lojas/index";

export class LojaRecusou extends Error {}
export const esperar = (ms: number) => new Promise((ok) => setTimeout(ok, ms));

/** Falha passageira (erro 5xx, queda de conexão) tem até três tentativas. Recusa (403 ou 429) não tem nenhuma outra. */
export async function baixar(url: string, cabecalhos: Record<string, string>, pausa: number): Promise<Resposta> {
  for (let tentativa = 1; ; tentativa++) {
    try {
      const r = await fetch(url, { headers: cabecalhos, signal: AbortSignal.timeout(60_000) });
      if (r.status === 403 || r.status === 429) throw new LojaRecusou(`HTTP ${r.status}`);
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const latin1 = /charset=iso-8859-1/i.test(r.headers.get("content-type") ?? "");
      return { corpo: latin1 ? new TextDecoder("iso-8859-1").decode(await r.arrayBuffer()) : await r.text(), cabecalhos: r.headers };
    } catch (e) {
      if (e instanceof LojaRecusou || tentativa >= 3) throw e;
      await esperar(tentativa === 1 ? Math.max(5000, pausa) : 20_000);
    }
  }
}

const ENTIDADES: Record<string, string> = { amp: "&", quot: '"', apos: "'", lt: "<", gt: ">", nbsp: " " };

/** Texto de um pedaço de HTML: troca as entidades (&amp;, &#39;, &#x27;) e junta os espaços. */
export const textoDoHtml = (s: string) => s
  .replace(/&(?:#x([\da-f]+)|#(\d+)|(\w+));/gi, (tudo, hex?: string, dec?: string, nome?: string) =>
    nome ? ENTIDADES[nome] ?? tudo : String.fromCodePoint(hex ? parseInt(hex, 16) : Number(dec)))
  .replace(/\s+/g, " ").trim();

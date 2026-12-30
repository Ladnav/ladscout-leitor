/** Em que moeda as lojas Shopify respondem daqui? Mostra o primeiro preço sem nada, pedindo o Canadá no endereço e por cookie. */
const LOJAS = ["https://deckoutgaming.ca/collections/pokemon-sealed", "https://hobbiesville.com/collections/pokemon-booster-boxes", "https://gamezilla.ca/collections/sealed-products-pokemon-all-products"];
for (const base of LOJAS) {
  for (const [nome, fim, cabecalhos] of [["normal", "", {}], ["country=CA", "&country=CA", {}], ["currency=CAD", "&currency=CAD", {}], ["cookie", "", { cookie: "localization=CA; cart_currency=CAD" }]] as [string, string, Record<string, string>][]) {
    const r = await fetch(`${base}/products.json?limit=2&page=1${fim}`, { headers: cabecalhos, signal: AbortSignal.timeout(30_000) });
    const v = r.ok ? ((await r.json()) as { products: { variants: { id: number; price: string }[] }[] }).products[0]?.variants[0] : undefined;
    console.log(new URL(base).host, nome, r.status, v?.id, v?.price, "cookies:", (r.headers.getSetCookie?.() ?? []).map((c) => c.split(";")[0]).filter((c) => /local|curr/i.test(c)).join(" "));
    await new Promise((ok) => setTimeout(ok, 2000));
  }
}

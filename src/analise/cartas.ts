/**
 * Cartas colecionáveis (TCG): decide pelo nome se o anúncio é um produto lacrado dos jogos que vigiamos.
 *
 * A Ri Happy mistura na mesma categoria boosters, sleeves, figurinhas da Copa, jogos de mesa, pelúcias e
 * dezenas de anúncios iguais de "50 cartas + 2 brilhantes". Sem o filtro, eles iriam para o site e para os alertas.
 * Na dúvida, o anúncio fica de fora.
 */

/** Jogos vigiados. Yu-Gi-Oh! ficou de fora por escolha do dono (25/12/2026). */
const JOGOS: RegExp[] = [
  /\bpokemon\b|\bmega ?evolu(cao|tion)\b|\bmega [a-z]+ ex\b/,
  /\bmagic\b.{0,4}\bthe gathering\b|\bmagic\b.*\b(booster|commander|bundle|prerelease|pre-?lancamento)\b/,
  /\bone piece\b.*\b(tcg|card game|booster|starter|deck|op-?\d+|st-?\d+|eb-?\d+)\b/,
  /\blorcana\b/,
  /\briftbound\b/,
  /\bfinal fantasy\b.*\b(tcg|trading card|booster|opus|starter|deck)\b/,
  /\bdigimon\b.*\b(tcg|card game|booster|starter|deck)\b/,
  /\bdragon ball\b.*\b(tcg|card game|booster|starter|deck)\b/,
  /\bgundam\b.*\b(tcg|card game|booster|starter|deck)\b/,
  /\bstar wars:? ?-? ?unlimited\b/,
  /\bflesh (and|&) blood\b/,
];

/** Embalagem fechada de fábrica. "Jogo de cartas" é como a própria Ri Happy anuncia os lacrados dela. */
const LACRADO = /\b(jogo de cartas|booster|boosters|blister|box|deck|decks|baralho|tin|tins|lata|minilata|bundle|combo|colecao|collection|treinador|trainer|toolkit|starter|chest|quadruplo|triplo|prerelease|pre-?release|pre-?lancamento|double pack|me ?\d{2})\b/;

/** Acessórios. "Coleção com 6 boosters, sleeves e acessórios" continua valendo, por causa do booster. */
const ACESSORIO = /\b(sleeves?|shields?|protetor(es)?|protector|toploader|playmat|deck ?box|alcove|portfolio|portifolio|bolsa|estojo|album|gaming trove|caixa de baralho|ultra pro)\b/;

/** Não é TCG, mesmo citando o jogo. */
const FORA = /\b(yu-?gi-?oh|yugioh|topps|attax|panini|figurinhas?|figuras?|funko|livro|pelucia|som e luz|jogo eletronico|deckbuilding|elka)\b/;

/** Cartas soltas em lote ("50 cartas + 2 foil") e baralhos montados pelo vendedor. */
const LOTE = /\blotes?\b|\bpronto p\/|\bsem repeticoes\b/;
const TANTAS_CARTAS = /\b\d{2,3} cartas\b/;
/** Carta avulsa com numeração da coleção, ex.: "(069/131)". */
const AVULSA = /\(\d{1,3}\/\d{2,3}\)/;

const simplificar = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ");

export function ehCartaLacrada(nome: string): boolean {
  const n = simplificar(nome);
  if (FORA.test(n) || LOTE.test(n) || AVULSA.test(n)) return false;
  if (!JOGOS.some((j) => j.test(n))) return false;
  if (!LACRADO.test(n)) return false;
  const temBooster = /\bboosters?\b/.test(n);
  if (ACESSORIO.test(n) && !temBooster) return false;
  // "Combo 50 Cartas Pokémon + 2 Foil" é lote; "Lata Batalha Paradoxal 25 Cartas" é produto fechado.
  if (TANTAS_CARTAS.test(n) && /\b(foil|brilhantes?)\b/.test(n) && !temBooster) return false;
  return true;
}

/** Words that many places share, so matching on them alone proves nothing. */
const COMMON = new Set(
  "the of and a an de la le les el los las di da du des del der die das den van von y et und at in on ji jinja taisha dera tera temple shrine church cathedral basilica museum gallery park garden gardens castle palace market street road avenue square plaza place piazza hall tower bridge station building house centre center national old new city town great grand restaurant cafe bar river lake mount mt beach island museo musee parc parque jardin mercado marche iglesia eglise".split(
    " ",
  ),
);

const ARTICLES = new Set(
  "the of and a an de la le les el los di da du des del et y at in on".split(" "),
);

function words(text: string) {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/['’`]/g, "")
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
}

/** How well two names agree, from 0 (different places) to 1 (the same name). */
export function nameMatch(a: string, b: string): number {
  const x = words(a);
  const y = words(b);
  if (!x.length || !y.length) return 0;
  if (x.join("") === y.join("")) return 1;

  const near = (p: string, q: string) =>
    p === q || (Math.min(p.length, q.length) >= 5 && (p.startsWith(q) || q.startsWith(p)));
  const distinct = (list: string[]) => list.filter((word) => !COMMON.has(word));
  const [dx, dy] = [distinct(x), distinct(y)];
  // Names made only of common words, like "National Museum", must match completely.
  if (!dx.length || !dy.length) return 0;
  const [short, long] = dx.length <= dy.length ? [dx, dy] : [dy, dx];
  const shared = short.filter((word) => long.some((other) => near(word, other))).length;
  if (shared / short.length < 0.6 || shared / long.length < 0.34) return 0;
  // Every word counts here: "Notre Dame" could be any church when "Notre-Dame Cathedral" was wanted.
  const [few, many] = [x, y]
    .map((list) => list.filter((word) => !ARTICLES.has(word)))
    .sort((p, q) => p.length - q.length);
  const agreed = many.filter((word) => few.some((other) => near(word, other))).length;
  return Math.max(0.1, (0.95 * agreed) / many.length);
}

/** True when two names plausibly refer to the same place. */
export const sameName = (a: string, b: string) => nameMatch(a, b) > 0;

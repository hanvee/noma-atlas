/** Words that many places share, so matching on them alone proves nothing. */
const COMMON = new Set(
  "the of and a an de la le les el los las di da du des del der die das den van von y et und at in on ji jinja taisha dera tera temple shrine church cathedral basilica museum gallery park garden gardens castle palace market street road avenue square plaza place piazza hall tower bridge station building house centre center national old new city town great grand restaurant cafe bar river lake mount mt beach island museo musee parc parque jardin mercado marche iglesia eglise".split(
    " ",
  ),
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

/** True when two names plausibly refer to the same place. */
export function sameName(a: string, b: string): boolean {
  const x = words(a);
  const y = words(b);
  if (!x.length || !y.length) return false;
  if (x.join("") === y.join("")) return true;

  const near = (p: string, q: string) =>
    p === q || (Math.min(p.length, q.length) >= 5 && (p.startsWith(q) || q.startsWith(p)));
  const distinct = (list: string[]) => list.filter((word) => !COMMON.has(word));
  const [dx, dy] = [distinct(x), distinct(y)];
  // Names made only of common words, like "National Museum", must match completely.
  if (!dx.length || !dy.length) return false;
  const [short, long] = dx.length <= dy.length ? [dx, dy] : [dy, dx];
  const shared = short.filter((word) => long.some((other) => near(word, other))).length;
  return shared / short.length >= 0.6 && shared / long.length >= 0.34;
}

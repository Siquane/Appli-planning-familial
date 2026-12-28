// Checking a typed answer before asking Claude: most right answers match the
// expected one once accents, case, articles and punctuation are ignored.

// An article is a word of its own: « la photosynthèse », not « lecture ».
const ARTICLES = /^(?:(?:le|la|les|un|une|des|du|de la|the|a|an)\s+|(?:de )?l'\s*)(?=\S)/;
const SUPERSCRIPTS: Record<string, string> = { "²": "2", "³": "3" };

const plain = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[’`]/g, "'")
    .trim();

export function normalizeAnswer(s: string): string {
  return plain(s)
    .replace(ARTICLES, "")
    .replace(/[²³]/g, (c) => ` puissance ${SUPERSCRIPTS[c]} `)
    // « -5 » is not « 5 », but « 1914-1918 » is just a dash.
    .replace(/(^|[\s(=:;,])[-−–]\s*(?=\d)/g, "$1 moins ")
    .replace(/[^a-z0-9' ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Signs that change the meaning but that normalizeAnswer drops: « a + b » is not « a × b ». */
const signs = (s: string) => (s.match(/[+=<>≤≥×÷*/^%]/g) ?? []).join("");

const digits = (s: string) => (s.match(/\d+/g) ?? []).join(" ");

/** Same letters but other accents: « à » / « a », « où » / « ou ». */
const sameAccents = (a: string, b: string) => {
  const c = (s: string) =>
    s
      .trim()
      .toLowerCase()
      .normalize("NFC")
      .replace(/[’`]/g, "'")
      .replace(ARTICLES, "")
      .replace(/[^\p{L}\p{N}]+/gu, " ")
      .trim();
  return c(a) === c(b);
};

/** Levenshtein distance, small strings only. */
function distance(a: string, b: string): number {
  const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let diag = prev[0];
    prev[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = prev[j];
      prev[j] = Math.min(prev[j] + 1, prev[j - 1] + 1, diag + (a[i - 1] === b[j - 1] ? 0 : 1));
      diag = tmp;
    }
  }
  return prev[b.length];
}

/**
 * true: clearly right. false: clearly wrong (empty). null: can't tell
 * locally, ask Claude.
 */
export function localGrade(answer: string, expected: string[]): boolean | null {
  if (!answer.trim()) return false;
  const a = normalizeAnswer(answer);
  for (const e of expected) {
    if (e.trim() && plain(answer) === plain(e) && (e.trim().length > 3 || sameAccents(answer, e))) return true;
    const n = normalizeAnswer(e);
    if (!a || !n || signs(answer) !== signs(e)) continue;
    if (a === n) {
      // On such a short word, the accent may be the whole question.
      if (n.length > 3 || /^\d+$/.test(n) || sameAccents(answer, e)) return true;
      continue;
    }
    // One typo on words long enough to have some, never on a number or a date.
    if (n.length >= 6 && digits(a) === digits(n) && distance(a, n) <= 1) return true;
  }
  return null;
}

/** For « remettre dans l'ordre »: the child's order must be exactly the expected one. */
export function sameOrder(answer: string[], expected: string[]): boolean {
  const same = (a: string, b: string) => plain(a) === plain(b) || (normalizeAnswer(a) !== "" && normalizeAnswer(a) === normalizeAnswer(b) && signs(a) === signs(b));
  return answer.length === expected.length && answer.every((x, i) => same(x, expected[i]));
}

import { MainShopCategory } from '../types/domain';
import { MasterCatalogItemDoc, ProductDoc } from '../types/firebase';

const COMMON_BRAND_ALIASES: Record<string, string[]> = {
  dabur: ['dabar', 'darbar', 'daboor', 'daabur'],
  aashirvaad: ['ashirwad', 'aashirwad', 'ashirvaad', 'ashirvad'],
  colgate: ['colgat', 'kolgate', 'colgait'],
  parle: ['parley', 'parli', 'parleg'],
  britannia: ['britania', 'britaniya', 'britanya'],
  haldiram: ['haldirams', 'haldiraam'],
  patanjali: ['patanjli', 'patanajli', 'patnjali'],
  fortune: ['fortuen', 'fortoon', 'forchun'],
  amul: ['amool', 'amuul'],
  maggi: ['magi', 'maggie', 'maggy'],
  dettol: ['detol', 'dittol', 'detal'],
  lifebuoy: ['lifebouy', 'lifebuy', 'lifboy'],
  saffola: ['safola', 'saffolla'],
  tata: ['taata'],
  cadbury: ['cadburry', 'cadbary', 'cadburi'],
  horlicks: ['horlics', 'horlix'],
  bournvita: ['bornvita', 'bournbeta', 'bornbeta'],
  clinic: ['klinic'],
  parachute: ['parachut', 'parashut'],
  himalaya: ['himalya', 'himalayah'],
  nivea: ['nivia', 'niveya'],
  surf: ['sarf'],
  rin: ['reen'],
  vim: ['veem'],
  harpic: ['harpik'],
  lizol: ['lyzol', 'laizol'],
  crocin: ['krosin', 'crosin'],
  dolo: ['dollo'],
  vicks: ['viks', 'vicx'],
  moov: ['move', 'muv'],
  eno: ['eeno'],
  pampers: ['pamper', 'pampars'],
  cerelac: ['serelac', 'cerelak'],
};

const REVERSE_ALIAS_MAP: Record<string, string[]> = (() => {
  const map: Record<string, string[]> = {};
  for (const [canonical, aliases] of Object.entries(COMMON_BRAND_ALIASES)) {
    for (const alias of aliases) {
      if (!map[alias]) map[alias] = [];
      map[alias].push(canonical);
    }
  }
  return map;
})();

/** Lowercase alphanumeric-friendly normalizer (collapses whitespace & punctuation). */
export function normalizeSearchText(value?: string | null): string {
  if (!value) return '';
  return value
    .toLowerCase()
    .replace(/[^a-z0-9\s]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Deterministic slug safe for Firestore doc IDs matching ^[a-zA-Z0-9_-]+$. */
export function toCatalogSlug(value: string, maxLen = 40): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, maxLen)
    .replace(/-+$/g, '');
}

/**
 * Deterministic Firestore document ID for a masterCatalog template,
 * scoped strictly by shopCategory so identical items in different categories never collide.
 */
export function buildMasterCatalogDocId(
  shopCategory: MainShopCategory,
  name: string,
  brand?: string,
  netQuantity?: string
): string {
  const catSlug = toCatalogSlug(shopCategory, 20) || 'cat';
  const brandSlug = brand ? toCatalogSlug(brand, 20) : '';
  const nameSlug = toCatalogSlug(name, 48) || 'item';
  const qtySlug = netQuantity ? toCatalogSlug(netQuantity, 16) : '';
  const raw = [catSlug, brandSlug, nameSlug, qtySlug].filter(Boolean).join('_');
  // Keep strictly within 120 chars and safe charset ^[a-zA-Z0-9_-]+$
  return raw.slice(0, 120).replace(/[_-]+$/g, '') || `${catSlug}_item`;
}

/**
 * Generates bounded normalized search keywords (tokens, prefixes >= 2 chars, and known aliases)
 * for a masterCatalog entry (capped at 55 unique tokens to satisfy Firestore security rules).
 */
export function buildSearchKeywords(input: {
  name: string;
  brand?: string;
  category?: string;
  subCategory?: string;
  shopCategory?: string;
  netQuantity?: string;
}): string[] {
  const set = new Set<string>();
  const fields = [
    input.brand,
    input.name,
    input.subCategory,
    input.category,
    input.shopCategory,
    input.netQuantity,
  ];

  const words: string[] = [];
  for (const field of fields) {
    const norm = normalizeSearchText(field);
    if (!norm) continue;
    for (const w of norm.split(' ')) {
      if (w.length >= 2) words.push(w);
    }
  }

  for (const w of words) {
    if (set.size >= 55) break;
    set.add(w.slice(0, 40));

    // Add known brand/spelling aliases for better recall
    const aliases = COMMON_BRAND_ALIASES[w];
    if (aliases) {
      for (const a of aliases) {
        if (set.size >= 55) break;
        set.add(a);
      }
    }
    const canonicals = REVERSE_ALIAS_MAP[w];
    if (canonicals) {
      for (const c of canonicals) {
        if (set.size >= 55) break;
        set.add(c);
      }
    }
  }

  // Add short word prefixes for name & brand so instant dropdown catches partial typing
  const primaryWords = normalizeSearchText(`${input.brand || ''} ${input.name || ''}`)
    .split(' ')
    .filter((w) => w.length >= 3);
  for (const w of primaryWords) {
    for (let len = 2; len <= Math.min(w.length - 1, 6); len++) {
      if (set.size >= 55) break;
      set.add(w.slice(0, len));
    }
    if (set.size >= 55) break;
  }

  return Array.from(set).slice(0, 55);
}

/**
 * Lightweight bounded Levenshtein distance with early exit.
 * Returns maxDist + 1 if distance exceeds maxDist.
 */
export function levenshteinDistance(a: string, b: string, maxDist = 2): number {
  if (a === b) return 0;
  const la = a.length;
  const lb = b.length;
  if (Math.abs(la - lb) > maxDist) return maxDist + 1;
  if (la === 0) return lb;
  if (lb === 0) return la;

  let prev = new Array<number>(lb + 1);
  let curr = new Array<number>(lb + 1);
  for (let j = 0; j <= lb; j++) prev[j] = j;

  for (let i = 1; i <= la; i++) {
    curr[0] = i;
    let rowMin = curr[0];
    const ca = a.charCodeAt(i - 1);
    for (let j = 1; j <= lb; j++) {
      const cost = ca === b.charCodeAt(j - 1) ? 0 : 1;
      const val = Math.min(
        prev[j] + 1,
        curr[j - 1] + 1,
        prev[j - 1] + cost
      );
      curr[j] = val;
      if (val < rowMin) rowMin = val;
    }
    if (rowMin > maxDist) return maxDist + 1;
    const tmp = prev;
    prev = curr;
    curr = tmp;
  }
  return prev[lb];
}

/** Allowed edit distance based on token length: 0 for <4 chars, 1 for 4-5, 2 for >=6. */
export function getFuzzyThreshold(tokenLen: number): number {
  if (tokenLen < 4) return 0;
  if (tokenLen <= 5) return 1;
  return 2;
}

/** Expands a single query token with known spelling alias / canonical brand forms. */
function expandTokenVariants(token: string): string[] {
  const out = new Set<string>([token]);
  const direct = REVERSE_ALIAS_MAP[token];
  if (direct) direct.forEach((c) => out.add(c));
  const rev = COMMON_BRAND_ALIASES[token];
  if (rev) rev.forEach((a) => out.add(a));
  return Array.from(out);
}

/** Simple phonetic normalization (collapses repeated vowels/consonants, bh/b, ph/f, etc.). */
function phoneticRough(s: string): string {
  return s
    .replace(/ph/g, 'f')
    .replace(/aa/g, 'a')
    .replace(/ee/g, 'i')
    .replace(/oo/g, 'u')
    .replace(/([a-z])\1+/g, '$1');
}

function tokenMatchesCandidate(
  qToken: string,
  candidateWords: string[],
  rawHaystack: string
): number {
  const variants = expandTokenVariants(qToken);

  // 1. Exact token match (highest)
  for (const v of variants) {
    if (candidateWords.includes(v)) {
      return v === qToken ? 100 : 88;
    }
  }

  // 2. Prefix match on word
  for (const v of variants) {
    if (candidateWords.some((w) => w.startsWith(v))) {
      return v === qToken ? 82 : 74;
    }
  }

  // 3. Substring match in haystack
  for (const v of variants) {
    if (v.length >= 2 && rawHaystack.includes(v)) {
      return v === qToken ? 66 : 60;
    }
  }

  // 4. Fuzzy edit distance (1 for 4-5 chars, 2 for >=6 chars)
  const threshold = getFuzzyThreshold(qToken.length);
  if (threshold > 0) {
    const qPhon = phoneticRough(qToken);
    let bestDist = threshold + 1;
    let bestScore = 0;

    for (const word of candidateWords) {
      if (word.length < 3) continue;
      // Direct Levenshtein against full word
      const d = levenshteinDistance(qToken, word, threshold);
      if (d <= threshold && d < bestDist) {
        bestDist = d;
        bestScore = d === 1 ? 56 : 44;
      }
      // Phonetic Levenshtein (helps "darbar" -> "dabur", "dabar" -> "dabur", "ashirvad" -> "aashirvaad")
      const wPhon = phoneticRough(word);
      const pd = levenshteinDistance(qPhon, wPhon, Math.min(threshold, 2));
      if (pd <= threshold && pd < bestDist) {
        bestDist = pd;
        bestScore = pd === 0 ? 64 : pd === 1 ? 52 : 40;
      }
      // Also allow fuzzy match against word prefix when user typed a partial misspelled word
      if (word.length > qToken.length && qToken.length >= 4) {
        const prefix = word.slice(0, qToken.length);
        const prefD = levenshteinDistance(qToken, prefix, 1);
        if (prefD <= 1 && bestScore < 42) {
          bestScore = 42;
        }
      }
    }
    if (bestScore > 0) return bestScore;
  }

  return 0;
}

export interface SearchableFields {
  name: string;
  brand?: string;
  description?: string;
  subCategory?: string;
  childCategory?: string;
  category?: string;
  shopCategory?: string;
  netQuantity?: string;
  searchKeywords?: string[];
}

export interface MatchScoreResult {
  score: number;
  tier: 'exact_brand' | 'direct' | 'fuzzy' | 'none';
}

/**
 * Scores a product or catalog template against a free-text query.
 * Prioritizes exact/brand matches > name/category prefix & substring > typo-tolerant fuzzy matches.
 */
export function scoreCatalogItemMatch(
  query: string,
  item: SearchableFields
): MatchScoreResult {
  const normQuery = normalizeSearchText(query);
  if (!normQuery) return { score: 0, tier: 'none' };

  const qTokens = normQuery.split(' ').filter((t) => t.length >= 1);
  if (qTokens.length === 0) return { score: 0, tier: 'none' };

  const normBrand = normalizeSearchText(item.brand);
  const normName = normalizeSearchText(item.name);
  const normCat = normalizeSearchText(
    [item.subCategory, item.childCategory, item.category, item.shopCategory].filter(Boolean).join(' ')
  );
  const normDesc = normalizeSearchText(item.description);
  const normQty = normalizeSearchText(item.netQuantity);
  const normKeywords = (item.searchKeywords || []).map(normalizeSearchText).filter(Boolean);

  const brandWords = normBrand ? normBrand.split(' ') : [];
  const nameWords = normName ? normName.split(' ') : [];
  const catWords = normCat ? normCat.split(' ') : [];
  const descWords = normDesc ? normDesc.split(' ') : [];
  const kwWords = normKeywords;

  const allWords = Array.from(
    new Set([...brandWords, ...nameWords, ...catWords, ...descWords, ...kwWords])
  );
  const fullText = [normBrand, normName, normQty, normCat, normDesc].filter(Boolean).join(' ');

  // Exact full phrase boost
  let bonus = 0;
  let hasBrandMatch = false;
  if (normBrand && (normBrand === normQuery || normBrand.startsWith(normQuery))) {
    bonus += 140;
    hasBrandMatch = true;
  } else if (normName === normQuery) {
    bonus += 160;
  } else if (normName.startsWith(normQuery)) {
    bonus += 110;
  } else if (normName.includes(normQuery)) {
    bonus += 75;
  } else if (fullText.includes(normQuery)) {
    bonus += 45;
  }

  let totalTokenScore = 0;
  let matchedCount = 0;
  let usedFuzzy = false;

  for (const qTok of qTokens) {
    // Check brand first for highest priority
    const bScore = normBrand ? tokenMatchesCandidate(qTok, brandWords, normBrand) : 0;
    const nScore = tokenMatchesCandidate(qTok, nameWords, normName);
    const cScore = normCat ? tokenMatchesCandidate(qTok, catWords, normCat) : 0;
    const dScore = normDesc ? tokenMatchesCandidate(qTok, descWords, normDesc) : 0;
    const kScore = kwWords.length ? tokenMatchesCandidate(qTok, kwWords, kwWords.join(' ')) : 0;

    // Also allow implicit brand match from product name when brand field wasn't filled
    // (e.g., product name "Dabur Honey 500g" matches query "darbar")
    const best = Math.max(
      bScore * 1.35,
      nScore * 1.2,
      cScore * 0.9,
      kScore * 0.85,
      dScore * 0.7
    );

    if (best > 0) {
      matchedCount += 1;
      totalTokenScore += best;
      if (bScore >= 52 || (nScore >= 82 && nameWords[0] && (nameWords[0] === qTok || expandTokenVariants(qTok).includes(nameWords[0])))) {
        hasBrandMatch = true;
      }
      if (Math.max(bScore, nScore, cScore, dScore, kScore) < 60) {
        usedFuzzy = true;
      }
    } else if (qTokens.length === 1) {
      // Single-token query fallback across combined word bag
      const bagScore = tokenMatchesCandidate(qTok, allWords, fullText);
      if (bagScore > 0) {
        matchedCount += 1;
        totalTokenScore += bagScore;
        if (bagScore < 60) usedFuzzy = true;
      }
    }
  }

  if (matchedCount === 0) return { score: 0, tier: 'none' };

  // Require majority of tokens to match for multi-word queries to avoid noisy results
  const requiredMatches = qTokens.length <= 2 ? qTokens.length : Math.ceil(qTokens.length * 0.6);
  if (matchedCount < requiredMatches) {
    // Allow partial fallback only if a strong exact/brand token hit occurred
    if (!hasBrandMatch && bonus < 75) {
      return { score: 0, tier: 'none' };
    }
  }

  const coverageFactor = matchedCount / qTokens.length;
  const finalScore = Math.round(totalTokenScore * coverageFactor + bonus);

  if (hasBrandMatch || bonus >= 110) {
    return { score: finalScore, tier: 'exact_brand' };
  }
  if (!usedFuzzy || bonus >= 45) {
    return { score: finalScore, tier: 'direct' };
  }
  return { score: finalScore, tier: 'fuzzy' };
}

/** Extracts probable brand token (explicit brand field or leading capitalized/first word). */
export function getEffectiveBrandKey(product: { name: string; brand?: string }): string {
  const explicit = normalizeSearchText(product.brand);
  if (explicit) return explicit;
  const first = normalizeSearchText(product.name).split(' ')[0] || '';
  return first.length >= 3 ? first : '';
}

export interface RankedProductSearchResult {
  matches: ProductDoc[];
  related: ProductDoc[];
  exactBrandCount: number;
  fuzzyUsed: boolean;
}

/**
 * Ranks live Firestore products against a customer search query with:
 * - exact/brand matches first
 * - direct prefix/substring matches next
 * - typo-tolerant fuzzy matches next
 * - related items from the same brand or sub-category grouped separately
 */
export function rankAndGroupProducts(
  query: string,
  products: ProductDoc[]
): RankedProductSearchResult {
  const normQ = normalizeSearchText(query);
  if (!normQ) {
    return { matches: [], related: [], exactBrandCount: 0, fuzzyUsed: false };
  }

  const scored: Array<{ product: ProductDoc; score: number; tier: MatchScoreResult['tier'] }> = [];
  const matchedIds = new Set<string>();
  const matchedBrands = new Set<string>();
  const matchedSubCats = new Set<string>();
  const matchedChildCats = new Set<string>();
  let exactBrandCount = 0;
  let fuzzyUsed = false;

  for (const product of products) {
    const res = scoreCatalogItemMatch(normQ, {
      name: product.name,
      brand: product.brand,
      description: product.description,
      subCategory: product.subCategory,
      childCategory: product.childCategory,
      shopCategory: product.shopCategory,
      netQuantity: product.unit,
    });
    if (res.score > 0) {
      scored.push({ product, score: res.score, tier: res.tier });
      matchedIds.add(product.id);
      if (res.tier === 'exact_brand') exactBrandCount += 1;
      if (res.tier === 'fuzzy') fuzzyUsed = true;

      const bk = getEffectiveBrandKey(product);
      if (bk) matchedBrands.add(bk);
      if (product.subCategory) matchedSubCats.add(normalizeSearchText(product.subCategory));
      if (product.childCategory) matchedChildCats.add(normalizeSearchText(product.childCategory));
    }
  }

  scored.sort((a, b) => {
    const tierOrder: Record<MatchScoreResult['tier'], number> = {
      exact_brand: 3,
      direct: 2,
      fuzzy: 1,
      none: 0,
    };
    if (tierOrder[b.tier] !== tierOrder[a.tier]) {
      return tierOrder[b.tier] - tierOrder[a.tier];
    }
    return b.score - a.score;
  });

  // Related items: same brand, childCategory, or subCategory as the top matches (excluding direct matches)
  const related: ProductDoc[] = [];
  if (scored.length > 0) {
    const relatedScored: Array<{ product: ProductDoc; relScore: number }> = [];
    for (const product of products) {
      if (matchedIds.has(product.id)) continue;
      let relScore = 0;
      const bk = getEffectiveBrandKey(product);
      if (bk && matchedBrands.has(bk)) relScore += 50;
      if (product.childCategory && matchedChildCats.has(normalizeSearchText(product.childCategory))) {
        relScore += 30;
      }
      if (product.subCategory && matchedSubCats.has(normalizeSearchText(product.subCategory))) {
        relScore += 15;
      }
      if (relScore > 0) {
        relatedScored.push({ product, relScore });
      }
    }
    relatedScored.sort((a, b) => b.relScore - a.relScore);
    for (const entry of relatedScored.slice(0, 12)) {
      related.push(entry.product);
    }
  }

  return {
    matches: scored.map((s) => s.product),
    related,
    exactBrandCount,
    fuzzyUsed,
  };
}

/**
 * Ranks category-locked masterCatalog templates for Shopkeeper one-tap auto-fill.
 * Enforces an extra client-side shopCategory guard on top of the Firestore query & rules.
 */
export function filterMasterCatalogSuggestions(
  items: MasterCatalogItemDoc[],
  shopCategory: MainShopCategory,
  query: string,
  limitCount = 8
): MasterCatalogItemDoc[] {
  const normQ = normalizeSearchText(query);
  const isolated = items.filter((item) => item.shopCategory === shopCategory);
  if (!normQ || normQ.length < 1) return [];

  const scored: Array<{ item: MasterCatalogItemDoc; score: number }> = [];
  for (const item of isolated) {
    const res = scoreCatalogItemMatch(normQ, {
      name: item.name,
      brand: item.brand,
      description: item.description,
      category: item.category,
      subCategory: item.subCategory,
      shopCategory: item.shopCategory,
      netQuantity: item.netQuantity,
      searchKeywords: item.searchKeywords,
    });
    if (res.score > 0) {
      scored.push({ item, score: res.score });
    }
  }
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limitCount).map((s) => s.item);
}

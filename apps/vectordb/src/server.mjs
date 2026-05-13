import fs from "node:fs";
import path from "node:path";
import http from "node:http";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const appDir = path.resolve(__dirname, "..");
const repoRoot = path.resolve(appDir, "../..");
const dataDir = path.join(repoRoot, ".data", "vectordb");
const dataFile = path.join(dataDir, "store.json");
const port = Number(process.env.PORT ?? "3001");

ensureDataFile();

const server = http.createServer(async (request, response) => {
  try {
    const url = new URL(request.url ?? "/", `http://${request.headers.host ?? "localhost"}`);
    const method = request.method ?? "GET";

    if (method === "GET" && url.pathname === "/") {
      return sendJson(response, 200, {
        ok: true,
        service: "local-vectordb",
        knowledgeBases: Object.keys(readStore().knowledgeBases)
      });
    }

    const match = url.pathname.match(
      /^\/knowledge-bases\/([^/]+)\/(documents|search|search-debug)$/
    );
    if (!match) {
      return sendJson(response, 404, { error: "Not found." });
    }

    const knowledgeBase = decodeURIComponent(match[1]);
    const action = match[2];
    const body = await readJson(request);

    if (method === "POST" && action === "documents") {
      return handleUpsertDocument(response, knowledgeBase, body);
    }

    if (method === "POST" && action === "search") {
      return handleSearch(response, knowledgeBase, body, false);
    }

    if (method === "POST" && action === "search-debug") {
      return handleSearch(response, knowledgeBase, body, true);
    }

    return sendJson(response, 405, { error: "Method not allowed." });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return sendJson(response, 500, { error: message });
  }
});

server.listen(port, () => {
  console.log(`Local VectorDB listening on http://localhost:${port}`);
});

function ensureDataFile() {
  fs.mkdirSync(dataDir, { recursive: true });
  if (!fs.existsSync(dataFile)) {
    fs.writeFileSync(dataFile, JSON.stringify({ knowledgeBases: {} }, null, 2), "utf8");
  }
}

function readStore() {
  return JSON.parse(fs.readFileSync(dataFile, "utf8"));
}

function writeStore(store) {
  fs.writeFileSync(dataFile, JSON.stringify(store, null, 2), "utf8");
}

function handleUpsertDocument(response, knowledgeBase, body) {
  const required = ["id", "kind", "title", "content", "url", "updatedAt", "metadata"];
  for (const key of required) {
    if (!(key in body)) {
      return sendJson(response, 400, { error: `Missing field: ${key}` });
    }
  }

  const store = readStore();
  const bucket = (store.knowledgeBases[knowledgeBase] ??= {});
  bucket[String(body.id)] = {
    id: String(body.id),
    kind: String(body.kind),
    title: String(body.title),
    content: String(body.content ?? ""),
    url: String(body.url),
    updatedAt: String(body.updatedAt),
    metadata: body.metadata ?? {}
  };
  writeStore(store);

  return sendJson(response, 200, {
    ok: true,
    knowledgeBase,
    documentId: String(body.id)
  });
}

function handleSearch(response, knowledgeBase, body, debugMode = false) {
  const query = String(body.query ?? "").trim();
  const limit = Math.max(1, Number(body.limit ?? 20));
  const store = readStore();
  const bucket = Object.values(store.knowledgeBases[knowledgeBase] ?? {});

  if (!query) {
    return sendJson(response, 200, {
      results: [],
      ...(debugMode ? { debug: emptyDebugPayload(query) } : {})
    });
  }

  const analyzedQuery = analyzeQuery(query);
  const ranked = bucket
    .map((document) => scoreDocument(analyzedQuery, document))
    .filter((item) => item.score > 0 || debugMode)
    .sort((left, right) => right.score - left.score)
    .slice(0, limit);

  return sendJson(response, 200, {
    results: ranked.map((item) => ({
      score: item.score,
      payload: item.payload,
      ...(debugMode
        ? {
            matchedBy: item.matchedBy,
            quality: item.quality
          }
        : {})
    })),
    ...(debugMode
      ? {
          debug: {
            rawQuery: analyzedQuery.raw,
            cleanedQuery: analyzedQuery.cleaned,
            normalizedQuery: analyzedQuery.normalized,
            phraseVariants: analyzedQuery.phrases,
            terms: analyzedQuery.terms
          }
        }
      : {})
  });
}

function emptyDebugPayload(rawQuery) {
  return {
    rawQuery,
    cleanedQuery: "",
    normalizedQuery: "",
    phraseVariants: [],
    terms: []
  };
}

function analyzeQuery(query) {
  const cleaned = extractSearchText(query);
  const normalized = normalizeText(cleaned);
  const compact = normalized.replace(/[^\p{L}\p{N}]+/gu, "");
  const phrases = [...new Set([cleaned, normalized, compact])]
    .map((item) => String(item).trim())
    .filter(Boolean);
  const terms = tokenize(cleaned).filter((term) => !isStopTerm(term));

  return {
    raw: query,
    cleaned,
    normalized,
    phrases,
    terms,
    isMonthQuery: /\d{1,2}\u6708/u.test(normalized),
    asksForSalesMaterial: normalized.includes("\u9500\u552e\u7269\u6599"),
    asksForIssuedProducts:
      normalized.includes("\u53d1\u884c") && normalized.includes("\u4ea7\u54c1"),
    targetMonth: extractTargetMonth(normalized),
    targetYear: extractTargetYear(normalized)
  };
}

function scoreDocument(query, document) {
  const title = String(document.title ?? "");
  const content = String(document.content ?? "");
  const titleTerms = tokenize(title);
  const contentTerms = tokenize(content).slice(0, 4000);
  const normalizedTitle = normalizeText(title);
  const normalizedContent = normalizeText(content).slice(0, 20000);
  const quality = assessDocumentQuality(document);
  const titleLooksLikeSalesMaterial =
    normalizedTitle.includes("\u9500\u552e\u7269\u6599") ||
    normalizedTitle.includes("\u4ea7\u54c1\u9500\u552e\u7269\u6599");
  const targetMonthPatterns = buildMonthPatterns(query.targetMonth);
  const targetYearPatterns = buildYearPatterns(query.targetYear);
  const monthHitCount = countPatternMatches(normalizedContent, targetMonthPatterns);
  const yearHitCount = countPatternMatches(normalizedContent, targetYearPatterns);
  const matchedBy = [];
  let score = 0;

  if (!quality.hasUsableText) {
    return {
      score: 0,
      payload: document,
      matchedBy: ["empty-document"],
      quality
    };
  }

  for (const phrase of query.phrases) {
    if (!phrase) continue;
    const compactPhrase = normalizeText(phrase);
    if (!compactPhrase) continue;

    if (normalizedTitle.includes(compactPhrase)) {
      score += compactPhrase.length >= 4 ? 160 : 100;
      matchedBy.push(`title-contains:${phrase}`);
      if (normalizedTitle.startsWith(compactPhrase)) {
        score += 20;
        matchedBy.push(`title-prefix:${phrase}`);
      }
    }

    if (normalizedContent.includes(compactPhrase)) {
      score += compactPhrase.length >= 4 ? 80 : 36;
      matchedBy.push(`content-contains:${phrase}`);
    }
  }

  for (const term of query.terms) {
    if (!term) continue;

    if (titleTerms.includes(term)) {
      score += 18;
      matchedBy.push(`title-term:${term}`);
    }
    if (normalizedTitle.includes(term)) {
      score += 10;
      matchedBy.push(`title-fragment:${term}`);
    }

    const contentMatches = contentTerms.filter((item) => item === term).length;
    if (contentMatches > 0) {
      score += Math.min(contentMatches, 10);
      matchedBy.push(`content-term:${term}x${contentMatches}`);
    }
    if (normalizedContent.includes(term)) {
      score += 4;
      matchedBy.push(`content-fragment:${term}`);
    }
  }

  if (query.terms.length > 1) {
    const titleHitCount = query.terms.filter((term) => normalizedTitle.includes(term)).length;
    const contentHitCount = query.terms.filter((term) => normalizedContent.includes(term)).length;
    if (titleHitCount === query.terms.length) {
      score += 45;
      matchedBy.push("all-terms-in-title");
    } else if (contentHitCount === query.terms.length) {
      score += 24;
      matchedBy.push("all-terms-in-content");
    }
  }

  if (query.asksForSalesMaterial && titleLooksLikeSalesMaterial) {
    score += 40;
    matchedBy.push("sales-material-title:+40");
  }

  if (query.asksForIssuedProducts && normalizedContent.includes("\u6253\u6b3e\u65f6\u95f4")) {
    score += 24;
    matchedBy.push("issue-signal:payment-date:+24");
  }

  if (query.asksForIssuedProducts && normalizedContent.includes("\u5165\u573a\u65f6\u95f4")) {
    score += 24;
    matchedBy.push("issue-signal:entry-date:+24");
  }

  if (query.targetMonth !== null && monthHitCount > 0) {
    const monthBoost = Math.min(monthHitCount, 4) * (titleLooksLikeSalesMaterial ? 32 : 12);
    score += monthBoost;
    matchedBy.push(`target-month:+${monthBoost}`);
  }

  if (query.targetYear !== null && yearHitCount > 0) {
    const yearBoost = Math.min(yearHitCount, 3) * (titleLooksLikeSalesMaterial ? 18 : 8);
    score += yearBoost;
    matchedBy.push(`target-year:+${yearBoost}`);
  }

  if (
    query.targetMonth !== null &&
    query.asksForSalesMaterial &&
    titleLooksLikeSalesMaterial &&
    monthHitCount > 0 &&
    (yearHitCount > 0 || query.targetYear === null)
  ) {
    score += 72;
    matchedBy.push("month-sales-material-intent:+72");
  }

  if (quality.isTableLike) {
    const penalty = query.isMonthQuery ? 45 : 18;
    score -= penalty;
    matchedBy.push(`table-noise:-${penalty}`);
  }
  if (quality.hasDenseDateNoise && query.isMonthQuery) {
    score -= 36;
    matchedBy.push("date-noise:-36");
  }
  if (quality.hasObjectNoise) {
    score -= 24;
    matchedBy.push("object-noise:-24");
  }
  if (quality.looksGarbled) {
    score -= 50;
    matchedBy.push("garbled-text:-50");
  }

  return {
    score: Math.max(0, score),
    payload: document,
    matchedBy: [...new Set(matchedBy)],
    quality
  };
}

function normalizeText(value) {
  return normalizeNumbers(String(value).toLowerCase()).replace(/\s+/g, "");
}

function extractSearchText(value) {
  return String(value)
    .trim()
    .replace(/^[\s"'`.,!?;:~\u3001\u3002\uFF0C\uFF01\uFF1F\uFF1A\u201C\u201D]+/u, "")
    .replace(
      /^(?:\u67E5(?:\u4E00\u4E0B|\u4E0B)?|\u641C(?:\u4E00\u4E0B|\u4E0B)?|\u641C\u7D22|\u68C0\u7D22|\u5E2E\u6211(?:\u67E5|\u627E)?|\u9EBB\u70E6(?:\u67E5|\u627E)?|\u770B(?:\u4E00\u4E0B|\u4E0B)?|\u770B\u770B|\u8BF7\u95EE|\u95EE\u4E0B|\u6211\u60F3\u77E5\u9053|\u544A\u8BC9\u6211)\s*/u,
      ""
    )
    .replace(/\s*(?:\u53EF\u4EE5\u5417|\u5417|\u5462|\u5427|\u5440|\u554A)[\s.!?\u3002\uFF01\uFF1F]*$/u, "")
    .replace(/^\u5173\u4E8E\s*/u, "")
    .trim();
}

function tokenize(value) {
  const normalized = normalizeNumbers(String(value).toLowerCase());
  const rawTerms = normalized
    .split(/[\s\p{P}\p{S}]+/u)
    .map((item) => item.trim())
    .filter(Boolean);

  const expandedTerms = new Set(rawTerms);

  for (const term of rawTerms) {
    if (/[\u4e00-\u9fff]/u.test(term) && term.length >= 2) {
      for (let size = 2; size <= Math.min(term.length, 4); size += 1) {
        for (let index = 0; index <= term.length - size; index += 1) {
          expandedTerms.add(term.slice(index, index + size));
        }
      }
    }
  }

  return [...expandedTerms];
}

function isStopTerm(term) {
  return new Set([
    "\u67E5\u4E00\u4E0B",
    "\u67E5\u4E0B",
    "\u67E5",
    "\u770B\u4E00\u4E0B",
    "\u770B\u4E0B",
    "\u770B\u770B",
    "\u5E2E\u6211",
    "\u8BF7\u95EE",
    "\u544A\u8BC9\u6211",
    "\u6211\u60F3\u77E5\u9053"
  ]).has(term);
}

function assessDocumentQuality(document) {
  const title = String(document.title ?? "");
  const content = String(document.content ?? "");
  const normalizedContent = normalizeText(content);
  const hasUsableText = Boolean(title.trim() || content.trim());
  const tableMarkers =
    (content.match(/column_\d+:/g) ?? []).length +
    (content.match(/\brow:\s*\d+/g) ?? []).length;
  const dateMarkers =
    (title.match(/\b20\d{6}\b/g) ?? []).length +
    (title.match(/\b20\d{2}-\d{2}-\d{2}\b/g) ?? []).length +
    (content.match(/\b20\d{6}\b/g) ?? []).length +
    (content.match(/\b20\d{2}-\d{2}-\d{2}\b/g) ?? []).length;
  const mojibakeMarkers = countMojibakeMarkers(title) + countMojibakeMarkers(content);

  return {
    hasUsableText,
    isTableLike: document.kind === "sheet" || tableMarkers >= 8,
    hasDenseDateNoise: dateMarkers >= 3,
    hasObjectNoise: content.includes("[object Object]"),
    looksGarbled: mojibakeMarkers >= 8,
    normalizedLength: normalizedContent.length
  };
}

function countMojibakeMarkers(value) {
  const text = String(value);
  return (
    (text.match(/\uFFFD/g) ?? []).length +
    (text.match(/\[object Object\]/g) ?? []).length * 2
  );
}

function normalizeNumbers(value) {
  return String(value).replace(
    /[\u96f6\u3007\u4e00\u4e8c\u4e24\u4e09\u56db\u4e94\u516d\u4e03\u516b\u4e5d\u5341]+/gu,
    (match) => convertChineseNumerals(match) ?? match
  );
}

function extractTargetMonth(normalizedQuery) {
  const match = normalizedQuery.match(/(\d{1,2})\u6708/u);
  if (!match) return null;
  const month = Number(match[1]);
  return month >= 1 && month <= 12 ? month : null;
}

function extractTargetYear(normalizedQuery) {
  const match = normalizedQuery.match(/(\d{2}|\d{4})\u5e74/u);
  if (!match) return null;
  const rawYear = match[1];
  return rawYear.length === 2 ? `20${rawYear}` : rawYear;
}

function buildMonthPatterns(month) {
  if (month === null) return [];
  const compactMonth = String(month);
  const paddedMonth = compactMonth.padStart(2, "0");
  return [...new Set([`${compactMonth}\u6708`, `${paddedMonth}\u6708`, `${compactMonth}-`])];
}

function buildYearPatterns(year) {
  if (year === null) return [];
  const shortYear = year.slice(-2);
  return [...new Set([`${year}\u5e74`, `${shortYear}\u5e74`, year])];
}

function countPatternMatches(text, patterns) {
  return patterns.reduce((count, pattern) => {
    if (!pattern) return count;
    return count + (text.includes(pattern) ? 1 : 0);
  }, 0);
}

function convertChineseNumerals(input) {
  const digits = {
    "\u96f6": 0,
    "\u3007": 0,
    "\u4e00": 1,
    "\u4e8c": 2,
    "\u4e24": 2,
    "\u4e09": 3,
    "\u56db": 4,
    "\u4e94": 5,
    "\u516d": 6,
    "\u4e03": 7,
    "\u516b": 8,
    "\u4e5d": 9
  };
  const ten = "\u5341";

  if (input === ten) return "10";
  if (input.length === 2 && input[0] === ten && digits[input[1]] !== undefined) {
    return String(10 + digits[input[1]]);
  }
  if (input.length === 2 && digits[input[0]] !== undefined && input[1] === ten) {
    return String(digits[input[0]] * 10);
  }
  if (
    input.length === 3 &&
    digits[input[0]] !== undefined &&
    input[1] === ten &&
    digits[input[2]] !== undefined
  ) {
    return String(digits[input[0]] * 10 + digits[input[2]]);
  }
  if ([...input].every((char) => digits[char] !== undefined)) {
    return [...input].map((char) => String(digits[char])).join("");
  }
  return null;
}

function readJson(request) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    request.on("data", (chunk) => chunks.push(chunk));
    request.on("end", () => {
      try {
        const text = Buffer.concat(chunks).toString("utf8");
        resolve(text ? JSON.parse(text) : {});
      } catch (error) {
        reject(error);
      }
    });
    request.on("error", reject);
  });
}

function sendJson(response, statusCode, payload) {
  response.writeHead(statusCode, { "Content-Type": "application/json; charset=utf-8" });
  response.end(JSON.stringify(payload));
}

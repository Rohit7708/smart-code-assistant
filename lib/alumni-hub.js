import fs from "fs";
import path from "path";

const INDEX_FILE = path.join(process.cwd(), ".cache", "alumnihub-rag.json");

function normalizeText(text) {
  return String(text)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function tokenize(text) {
  return normalizeText(text).split(/\s+/).filter(Boolean);
}

function cosineSimilarity(left, right) {
  if (!left.length || !right.length) return 0;

  let dot = 0;
  let leftMagnitude = 0;
  let rightMagnitude = 0;
  for (let index = 0; index < left.length; index += 1) {
    dot += left[index] * right[index];
    leftMagnitude += left[index] * left[index];
    rightMagnitude += right[index] * right[index];
  }
  if (!leftMagnitude || !rightMagnitude) return 0;
  return dot / (Math.sqrt(leftMagnitude) * Math.sqrt(rightMagnitude));
}

function loadIndex() {
  if (!fs.existsSync(INDEX_FILE)) return [];
  try {
    return JSON.parse(fs.readFileSync(INDEX_FILE, "utf8")).documents ?? [];
  } catch {
    return [];
  }
}

export function replaceAlumniRagIndex(documents) {
  const safeDocuments = documents
    .filter(
      (document) =>
        document &&
        typeof document.content === "string" &&
        document.visibility === "public",
    )
    .map((document) => ({
      id: String(document.id ?? ""),
      title: String(document.title ?? ""),
      content: document.content.slice(0, 20000),
      visibility: document.visibility ?? "private",
      sourceType: String(document.sourceType ?? "document"),
      sourceId: String(document.sourceId ?? document.id ?? ""),
      metadata: document.metadata ?? {},
      updatedAt: String(document.updatedAt ?? new Date().toISOString()),
    }));

  fs.mkdirSync(path.dirname(INDEX_FILE), { recursive: true });
  fs.writeFileSync(
    INDEX_FILE,
    JSON.stringify(
      {
        generatedAt: new Date().toISOString(),
        documents: safeDocuments,
      },
      null,
      2,
    ),
  );
  return safeDocuments.length;
}

export function searchAlumniRag(query, limit = 5) {
  const documents = loadIndex().filter(
    (document) => document.visibility === "public",
  );
  if (!normalizeText(query) || !documents.length) return [];

  const chunks = documents.map((document) => ({
    ...document,
    searchableText: `${document.title}\n${document.content}`,
  }));
  const vocabulary = [
    ...new Set(chunks.flatMap((chunk) => tokenize(chunk.searchableText))),
  ].sort();
  const documentFrequency = new Map();

  for (const chunk of chunks) {
    for (const term of new Set(tokenize(chunk.searchableText))) {
      documentFrequency.set(term, (documentFrequency.get(term) ?? 0) + 1);
    }
  }

  function vector(text) {
    const counts = new Map();
    for (const term of tokenize(text)) {
      counts.set(term, (counts.get(term) ?? 0) + 1);
    }
    return vocabulary.map((term) => {
      const tf = counts.get(term) ?? 0;
      if (!tf) return 0;
      const df = documentFrequency.get(term) ?? 1;
      const idf = Math.log((chunks.length + 1) / (df + 1)) + 1;
      return tf * idf;
    });
  }

  const queryVector = vector(query);
  return chunks
    .map((chunk) => ({
      id: chunk.id,
      title: chunk.title,
      content: chunk.content,
      visibility: chunk.visibility,
      sourceType: chunk.sourceType,
      sourceId: chunk.sourceId,
      metadata: chunk.metadata,
      score: cosineSimilarity(queryVector, vector(chunk.searchableText)),
    }))
    .filter((document) => document.score > 0)
    .sort((left, right) => right.score - left.score)
    .slice(0, limit);
}

/**
 * @param {{ includeCounts?: boolean, peopleRole?: "student" | "alumni" }} options
 */
export async function searchAlumniApi(
  query,
  idToken,
  options = {},
) {
  const { includeCounts = false, peopleRole } = options;
  const apiUrl = process.env.ALUMNIHUB_API_URL;
  if (!apiUrl) {
    return {
      enabled: false,
      status: 503,
      error: "ALUMNIHUB_API_URL is not configured.",
    };
  }
  if (!idToken) {
    return {
      enabled: false,
      status: 401,
      error: "Sign in with your AlumniHub account to search AlumniHub data.",
    };
  }

  const searchPath =
    process.env.ALUMNIHUB_SEARCH_PATH || "/api/chat/search/";
  let url;
  try {
    url = new URL(searchPath, apiUrl);
  } catch {
    return { enabled: false, status: 500, error: "ALUMNIHUB_API_URL is invalid." };
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    return {
      enabled: false,
      status: 500,
      error: "ALUMNIHUB_API_URL must use HTTP or HTTPS.",
    };
  }

  try {
    const response = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({
        query,
        limit: 20,
        include_counts: includeCounts,
        ...(peopleRole ? { people_role: peopleRole } : {}),
      }),
      signal: AbortSignal.timeout(
        Number(process.env.ALUMNIHUB_API_TIMEOUT_SECONDS || "30") * 1000,
      ),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      return {
        enabled: true,
        status: response.status,
        error: data.error || data.message || `AlumniHub returned ${response.status}.`,
      };
    }
    return { enabled: true, data };
  } catch (error) {
    return {
      enabled: true,
      status: 502,
      error: error instanceof Error ? error.message : "AlumniHub request failed.",
    };
  }
}

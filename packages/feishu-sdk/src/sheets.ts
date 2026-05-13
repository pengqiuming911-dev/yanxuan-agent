import type { KnowledgeDocument } from "@agent/shared-types";
import { getTenantAccessToken } from "./auth";

const FEISHU_OPEN_BASE_URL =
  process.env.FEISHU_OPEN_BASE_URL ?? "https://open.feishu.cn";

interface SheetRangeResponse {
  data?: {
    valueRange?: {
      values?: Array<Array<string | number | boolean | null>>;
    };
  };
}

interface SheetMetaResponse {
  data?: {
    properties?: {
      title?: string;
    };
    sheets?: Array<{
      sheetId?: string;
      title?: string;
    }>;
  };
}

function serializeRows(rows: Array<Array<string | number | boolean | null>>) {
  if (!rows.length) return "";
  const [header = [], ...body] = rows;
  return body
    .map((row, index) =>
      header
        .map((key, column) => `${String(key || `column_${column + 1}`)}: ${String(row[column] ?? "")}`)
        .join(" | ")
        .concat(` | row: ${index + 1}`)
    )
    .join("\n");
}

export async function fetchSheetByToken(
  token: string,
  accessToken?: string,
  range = "A1:Z200",
  options?: {
    title?: string;
    url?: string;
    updatedAt?: string;
  }
): Promise<KnowledgeDocument> {
  const resolvedToken = accessToken ?? (await getTenantAccessToken());

  const metaResponse = await fetch(
    `${FEISHU_OPEN_BASE_URL}/open-apis/sheets/v2/spreadsheets/${token}/metainfo`,
    {
      headers: {
        Authorization: `Bearer ${resolvedToken}`
      }
    }
  );

  if (!metaResponse.ok) {
    throw new Error(`Unable to fetch Feishu sheet ${token}: ${metaResponse.status}`);
  }

  const metaPayload = (await metaResponse.json()) as SheetMetaResponse;
  const sheets = metaPayload.data?.sheets ?? [];
  const sections: string[] = [];

  for (const sheet of sheets) {
    if (!sheet.sheetId) continue;
    const encodedRange = encodeURIComponent(`${sheet.sheetId}!${range}`);
    const valuesResponse = await fetch(
      `${FEISHU_OPEN_BASE_URL}/open-apis/sheets/v2/spreadsheets/${token}/values/${encodedRange}`,
      {
        headers: {
          Authorization: `Bearer ${resolvedToken}`
        }
      }
    );

    if (!valuesResponse.ok) {
      throw new Error(
        `Unable to fetch Feishu sheet ${token} tab ${sheet.sheetId}: ${valuesResponse.status}`
      );
    }

    const valuesPayload = (await valuesResponse.json()) as SheetRangeResponse;
    const rows = valuesPayload.data?.valueRange?.values ?? [];
    const content = serializeRows(rows);
    if (!content) continue;

    sections.push(`# ${sheet.title ?? sheet.sheetId}\n${content}`);
  }

  return {
    id: token,
    kind: "sheet",
    title: metaPayload.data?.properties?.title ?? options?.title ?? `Feishu Sheet ${token}`,
    content: sections.join("\n\n"),
    url: options?.url ?? `https://feishu.cn/sheets/${token}`,
    updatedAt: options?.updatedAt ?? new Date().toISOString(),
    metadata: {
      feishuDocId: token,
      source: "feishu-sheet",
      range,
      sheetCount: sheets.length
    }
  };
}

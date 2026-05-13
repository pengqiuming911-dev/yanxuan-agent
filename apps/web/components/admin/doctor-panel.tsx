"use client";

import { useEffect, useState } from "react";

interface SyncFolderDetail {
  folder: string;
  ok: boolean;
  discovered?: number;
  synced?: number;
  skipped?: number;
  failed?: number;
  error?: string;
  warnings?: string[];
}

interface SyncStatusPayload {
  state: "idle" | "running" | "completed" | "failed";
  startedAt?: string;
  finishedAt?: string;
  currentFolder?: string | null;
  totalFolders: number;
  completedFolders: number;
  syncedDocuments: number;
  skippedDocuments: number;
  error?: string;
  details: SyncFolderDetail[];
}

const idleStatus: SyncStatusPayload = {
  state: "idle",
  totalFolders: 0,
  completedFolders: 0,
  syncedDocuments: 0,
  skippedDocuments: 0,
  details: []
};

export function DoctorPanel() {
  const [result, setResult] = useState("");
  const [pending, setPending] = useState(false);
  const [syncPending, setSyncPending] = useState(false);
  const [syncStatus, setSyncStatus] = useState<SyncStatusPayload>(idleStatus);

  useEffect(() => {
    if (syncStatus.state !== "running") {
      return;
    }

    const timer = window.setInterval(async () => {
      try {
        const response = await fetch("/api/sync/configured/status", { cache: "no-store" });
        const payload = (await response.json()) as SyncStatusPayload;
        setSyncStatus(payload);
        if (payload.state !== "running") {
          setSyncPending(false);
        }
      } catch {
        setSyncPending(false);
      }
    }, 1000);

    return () => window.clearInterval(timer);
  }, [syncStatus.state]);

  async function runDoctor() {
    setPending(true);
    try {
      const response = await fetch("/api/doctor");
      const payload = await response.json();
      setResult(JSON.stringify(payload, null, 2));
    } catch (error) {
      setResult(
        JSON.stringify(
          {
            ok: false,
            error: error instanceof Error ? error.message : String(error)
          },
          null,
          2
        )
      );
    } finally {
      setPending(false);
    }
  }

  async function syncConfiguredFolders() {
    setSyncPending(true);
    try {
      const response = await fetch("/api/sync/configured", { method: "POST" });
      const payload = (await response.json()) as {
        ok: boolean;
        started?: boolean;
        status?: SyncStatusPayload;
        error?: string;
      };

      if (!response.ok || !payload.ok || !payload.status) {
        setResult(JSON.stringify(payload, null, 2));
        setSyncPending(false);
        return;
      }

      setSyncStatus(payload.status);
      setResult(JSON.stringify(payload, null, 2));
      if (payload.status.state !== "running") {
        setSyncPending(false);
      }
    } catch (error) {
      setResult(
        JSON.stringify(
          {
            ok: false,
            error: error instanceof Error ? error.message : String(error)
          },
          null,
          2
        )
      );
      setSyncPending(false);
    }
  }

  return (
    <section className="card" style={{ padding: 22, display: "grid", gap: 18 }}>
      <div>
        <p className="eyebrow">Doctor</p>
        <h2 style={{ margin: "8px 0 10px", fontSize: 28 }}>联调诊断与默认同步</h2>
        <p className="muted" style={{ margin: 0, lineHeight: 1.7 }}>
          检查当前登录态、默认文件夹访问情况、本地 VectorDB 连通性，并实时展示默认文件夹同步进度。
        </p>
      </div>

      <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
        <button className="button-secondary" type="button" onClick={runDoctor} disabled={pending}>
          {pending ? "检查中" : "运行诊断"}
        </button>
        <button className="button-primary" type="button" onClick={syncConfiguredFolders} disabled={syncPending}>
          {syncPending ? "同步中" : "同步默认文件夹"}
        </button>
      </div>

      <section
        className="card card-soft"
        style={{ padding: 18, display: "grid", gap: 10, borderRadius: 22 }}
      >
        <strong>同步进度</strong>
        <div>状态: {renderState(syncStatus.state)}</div>
        <div>
          文件夹进度: {syncStatus.completedFolders} / {syncStatus.totalFolders || 0}
        </div>
        <div>已同步文档: {syncStatus.syncedDocuments}</div>
        <div>已跳过文档: {syncStatus.skippedDocuments}</div>
        <div>当前文件夹: {syncStatus.currentFolder ?? "-"}</div>
        {syncStatus.error ? <div style={{ color: "var(--danger)" }}>错误: {syncStatus.error}</div> : null}

        {syncStatus.details.length > 0 ? (
          <div style={{ display: "grid", gap: 10, marginTop: 6 }}>
            {syncStatus.details.map((detail) => (
              <div
                key={detail.folder}
                className="card"
                style={{ padding: 14, display: "grid", gap: 8, borderRadius: 18 }}
              >
                <div style={{ wordBreak: "break-all", fontWeight: 700 }}>{detail.folder}</div>
                <div className="muted">
                  {detail.ok
                    ? `成功，发现 ${detail.discovered ?? 0} 篇，同步 ${detail.synced ?? 0} 篇，跳过 ${detail.skipped ?? 0} 篇`
                    : `部分失败，发现 ${detail.discovered ?? 0} 篇，同步 ${detail.synced ?? 0} 篇，跳过 ${detail.skipped ?? 0} 篇，失败 ${detail.failed ?? 0} 篇`}
                </div>
                {detail.error ? <div style={{ color: "var(--danger)" }}>{detail.error}</div> : null}
                {detail.warnings?.length ? (
                  <div className="muted" style={{ display: "grid", gap: 4 }}>
                    {detail.warnings.slice(0, 3).map((warning) => (
                      <div key={warning}>{warning}</div>
                    ))}
                    {detail.warnings.length > 3 ? (
                      <div>... 另外还有 {detail.warnings.length - 3} 条</div>
                    ) : null}
                  </div>
                ) : null}
              </div>
            ))}
          </div>
        ) : null}
      </section>

      <pre className="code-block">{result || "点击按钮查看诊断或同步结果。"}</pre>
    </section>
  );
}

function renderState(state: SyncStatusPayload["state"]) {
  switch (state) {
    case "running":
      return "同步中";
    case "completed":
      return "已完成";
    case "failed":
      return "部分失败";
    default:
      return "未开始";
  }
}

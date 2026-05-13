import { redirect } from "next/navigation";
import { DoctorPanel } from "@/components/admin/doctor-panel";
import { AppShell } from "@/components/layout/app-shell";
import { getCurrentSession } from "@/lib/session";

export default async function AdminPage() {
  const session = await getCurrentSession();
  if (!session) {
    redirect("/api/auth/feishu");
  }

  return (
    <AppShell
      active="admin"
      userName={session.name}
      eyebrow="Knowledge Ops"
      title="知识库同步台"
      stats={[
        { label: "Sync", value: "Incremental" },
        { label: "Store", value: "Local VectorDB", live: true },
        { label: "Auth", value: "Feishu OAuth" }
      ]}
    >
      <div className="grid-two">
        <section className="card" style={{ padding: 22, display: "grid", gap: 18 }}>
          <div>
            <p className="eyebrow">Manual Sync</p>
            <h2 style={{ margin: "8px 0 10px", fontSize: 28 }}>手动同步单篇或文件夹</h2>
            <p className="muted" style={{ margin: 0, lineHeight: 1.7 }}>
              支持飞书文档、飞书表格和整个文件夹。文件夹会递归扫描，并按增量策略跳过未变更内容。
            </p>
          </div>

          <form action="/api/sync" method="post" style={{ display: "grid", gap: 14 }}>
            <label htmlFor="token" style={{ fontWeight: 700 }}>
              飞书文档 / 表格 Token，或文件夹 URL
            </label>
            <input
              className="field"
              id="token"
              name="token"
              placeholder="输入 doc token、sheet token，或 https://.../drive/folder/..."
            />
            <select className="field" name="kind" defaultValue="doc">
              <option value="doc">飞书文档</option>
              <option value="sheet">飞书表格</option>
              <option value="folder">文件夹递归同步</option>
            </select>
            <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
              <button className="button-primary" type="submit">
                立即同步
              </button>
              <span className="chip">当前账号权限可见范围内执行</span>
            </div>
          </form>
        </section>

        <section className="card card-soft" style={{ padding: 22, display: "grid", gap: 14 }}>
          <div>
            <p className="eyebrow">Flow</p>
            <h2 style={{ margin: "8px 0 10px", fontSize: 28 }}>同步顺序</h2>
          </div>
          <div style={{ display: "grid", gap: 12 }}>
            {[
              "读取当前飞书登录态",
              "扫描目标文档或文件夹",
              "按更新时间判断是否跳过",
              "提取正文并写入本地知识库",
              "实时回传进度、失败原因和跳过数量"
            ].map((item, index) => (
              <div
                key={item}
                style={{
                  display: "flex",
                  gap: 14,
                  alignItems: "flex-start",
                  padding: 14,
                  borderRadius: 18,
                  border: "1px solid var(--line)",
                  background: "#fff"
                }}
              >
                <span className="nav-icon">{index + 1}</span>
                <div style={{ lineHeight: 1.65 }}>{item}</div>
              </div>
            ))}
          </div>
        </section>
      </div>

      <div style={{ marginTop: 20 }}>
        <DoctorPanel />
      </div>
    </AppShell>
  );
}

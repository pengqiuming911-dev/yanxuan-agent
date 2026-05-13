import Link from "next/link";
import type { ReactNode } from "react";

interface AppShellProps {
  active: "chat" | "admin";
  userName?: string;
  title: string;
  eyebrow: string;
  stats?: Array<{ label: string; value: string; live?: boolean }>;
  children: ReactNode;
}

export function AppShell({
  active,
  userName,
  title,
  eyebrow,
  stats = [],
  children
}: AppShellProps) {
  return (
    <main className="shell">
      <div className="app-frame">
        <aside className="sidebar">
          <div className="brand">
            <div className="brand-badge">K</div>
            <span>九月知识库</span>
          </div>

          <section className="sidebar-meta">
            <p className="eyebrow">Workspace</p>
            <strong>{userName ?? "Feishu Knowledge Agent"}</strong>
            <p className="muted" style={{ marginTop: 8, lineHeight: 1.6 }}>
              登录后会自动继承飞书权限，只返回你当前账号可访问的知识内容。
            </p>
          </section>

          <nav className="nav-list">
            <Link className={`nav-link ${active === "chat" ? "active" : ""}`} href="/chat">
              <span className="nav-label">
                <span className="nav-icon">问</span>
                <span>知识问答</span>
              </span>
            </Link>
            <Link className={`nav-link ${active === "admin" ? "active" : ""}`} href="/admin">
              <span className="nav-label">
                <span className="nav-icon">管</span>
                <span>知识同步</span>
              </span>
            </Link>
          </nav>

          <div className="sidebar-footer">
            <div className="sidebar-note">
              <strong>What&apos;s new</strong>
              默认支持飞书文档、飞书表格和文件夹同步，并带有增量同步与进度展示。
            </div>
            <form action="/api/auth/logout" method="post">
              <button className="logout-button" type="submit">
                退出登录
              </button>
            </form>
          </div>
        </aside>

        <section className="main-panel">
          <header className="topbar">
            <div className="topbar-title">
              <p className="eyebrow">{eyebrow}</p>
              <h1>{title}</h1>
            </div>
            {stats.length > 0 ? (
              <div className="topbar-stats">
                {stats.map((stat) => (
                  <div key={stat.label}>
                    {stat.live ? <span className="stat-dot" /> : null}
                    {stat.label}: <strong>{stat.value}</strong>
                  </div>
                ))}
              </div>
            ) : null}
          </header>

          <section className="content-panel">{children}</section>
        </section>
      </div>
    </main>
  );
}

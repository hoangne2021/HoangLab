"use client";
import React, { useEffect, useRef, useState } from "react";
import {
  Database,
  RefreshCw,
  Search,
  Download,
  FileSpreadsheet,
  Trash2,
  ShieldCheck,
  ChevronLeft,
  ChevronRight,
  HardDrive,
  LockKeyhole,
} from "lucide-react";
import { Lang, getT } from "./i18n";
import { api, fmt } from "./shared";

const TABLE_KEYS = [
  "users",
  "prediction_logs",
  "starred_items",
  "saved_samples",
  "catalog_movies",
  "catalog_neighbors",
] as const;

export default function DatabaseView({
  lang,
  isAdmin,
  engine,
  username,
  signIn,
}: {
  lang: Lang;
  engine?: string;
  isAdmin: boolean;
  username: string | null;
  signIn: (form: FormData) => Promise<void>;
}) {
  const t = getT(lang);
  const [overview, setOverview] = useState<any>(null);
  const [table, setTable] = useState<string>("users");
  const [rowsData, setRowsData] = useState<any>(null);
  const [q, setQ] = useState("");
  const [project, setProject] = useState("");
  const [offset, setOffset] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const limit = 20;
  const requestId = useRef(0);
  const online = engine === "blobs";

  async function loadOverview() {
    if (!isAdmin) return null;
    const ov = await api("db/overview");
    setOverview(ov);
    return ov;
  }

  async function loadRows(tbl = table, off = offset, query = q, proj = project) {
    if (!isAdmin) return;
    const serial = ++requestId.current;
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({
        limit: String(limit),
        offset: String(off),
        q: query,
        project: proj,
      });
      const res = await api(`db/table/${tbl}?${params.toString()}`);
      if (serial === requestId.current) setRowsData(res);
    } catch (e: any) {
      if (serial === requestId.current) { setRowsData(null); setError(e.message); }
    } finally {
      if (serial === requestId.current) setLoading(false);
    }
  }

  useEffect(() => {
    if (isAdmin) loadOverview().catch((e) => setError(e.message));
  }, [isAdmin]);

  useEffect(() => {
    if (isAdmin) loadRows(table, offset, q, project);
  }, [table, offset, project, isAdmin]);

  async function loginAdmin(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setError("");
    try {
      await signIn(new FormData(event.currentTarget));
    } catch (failure: any) {
      setError(online && failure.status === 401 ? t.db.cloudLoginError : failure.message);
    } finally {
      setSubmitting(false);
    }
  }

  function selectTable(next: string) {
    if (next !== table) {
      setQ("");
      setProject("");
      setTable(next);
      setOffset(0);
    }
  }

  if (!isAdmin) {
    return (
      <section className="workspace dbview">
        <div className="panel admin-lock-card">
          <span className="appicon">
            <LockKeyhole size={30} />
          </span>
          <h1>{t.db.title}</h1>
          <p>{username ? t.db.memberOnly : online ? t.db.cloudNote : t.db.adminOnlyDesc}</p>
          <form onSubmit={loginAdmin} className="admin-form" aria-label={t.db.openLogin}>
            <label>
              {t.account.username}
              <input name="name" autoComplete="username" autoCapitalize="none" spellCheck={false}
                defaultValue={online ? "admin" : ""} required minLength={3} maxLength={32} />
            </label>
            <label>
              {t.account.password}
              <input name="password" type="password" autoComplete="current-password"
                required minLength={10} maxLength={128} />
            </label>
            {error && <p className="err" role="alert">{error}</p>}
            <button type="submit" className="primary fill" disabled={submitting}>
              <Database size={18} /> {submitting ? t.workspace.loading : t.db.adminSubmit}
            </button>
          </form>
        </div>
      </section>
    );
  }

  function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    setOffset(0);
    loadRows(table, 0, q, project);
  }

  async function clearLogs() {
    if (online || !window.confirm(lang === "vi" ? "Xóa nhật ký của mọi tài khoản trên máy chủ này?" : "Delete prediction logs for all accounts on this server?")) return;
    setNotice("");
    try {
      await api("db/logs", undefined, "DELETE");
      setNotice(t.db.confirmClear);
      await loadOverview();
      setOffset(0);
      await loadRows("prediction_logs", 0, q, project);
    } catch (e: any) {
      setError(e.message);
    }
  }

  const formatCell = (col: string, val: any) => {
    if (val === null || val === undefined) return "—";
    if (col === "created_at" || col === "changed") {
      const d = new Date(Number(val) * 1000);
      return isNaN(d.getTime())
        ? String(val)
        : d.toLocaleString(lang === "vi" ? "vi-VN" : "en-US", {
            dateStyle: "short",
            timeStyle: "short",
          });
    }
    if (col === "latency_ms") return `${fmt(val, 2, lang)} ms`;
    if (typeof val === "string" && (val.startsWith("{") || val.startsWith("["))) {
      return <code className="db-json">{val}</code>;
    }
    return String(val);
  };

  const exportUrl = (format: "csv" | "json") => {
    const params = new URLSearchParams({ format, q, project });
    return `/api/db/export/${table}?${params.toString()}`;
  };

  const total = rowsData?.total || 0;

  return (
    <section className="workspace dbview">
      <div className="intro">
        <div className="db-icon-box">
          <Database size={34} />
        </div>
        <div>
          <small>{t.account.adminBadge} · {username}</small>
          <h1>{t.db.title}</h1>
          <p>{t.db.subtitle}</p>
        </div>
        <div className="tools">
          <button
            className="minor"
            onClick={() => {
              loadOverview().catch((e) => setError(e.message));
              loadRows(table, offset, q, project);
            }}
          >
            <RefreshCw size={16} />
            {t.db.refresh}
          </button>
        </div>
      </div>

      {overview && (
        <div className="db-cards">
          <div className="panel db-stat-card">
            <div className="pair">
              <small>{lang === "vi" ? "Kho dữ liệu" : "Storage"}</small>
              <HardDrive size={18} />
            </div>
            <h3>
              {online ? "Netlify Blobs" : overview.engine === "postgresql"
                ? t.db.enginePg
                : t.db.engineSqlite}
            </h3>
            <small>{online ? (lang === "vi" ? "Chỉ đọc và xuất dữ liệu" : "Read and export only") : overview.label}</small>
          </div>
          {overview.tables.slice(0, 4).map((tb: any) => (
            <button
              key={tb.name}
              type="button"
              className={`panel db-stat-card clickable ${table === tb.name ? "active" : ""}`}
              onClick={() => selectTable(tb.name)}
            >
              <div className="pair">
                <small>{(t.db.tables as any)[tb.name] || tb.name}</small>
                <span className="db-badge">{tb.source}</span>
              </div>
              <strong className="db-count">{fmt(tb.rows, 0, lang)}</strong>
              <small>{t.db.rowsTotal}</small>
            </button>
          ))}
        </div>
      )}

      <div className="panel db-panel">
        <div className="db-toolbar">
          <div className="chips">
            {TABLE_KEYS.map((k) => (
              <button
                key={k}
                type="button"
                aria-pressed={table === k}
                onClick={() => selectTable(k)}
              >
                {(t.db.tables as any)[k]}
              </button>
            ))}
          </div>
          <div className="db-actions-row">
            <a className="chipbtn" href={exportUrl("csv")} download>
              <FileSpreadsheet size={15} />
              {t.db.exportCsv}
            </a>
            <a className="chipbtn" href={exportUrl("json")} download>
              <Download size={15} />
              {t.db.exportJson}
            </a>
            {!online && table === "prediction_logs" && (
              <button type="button" className="chipbtn danger" onClick={clearLogs}>
                <Trash2 size={15} />
                {t.db.clearLogs}
              </button>
            )}
          </div>
        </div>

        <form className="db-filters" onSubmit={handleSearch}>
          <div className="search" style={{ flex: 1 }}>
            <Search />
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={t.db.searchPlaceholder}
            />
          </div>
          {(table === "prediction_logs" ||
            table === "saved_samples" ||
            table === "starred_items") && (
            <select
              value={project}
              onChange={(e) => {
                setProject(e.target.value);
                setOffset(0);
              }}
              style={{ width: "auto", minWidth: 140 }}
            >
              <option value="">{t.db.allProjects}</option>
              <option value="da1">DA1 · Iris</option>
              <option value="da2">DA2 · Wisconsin</option>
              <option value="da3">DA3 · AirScope</option>
              <option value="da4">DA4 · MovieMatch</option>
            </select>
          )}
          <button type="submit" className="primary" style={{ height: 42 }}>
            {t.db.refresh}
          </button>
        </form>

        <p className="db-privacy">
          <ShieldCheck size={16} />
          <span>{t.db.privacyNote}</span>
        </p>

        {notice && (
          <p className="db-notice-ok" role="status">
            {notice}
          </p>
        )}
        {error && (
          <p className="err" role="alert">
            {error}
          </p>
        )}

        <div className="db-table-wrap">
          {loading ? (
            <div className="empty center">{t.workspace.loading}</div>
          ) : rowsData && rowsData.rows.length > 0 ? (
            <table className="db-table">
              <thead>
                <tr>
                  {rowsData.columns.map((c: string) => (
                    <th key={c}>{c}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rowsData.rows.map((row: any[], rIdx: number) => (
                  <tr key={rIdx}>
                    {row.map((cell: any, cIdx: number) => (
                      <td key={cIdx}>{formatCell(rowsData.columns[cIdx], cell)}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <div className="empty">{t.db.empty}</div>
          )}
        </div>

        <div className="pair db-pager">
          <small>
            {total > 0
              ? `${offset + 1}–${Math.min(offset + limit, total)} / ${fmt(total, 0, lang)} ${t.db.rowsTotal}`
              : `0 ${t.db.rowsTotal}`}
          </small>
          <div className="chips">
            <button
              type="button"
              disabled={offset === 0}
              onClick={() => setOffset(Math.max(0, offset - limit))}
            >
              <ChevronLeft size={15} />
              {t.db.prev}
            </button>
            <button
              type="button"
              disabled={offset + limit >= total}
              onClick={() => setOffset(offset + limit)}
            >
              {t.db.next}
              <ChevronRight size={15} />
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}

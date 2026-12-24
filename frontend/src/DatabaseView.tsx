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
  Pencil,
  ExternalLink,
} from "lucide-react";
import DatabaseEditor, { type Selection } from "./DatabaseEditor";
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
  refreshSession,
}: {
  lang: Lang;
  engine?: string;
  isAdmin: boolean;
  username: string | null;
  signIn: (form: FormData) => Promise<void>;
  refreshSession: () => void;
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
  const [selected, select] = useState<Selection | null>(null);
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
      if (serial === requestId.current) {
        if (off > 0 && off >= res.total) {
          setOffset(Math.max(0, Math.floor((res.total - 1) / limit) * limit));
        } else setRowsData(res);
      }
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
      setRowsData(null);
      setNotice("");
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
    setNotice("");
    setOffset(0);
    if (!offset) loadRows(table, 0, q, project);
  }

  function chooseRow(row: any[], index: number, remove: boolean) {
    const record = Object.fromEntries(rowsData.columns.map((col: string, i: number) => [col, row[i]]));
    select({ table, row: record, revision: rowsData.revisions[index], remove });
    setNotice("");
  }

  function afterSave() {
    if (selected?.table === "users" && selected.row.name === username) refreshSession();
    setNotice(selected?.remove ? t.db.removed : t.db.saved);
    select(null);
    loadRows();
    loadOverview().catch(e => setError(e.message));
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
    if (col === "id" && typeof val === "string" && val.length > 16)
      return <details className="db-id"><summary>{val.slice(0, 8)}…</summary><code>{val}</code></details>;
    if (col === "locked") return <span className={val ? "db-locked" : "db-active"}>{val ? t.db.locked : t.db.active}</span>;
    if (col === "display_name" && !val) return "—";
    if (col === "created_at" || col === "changed" || col === "edited_at") {
      const d = new Date(Number(val) * 1000);
      return isNaN(d.getTime())
        ? String(val)
        : d.toLocaleString(lang === "vi" ? "vi-VN" : "en-US", {
            dateStyle: "short",
            timeStyle: "medium",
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
  const editable = online && Boolean(rowsData?.revisions);
  const headings: Record<string, string> = {
    name: t.account.username, actor: t.account.username, role: t.db.role, locked: t.db.status,
    display_name: t.db.displayName, input_json: t.db.input, output_json: t.db.output,
    created_at: t.db.createdAt, edited_at: t.db.editedAt, label: t.db.label, project: t.db.project,
  };
  const columns: string[] = rowsData?.columns || [];
  const visible = columns.filter(c => c !== "id");
  if (columns.includes("id")) visible.push("id");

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
            <small>{overview.label}</small>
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
        {online && (
          <details className="db-guide">
            <summary>{t.db.guide}</summary>
            <ol>
              <li>{t.db.guideCreate}</li>
              <li>{t.db.guideFind}</li>
              <li>{t.db.guideEdit}</li>
            </ol>
            <p>{t.db.guideOwner}</p>
            <a href="https://app.netlify.com/projects/hoanglab/blobs" target="_blank" rel="noreferrer">
              {t.db.guideLink} <ExternalLink size={15} />
            </a>
          </details>
        )}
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
              aria-label={t.db.searchPlaceholder}
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={t.db.searchPlaceholder}
            />
          </div>
          {(table === "prediction_logs" ||
            table === "saved_samples" ||
            table === "starred_items") && (
            <select
              aria-label={t.db.project}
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
            {t.db.search}
          </button>
        </form>

        <p className="db-privacy">
          <ShieldCheck size={16} />
          <span>{table.startsWith("catalog_") ? t.db.catalogLabel : t.db.privacyNote}</span>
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
                  {editable && <th scope="col">{t.db.actions}</th>}
                  {visible.map(c => (
                    <th key={c} scope="col" title={c}>{headings[c] || c}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rowsData.rows.map((row: any[], rIdx: number) => (
                  <tr key={rIdx}>
                    {editable && <td>
                      <div className="db-row-actions">
                        <button className="chipbtn" type="button" onClick={() => chooseRow(row, rIdx, false)}>
                          <Pencil size={15} />{t.db.edit}
                        </button>
                        {table !== "users" && <button type="button" className="delete-entry" onClick={() => chooseRow(row, rIdx, true)}>
                          <Trash2 size={15} />{t.history.remove}
                        </button>}
                      </div>
                    </td>}
                    {visible.map(c => (
                      <td key={c}>{formatCell(c, row[columns.indexOf(c)])}</td>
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
      {selected && username && <DatabaseEditor selected={selected} lang={lang} username={username}
        close={() => select(null)} saved={afterSave} />}
    </section>
  );
}

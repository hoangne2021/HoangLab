"use client";
import React, { useEffect, useState, useRef } from "react";
import {
  Flower2,
  Orbit,
  Wind,
  Clapperboard,
  House,
  LoaderCircle,
  ChevronDown,
  Bookmark,
  Undo2,
  Download,
  FileSpreadsheet,
  Printer,
  Star,
  History,
  Trash2,
  Minus,
  Plus,
  RotateCcw,
} from "lucide-react";
import { Lang, getT } from "./i18n";

export const projectIcons = [House, Flower2, Orbit, Wind, Clapperboard];

export const fmt = (x: any, k = 1, lang: Lang = "vi") =>
  x == null
    ? "—"
    : Number(x).toLocaleString(lang === "vi" ? "vi-VN" : "en-US", {
        maximumFractionDigits: k,
      });

export const pct = (v: number, lang: Lang = "vi") =>
  fmt(v * 100, 2, lang) + "%";

export async function api(
  path: string,
  body?: any,
  method = body ? "POST" : "GET",
  signal?: AbortSignal,
  expectedUser?: string,
) {
  const r = await fetch("/api/" + path, {
    method,
    credentials: "same-origin",
    cache: path.startsWith("session") || path.startsWith("db/") ? "no-store" : "default",
    body: body ? JSON.stringify(body) : undefined,
    headers: {
      ...(body ? { "Content-Type": "application/json" } : {}),
      "X-HoangLab-Request": "1",
      ...(expectedUser != null ? { "X-HoangLab-Account": expectedUser } : {}),
    },
    signal: signal || AbortSignal.timeout(16000),
  });
  const data: any = await r.json().catch(() => null);
  if (!r.ok || !data)
    throw Object.assign(new Error(
      data?.error ||
        data?.detail?.toString() ||
        "Không kết nối được dịch vụ. Hãy thử lại.",
    ), { status: r.status });
  return data;
}

export function useQuery(path: string, delay = 0) {
  const [state, set] = useState<any>({}),
    [retry, setRetry] = useState(0);
  useEffect(() => {
    if (!path) return;
    const ctrl = new AbortController();
    const id = setTimeout(
      () =>
        api(
          path,
          undefined,
          "GET",
          AbortSignal.any([ctrl.signal, AbortSignal.timeout(15000)]),
        )
          .then((data) => {
            if (!ctrl.signal.aborted) set({ path, data });
          })
          .catch((e) => {
            if (!ctrl.signal.aborted) set({ path, error: e.message });
          }),
      delay,
    );
    return () => {
      clearTimeout(id);
      ctrl.abort();
    };
  }, [path, retry, delay]);
  return {
    ...(state.path === path ? state : {}),
    reload: () => {
      set({});
      setRetry((n) => n + 1);
    },
  };
}

export function Wait({ q, lang = "vi" }: { q: any; lang?: Lang }) {
  const t = getT(lang);
  return q.error ? (
    <div role="alert" className="empty">
      <p>{q.error}</p>
      <button onClick={q.reload} className="minor">
        {t.workspace.retry}
      </button>
    </div>
  ) : (
    <div className="empty center" role="status">
      <LoaderCircle className="spin" />
      {t.workspace.loading}
    </div>
  );
}

export function Select({ children, label, ...props }: any) {
  return (
    <span className="select">
      <select aria-label={label} {...props}>
        {children}
      </select>
      <ChevronDown size={16} />
    </span>
  );
}

export function NumberStepper({
  id,
  name,
  value,
  min,
  max,
  step = 0.1,
  placeholder,
  required = true,
  ariaLabel,
  lang = "vi",
  onChangeValue,
  onFocus,
}: {
  id?: string;
  name?: string;
  value: any;
  min: number;
  max: number;
  step?: number;
  placeholder?: string;
  required?: boolean;
  ariaLabel?: string;
  lang?: Lang;
  onChangeValue: (val: number | "") => void;
  onFocus?: () => void;
}) {
  const t = getT(lang);
  const precision = Math.max(
    0,
    (String(step).split(".")[1] || "").length,
  );
  const factor = Math.pow(10, precision);

  function nudge(delta: number) {
    const base = Number.isFinite(Number(value)) && value !== "" ? Number(value) : min;
    const raw = Math.round((base + delta) * factor) / factor;
    const clamped = Math.max(min, Math.min(max, raw));
    onChangeValue(Number(clamped.toFixed(precision)));
  }

  return (
    <div className="stepper">
      <button
        type="button"
        className="stepbtn"
        aria-label={`${t.workspace.decrease} ${ariaLabel || name || ""}`}
        onClick={() => nudge(-step)}
      >
        <Minus size={14} />
      </button>
      <input
        id={id}
        name={name}
        type="number"
        inputMode="decimal"
        value={value}
        min={min}
        max={max}
        step={step}
        placeholder={placeholder}
        required={required}
        aria-label={ariaLabel}
        onFocus={onFocus}
        onChange={(e) =>
          onChangeValue(e.target.value === "" ? "" : +e.target.value)
        }
      />
      <button
        type="button"
        className="stepbtn"
        aria-label={`${t.workspace.increase} ${ariaLabel || name || ""}`}
        onClick={() => nudge(step)}
      >
        <Plus size={14} />
      </button>
    </div>
  );
}

export function useRun(tab: number, x: any, onDone?: (input: any, output: any) => void, user?: string) {
  const [result, set] = useState<any>(null),
    [busy, wait] = useState(false),
    [error, fail] = useState("");
  const key = JSON.stringify(x);
  async function run() {
    wait(true);
    fail("");
    try {
      const data = await api("da" + tab + "/predict", x, "POST", undefined, user || "");
      set({ data, key });
      if (onDone) onDone(x, data);
    } catch (e: any) {
      fail(e.message);
    } finally {
      wait(false);
    }
  }
  return { result: result?.key === key ? result.data : null, run, busy, error };
}

export function Run({
  state,
  label,
  lang = "vi",
}: {
  state: any;
  label?: string;
  lang?: Lang;
}) {
  const t = getT(lang);
  return (
    <>
      <button className="primary fill" type="submit" disabled={state.busy}>
        {state.busy ? (
          <>
            <LoaderCircle className="spin" />
            {t.workspace.computing}
          </>
        ) : (
          label
        )}
      </button>
      {state.error && (
        <div className="err" role="alert">
          {state.error}
        </div>
      )}
    </>
  );
}

export function AnimatedNumber({
  value,
  decimals = 1,
  suffix = "",
  lang = "vi",
}: {
  value: number | null | undefined;
  decimals?: number;
  suffix?: string;
  lang?: Lang;
}) {
  const [display, setDisplay] = useState<number>(value ?? 0);
  useEffect(() => {
    if (value == null || !Number.isFinite(value)) return;
    const reduced =
      document.documentElement.dataset.motion === "reduced" ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) {
      setDisplay(value);
      return;
    }
    const start = display;
    const diff = value - start;
    if (Math.abs(diff) < 1e-6) {
      setDisplay(value);
      return;
    }
    const duration = 420;
    const t0 = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const p = Math.min(1, (now - t0) / duration);
      const ease = 1 - Math.pow(1 - p, 3);
      setDisplay(start + diff * ease);
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  if (value == null || !Number.isFinite(value)) return <>—</>;
  return (
    <>
      {fmt(display, decimals, lang)}
      {suffix}
    </>
  );
}

export interface HistoryItem {
  id: number | string;
  label: string;
  input: any;
  output: any;
  starred?: boolean;
  created_at: number;
  edited_at?: number;
}

// Non-HTTPS local network previews may not expose randomUUID.
function localId() {
  return Array.from(crypto.getRandomValues(new Uint32Array(4))).join("-");
}

function lsRead(key: string): HistoryItem[] {
  try {
    const items = JSON.parse(localStorage.getItem(key) || "[]");
    return Array.isArray(items) ? items : [];
  } catch {
    return [];
  }
}

export function Save({
  tab,
  user,
  value,
  starValue = value,
  currentLabel,
  currentOutput,
  recentEvent,
  apply,
  login,
  disabled = false,
  lang = "vi",
}: any) {
  const t = getT(lang);
  const path = "da" + tab + "/saved";
  const lsHistKey = `hoanglab_hist_da${tab}`;
  const lsStarKey = `hoanglab_stars_da${tab}`;

  const [saved, set] = useState<any>(null),
    [busy, wait] = useState(false),
    [message, notify] = useState("");
  const [filter, setFilter] = useState<"all" | "starred" | "recent">("all");
  const [stars, setStars] = useState<HistoryItem[]>([]);
  const [history, setHistory] = useState<HistoryItem[]>([]);

  const [total, setTotal] = useState(0);
  const [limit, setLimit] = useState(30);
  const [revision, reload] = useState(0);
  const [readError, setReadError] = useState("");
  const [loading, setLoading] = useState(!!user);
  const [pending, confirm] = useState<HistoryItem | "project" | "account" | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const lastEvent = useRef<any>(null);
  const refreshLists = () => reload(n => n + 1);
  const request = (target: string, body?: any, method?: string, signal?: AbortSignal) =>
    api(target, body, method, signal, user);

  useEffect(() => {
    if (!user) return;
    const ctrl = new AbortController();
    request(path, undefined, "GET", ctrl.signal)
      .then(x => { if (!ctrl.signal.aborted) set(x.item); })
      .catch(() => { if (!ctrl.signal.aborted) notify(t.workspace.savedReadError); });
    return () => ctrl.abort();
  }, [user, path]);

  useEffect(() => {
    if (!user) {
      const readLocal = () => {
        const rows = lsRead(lsHistKey);
        setHistory(rows);
        setTotal(rows.length);
        setStars(lsRead(lsStarKey).map(s => ({ ...s, starred: true })));
      };
      readLocal();
      window.addEventListener("storage", readLocal);
      return () => window.removeEventListener("storage", readLocal);
    }
    const ctrl = new AbortController();
    setLoading(true);
    request(`da${tab}/history?limit=${limit}`, undefined, "GET",
      AbortSignal.any([ctrl.signal, AbortSignal.timeout(16000)]))
      .then(res => {
        if (ctrl.signal.aborted) return;
        setStars(res.stars.map((s: HistoryItem) => ({ ...s, starred: true })));
        setHistory(res.history);
        setTotal(res.total);
        setReadError("");
      })
      .catch(e => {
        if (ctrl.signal.aborted) return;
        setStars([]);
        setHistory([]);
        setTotal(0);
        setReadError(e.message);
      })
      .finally(() => { if (!ctrl.signal.aborted) setLoading(false); });
    return () => ctrl.abort();
  }, [user, tab, revision, limit]);

  useEffect(() => {
    if (!recentEvent || lastEvent.current === recentEvent) return;
    lastEvent.current = recentEvent;
    notify("");
    if (!user) {
      const next = {
        id: localId(),
        label: recentEvent.label,
        input: recentEvent.input,
        output: recentEvent.output,
        created_at: Math.floor(Date.now() / 1000),
      };
      try {
        localStorage.setItem(lsHistKey, JSON.stringify([next, ...lsRead(lsHistKey)].slice(0, 25)));
      } catch {
        notify(t.history.writeError);
      }
    }
    refreshLists();
  }, [recentEvent]);

  useEffect(() => {
    if (pending) dialog.current?.showModal();
    else dialog.current?.close();
  }, [pending]);

  async function removeHistory() {
    if (!pending || busy) return;
    wait(true);
    const one = typeof pending === "object";
    try {
      if (user) {
        const endpoint = pending === "account" ? "history" :
          `da${tab}/history` + (one ? "/" + pending.id : "");
        await request(endpoint, undefined, "DELETE");
      } else if (one) {
        const rows = lsRead(lsHistKey).filter(row => row.id !== pending.id);
        localStorage.setItem(lsHistKey, JSON.stringify(rows));
      } else if (pending === "project") {
        localStorage.removeItem(lsHistKey);
      } else {
        for (const n of [1, 2, 3, 4]) localStorage.removeItem(`hoanglab_hist_da${n}`);
      }
      notify(t.history.deleted);
    } catch (e: any) {
      notify(e.message || t.history.writeError);
    } finally {
      confirm(null);
      refreshLists();
      wait(false);
    }
  }

  const match = !!saved && JSON.stringify(saved) === JSON.stringify(value);
  async function action() {
    if (!user) return login();
    wait(true);
    try {
      const x = await request(path, value);
      set(x.item);
      notify(t.workspace.savedSuccess);
    } catch (e: any) {
      notify(e.message);
    } finally {
      wait(false);
    }
  }

  const isStarredInput = (inp: any) =>
    stars.some((s) => JSON.stringify(s.input) === JSON.stringify(inp));

  async function toggleStar(label: string, inp: any, out: any) {
    if (busy) return;
    wait(true);
    notify("");
    const existing = stars.find(s => JSON.stringify(s.input) === JSON.stringify(inp));
    try {
      if (user) {
        if (existing) await request(`da${tab}/stars/${existing.id}`, undefined, "DELETE");
        else await request(`da${tab}/stars`, { label: label.slice(0, 120), input: inp, output: out || {} });
      } else {
        const item = { id: localId(), label, input: inp, output: out || {},
          starred: true, created_at: Math.floor(Date.now() / 1000) };
        const next = existing ? stars.filter(s => s.id !== existing.id) : [item, ...stars].slice(0, 50);
        localStorage.setItem(lsStarKey, JSON.stringify(next));
      }
      refreshLists();
    } catch (e: any) {
      notify(e.message || t.history.writeError);
    } finally {
      wait(false);
    }
  }

  const summarize = (item: HistoryItem) => {
    if (item.label) return item.label;
    const o = item.output || {};
    if (tab === 1) return `${o.species || "Iris"} · ${JSON.stringify(item.input?.x || [])}`;
    if (tab === 2) return `${o.diagnosis || "Cell"} (${fmt((o.p?.[o.label] || 0) * 100, 1, lang)}%)`;
    if (tab === 3) return `Station #${(item.input?.station ?? 0) + 1} · H${(item.input?.hour ?? 0) + 1} → ${fmt(o.forecast, 1, lang)} µg/m³`;
    return `${o.movie || "Movie #" + item.input?.id} (Top ${item.input?.limit ?? 10})`;
  };

  const unmatchedStars = stars.filter(s => !history.some(h =>
    JSON.stringify(s.input) === JSON.stringify(h.input)));
  const mergedRows = filter === "starred" ? stars : filter === "recent" ? history :
    [...history, ...unmatchedStars];
  const currentStarred = isStarredInput(starValue);
  const scope = user || t.history.thisBrowser;
  const question = pending === "account" ? t.history.confirmAll :
    pending === "project" ? t.history.confirmProject : t.history.confirmOne;
  const projectName = t.projects[tab].name;

  return (
    <div className="history-wrap">
      <div className="savebar">
        <button
          className="minor"
          disabled={busy || disabled || match}
          onClick={action}
        >
          <Bookmark size={16} fill={match ? "currentColor" : "none"} />
          {match
            ? t.workspace.saved
            : saved
              ? t.workspace.updateSaved
              : t.workspace.save}
        </button>
        {saved && !match && (
          <button className="minor" onClick={() => apply(saved)}>
            <Undo2 size={16} />
            {t.workspace.loadSaved}
          </button>
        )}
        <button
          type="button"
          disabled={busy || loading}
          className={`minor star-cta ${currentStarred ? "active" : ""}`}
          onClick={() =>
            toggleStar(
              currentLabel || `DA${tab} sample`,
              starValue,
              currentOutput || {},
            )
          }
        >
          <Star size={16} fill={currentStarred ? "currentColor" : "none"} />
          {currentStarred ? t.history.starred : t.history.starCurrent}
        </button>
        <small role="status">
          {message ||
            (user ? t.history.syncAccount : t.history.localMode)}
        </small>
      </div>

      <div className="panel history-panel">
        <div className="pair" style={{ flexWrap: "wrap", gap: 10 }}>
          <div className="history-head">
            <History size={18} />
            <h3>{t.history.title}</h3>
          </div>
          <div className="chips">
            <button
              type="button"
              aria-pressed={filter === "all"}
              onClick={() => setFilter("all")}
            >
              {t.history.filterAll}
            </button>
            <button
              type="button"
              aria-pressed={filter === "starred"}
              onClick={() => setFilter("starred")}
            >
              <Star size={14} fill={filter === "starred" ? "currentColor" : "none"} />
              {t.history.filterStarred} ({stars.length})
            </button>
            <button
              type="button"
              aria-pressed={filter === "recent"}
              onClick={() => setFilter("recent")}
            >
              {t.history.filterRecent} ({total})
            </button>
          </div>
        </div>
        <div className="history-actions">
          <small>{scope} · {projectName}</small>
          <button type="button" disabled={busy || loading || !total} onClick={() => confirm("project")}>
            <Trash2 /> {t.history.clearHistory} {projectName}
          </button>
          <button type="button" disabled={busy || loading || !!readError} onClick={() => confirm("account")}>
            {t.history.clearAll}
          </button>
        </div>
        <dialog ref={dialog} className="confirm-history" aria-labelledby="history-question"
          onCancel={() => confirm(null)}>
          <h3 id="history-question">{question.replace("{model}", projectName)}</h3>
          <p>{scope}{pending !== "account" && " · " + projectName}</p>
          {pending && typeof pending === "object" && <p>{summarize(pending)}</p>}
          <p>{t.history.irreversible}</p>
          <div className="history-actions">
            <button className="minor" type="button" disabled={busy} onClick={() => confirm(null)}>
              {t.account.cancel}
            </button>
            <button className="primary" type="button" disabled={busy} onClick={removeHistory}>
              {t.history.remove}
            </button>
          </div>
        </dialog>
        {readError ? <div role="alert">{readError} <button type="button" className="minor" onClick={refreshLists}>{t.workspace.retry}</button></div>
          : loading && !mergedRows.length ? <small role="status">{t.workspace.loading}</small>
          : mergedRows.length > 0 ? (
          <div className="history-list">
            {mergedRows.map((item) => {
              const starred = item.starred || isStarredInput(item.input);
              const d = new Date((item.created_at || 0) * 1000);
              return (
                <div key={(item.starred ? "star-" : "prediction-") + item.id} className="history-row">
                  <button
                    type="button"
                    className={`star-icon-btn ${starred ? "on" : ""}`}
                    disabled={busy || loading}
                    aria-pressed={!!starred}
                    aria-label={starred ? t.history.unstar : t.history.starCurrent}
                    onClick={() =>
                      toggleStar(summarize(item), item.input, item.output)
                    }
                  >
                    <Star size={16} fill={starred ? "currentColor" : "none"} />
                  </button>
                  <div className="history-meta">
                    <b>{summarize(item)}</b>
                    <small>
                      {item.starred && t.history.starred + " · "}
                      {item.edited_at && (lang === "vi" ? "Quản trị viên đã sửa · " : "Edited by admin · ")}
                      {!isNaN(d.getTime())
                        ? d.toLocaleString(lang === "vi" ? "vi-VN" : "en-US", {
                            timeStyle: "medium",
                            dateStyle: "short",
                          })
                        : ""}
                    </small>
                  </div>
                  <button
                    type="button"
                    className="chipbtn"
                    onClick={() => apply(item.input)}
                  >
                    <RotateCcw size={13} />
                    {t.history.apply}
                  </button>
                  {!item.starred && (
                    <button type="button" className="delete-entry" disabled={busy || loading}
                      title={t.history.deleteOne} aria-label={t.history.deleteOne + " · " + summarize(item)}
                      onClick={() => confirm(item)}>
                      <Trash2 size={16} />
                    </button>
                  )}
                </div>
              );
            })}
            {filter !== "starred" && history.length < total && (
              <button type="button" className="minor" disabled={loading}
                onClick={() => setLimit(n => Math.min(n + 30, 2000))}>
                {t.history.more} ({history.length}/{total})
              </button>
            )}
          </div>
        ) : (
          <small>
            {filter === "starred" ? t.history.emptyStars : t.history.emptyAll}
          </small>
        )}
      </div>
    </div>
  );
}

export function Bars({
  p,
  names,
  lang = "vi",
}: {
  p: number[];
  names: string[];
  lang?: Lang;
}) {
  return (
    <div className="scores">
      {names.map((n: string, i: number) => (
        <div key={n}>
          <div className="pair">
            <span>{n}</span>
            <b>{pct(p[i], lang)}</b>
          </div>
          <div className="rail">
            <div style={{ width: Math.max(0, Math.min(100, p[i] * 100)) + "%" }} />
          </div>
        </div>
      ))}
    </div>
  );
}

function downloadBlob(content: string, filename: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function ExportBar({
  filename,
  payload,
  rows,
  lang = "vi",
}: {
  filename: string;
  payload: any;
  rows: Record<string, any>[];
  lang?: Lang;
}) {
  const t = getT(lang);
  function exportCsv() {
    if (!rows.length) return;
    const cols = Object.keys(rows[0]);
    const esc = (v: any) => {
      const s = v == null ? "" : String(v);
      return /[",\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
    };
    const lines = [
      cols.join(","),
      ...rows.map((r) => cols.map((c) => esc(r[c])).join(",")),
    ];
    downloadBlob(
      "\ufeff" + lines.join("\n"),
      `${filename}.csv`,
      "text/csv;charset=utf-8",
    );
  }
  function exportJson() {
    downloadBlob(
      JSON.stringify(
        {
          app: "HoangLab",
          exported_at: new Date().toISOString(),
          ...payload,
        },
        null,
        2,
      ),
      `${filename}.json`,
      "application/json;charset=utf-8",
    );
  }
  return (
    <div className="exportbar">
      <span className="exportlabel">{t.workspace.exportTitle}:</span>
      <button type="button" className="chipbtn" onClick={exportJson}>
        <Download size={15} />
        {t.workspace.exportJson}
      </button>
      <button type="button" className="chipbtn" onClick={exportCsv}>
        <FileSpreadsheet size={15} />
        {t.workspace.exportCsv}
      </button>
      <button
        type="button"
        className="chipbtn"
        onClick={() => window.print()}
      >
        <Printer size={15} />
        {t.workspace.printPdf}
      </button>
    </div>
  );
}

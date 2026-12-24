import React, { useEffect, useRef, useState } from "react";
import { Lang, getT } from "./i18n";
import { api, useQuery } from "./shared";

export type Selection = {
  table: string;
  row: Record<string, any>;
  revision: string;
  remove: boolean;
};

export default function DatabaseEditor({ selected, lang, username, close, saved }: {
  selected: Selection;
  lang: Lang;
  username: string;
  close: () => void;
  saved: () => void;
}) {
  const { table, row, revision, remove } = selected;
  const t = getT(lang);
  const d = t.db;
  const dialog = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const user = table === "users", sample = table === "saved_samples";
  const star = table === "starred_items", log = table === "prediction_logs";
  const project = row.project;
  const actor = user ? row.name : row.actor;
  const input = sample || log ? JSON.parse(row.input_json) : null;
  const needsInfo = !remove && input && ["da2", "da3"].includes(project);
  const info = useQuery(needsInfo ? project + "/info" : "");
  const values = info.data;
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);

  const vector = project === "da1" || (project === "da2" && log);
  function readChanges(form: FormData) {
    const number = (key: string) => Number(form.get(key));
    if (user) return { displayName: form.get("displayName"), locked: form.get("locked") === "true" };
    if (star) return { label: form.get("label") };
    if (vector) return { input: { x: input.x.map((_: number, i: number) => number("x" + i)) } };
    if (project === "da3") return { input: {
      station: number("station"), hour: number("hour") - 1,
      ...(log ? { value: form.get("value") === "" ? null : number("value") } : {}),
    } };
    return { input: { id: number("id"), ...(log ? { limit: number("limit") } : {}) } };
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError("");
    try {
      await api("db/" + (remove ? "remove" : "edit") + "/" + table, {
        actor, revision, project, id: row.id,
        ...(!remove ? { changes: readChanges(form) } : {}),
      }, "POST", undefined, username);
      saved();
    } catch (err: any) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <dialog ref={dialog} className="db-editor" aria-labelledby="db-edit-title"
      onCancel={e => { e.preventDefault(); if (!busy) close(); }}>
      <form onSubmit={submit}>
        <div>
          <small>{actor} {project && " · " + project.toUpperCase()}</small>
          <h2 id="db-edit-title">{remove ? d.removeRow : d.editRow}</h2>
          <p>{(d.tables as any)[table]}{row.created_at && " · " + new Date(row.created_at * 1000).toLocaleString(lang === "vi" ? "vi-VN" : "en-US")}</p>
        </div>
        {remove ? <>
          <code className="db-preview">{star ? row.label : row.input_json}</code>
          <p>{d.removeWarning}</p>
        </> : user ? <>
          <label>{d.displayName}
            <input name="displayName" maxLength={60} defaultValue={row.display_name} placeholder={actor} />
          </label>
          {row.role !== "admin" && <>
            <label>{d.status}
              <select name="locked" defaultValue={String(row.locked)}>
                <option value="false">{d.active}</option>
                <option value="true">{d.locked}</option>
              </select>
            </label>
            <p>{d.lockHint}</p>
          </>}
          <p>{d.accountHint}</p>
        </> : star ? <label>{d.label}
          <input name="label" required maxLength={120} defaultValue={row.label} />
        </label> : needsInfo && !values ? <p>{info.error || t.workspace.loading}</p> : <>
          {log && <p>{d.recompute}</p>}
          {vector ? <div className="db-fields">
            {input.x.map((v: number, i: number) => {
              const iris = project === "da1";
              const [min, max] = iris ? [0.1, [10, 6, 9, 4][i]] : values.bounds[i];
              return <label key={i}>
                {iris ? t.iris.features[i] + " (cm)" : t.cells.features[i % 10] + " · " + t.cells.groups[Math.floor(i / 10)]}
                <input type="number" step="any" name={"x" + i} required min={min} max={max} defaultValue={v} />
              </label>;
            })}
          </div> : project === "da2" ? <label>{d.caseId}
            <select name="id" defaultValue={input.id} required>
              {values.cases.map((sample: any) => <option key={sample.id} value={sample.id}>{sample.id}</option>)}
            </select>
          </label> : project === "da3" ? <>
            <label>{t.air.station}
              <select name="station" defaultValue={input.station} required>
                {values.names.map((station: string, i: number) => <option key={i} value={i}>{station}</option>)}
              </select>
            </label>
            <label>{t.air.hourLabel} (1–168)
              <input type="number" name="hour" required min="1" max="168" defaultValue={input.hour + 1} />
            </label>
            {log && <label>PM2.5 (µg/m³)
              <input type="number" step="any" name="value" min="0" max="1000" placeholder={d.defaultPm} defaultValue={input.value ?? ""} />
            </label>}
          </> : <>
            <label>{d.movieId}
              <input type="number" name="id" min="1" max="999999" required defaultValue={input.id} />
            </label>
            {log && <label>{d.limit}
              <input type="number" name="limit" min="1" max="20" required defaultValue={input.limit ?? 10} />
            </label>}
          </>}
        </>}
        <div className="db-edit-footer">
          {error && <p className="err" role="alert">{error}</p>}
          <div className="db-row-actions">
            <button type="button" className="minor" onClick={close} disabled={busy}>{t.account.cancel}</button>
            <button type="submit" className={"primary" + (remove ? " db-destructive" : "")}
              disabled={busy || Boolean(needsInfo && !values)}>
              {busy ? t.workspace.loading : remove ? d.confirmRemove : d.save}
            </button>
          </div>
        </div>
      </form>
    </dialog>
  );
}

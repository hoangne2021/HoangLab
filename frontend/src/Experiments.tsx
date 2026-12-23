"use client";
import React, { useState, useEffect } from "react";
import {
  Play,
  Pause,
  RotateCcw,
  Search,
  ChevronRight,
  Radio,
  Shuffle,
  AlertTriangle,
  CheckCircle2,
  Rewind,
  FastForward,
  SkipBack,
} from "lucide-react";
import { Lang, getT } from "./i18n";
import {
  api,
  AnimatedNumber,
  Bars,
  ExportBar,
  fmt,
  NumberStepper,
  pct,
  Save,
  Select,
  useQuery,
  useRun,
  Wait,
  Run,
} from "./shared";

const species = ["Setosa", "Versicolor", "Virginica"];
const examples = [
  [5.1, 3.5, 1.4, 0.2],
  [6.4, 3.2, 4.5, 1.5],
  [6.3, 3.3, 6, 2.5],
];
const limits = [10, 6, 9, 4];

export function Iris({ info, lang = "vi", ...auth }: any) {
  const t = getT(lang);
  const [x, update] = useState<any[]>(examples[0]),
    [recentEvent, setRecentEvent] = useState<any>(null),
    entry = { x },
    state = useRun(1, entry, (inp, out) => {
      setRecentEvent({
        label: `Iris ${species[out.label]} (${fmt(out.confidence * 100, 1, lang)}%) · [${inp.x.join(", ")}]`,
        input: inp,
        output: out,
        ts: Date.now(),
      });
    }, auth.user),
    y = state.result;

  const exportRows = y
    ? [
        {
          sepal_length_cm: x[0],
          sepal_width_cm: x[1],
          petal_length_cm: x[2],
          petal_width_cm: x[3],
          predicted_species: species[y.label],
          p_setosa: y.p[0],
          p_versicolor: y.p[1],
          p_virginica: y.p[2],
          confidence: y.confidence,
          margin: y.margin,
        },
      ]
    : [];

  return (
    <>
      <div className="panes">
        <form
          className="panel"
          onSubmit={(e) => {
            e.preventDefault();
            state.run();
          }}
        >
          <h2>
            {t.iris.title} <small>{t.iris.unit}</small>
          </h2>
          <div className="chips">
            {species.map((s, i) => (
              <button
                key={s}
                type="button"
                onClick={() => update(examples[i])}
                aria-pressed={String(x) === String(examples[i])}
              >
                {s}
              </button>
            ))}
          </div>
          {t.iris.features.map((name, i) => {
            const setVal = (v: number | "") =>
              update(x.map((cur, j) => (j === i ? v : cur)));
            return (
              <div key={i} className="slider">
                <label htmlFor={"x" + i}>{name}</label>
                <NumberStepper
                  id={"x" + i}
                  name={"x" + i}
                  value={x[i]}
                  min={0.1}
                  max={limits[i]}
                  step={0.1}
                  ariaLabel={name}
                  lang={lang}
                  onChangeValue={setVal}
                />
                <input
                  type="range"
                  name={"range" + i}
                  min=".1"
                  max={limits[i]}
                  value={x[i] || 0.1}
                  step=".1"
                  onChange={(e) => setVal(+e.target.value)}
                  aria-label={name + " " + t.iris.inCm}
                />
              </div>
            );
          })}
          <Run state={state} label={t.iris.submit} lang={lang} />
        </form>
        <section className="panel outcome" aria-live="polite">
          {y ? (
            <>
              <div className="resulthead anim-pop">
                <img
                  alt={"Iris " + species[y.label]}
                  src={"/assets/anh_" + species[y.label].toLowerCase() + ".jpg"}
                  width="96"
                  height="96"
                />
                <div>
                  <small>{t.iris.outcomeSmall}</small>
                  <h2>Iris {species[y.label]}</h2>
                  <div className="badge-row">
                    <span className="pill-metric">
                      {t.iris.confidence}:{" "}
                      <b>
                        <AnimatedNumber
                          value={(y.confidence ?? Math.max(...y.p)) * 100}
                          decimals={2}
                          suffix="%"
                          lang={lang}
                        />
                      </b>
                    </span>
                    {y.margin != null && (
                      <span className="pill-metric subtle">
                        {t.iris.margin}: +{pct(y.margin, lang)}
                      </span>
                    )}
                  </div>
                </div>
              </div>
              <Bars p={y.p} names={species} lang={lang} />
              <p>{t.iris.probNote}</p>

              {y.centroid_distances && (
                <div className="extra-box">
                  <h4>{t.iris.centroidTitle}</h4>
                  <table className="mini-table">
                    <thead>
                      <tr>
                        <th>{t.iris.speciesCol}</th>
                        <th>{t.iris.distCol}</th>
                        <th>{t.iris.scoreCol}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {species.map((sp, i) => (
                        <tr key={sp} className={i === y.label ? "hi" : ""}>
                          <td>{sp}</td>
                          <td>{fmt(y.centroid_distances[i], 3, lang)}</td>
                          <td>{fmt(y.decision_scores?.[i], 3, lang)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              <ExportBar
                filename={`hoanglab_da1_iris_${species[y.label].toLowerCase()}`}
                payload={{ project: "da1", input: entry, output: y }}
                rows={exportRows}
                lang={lang}
              />
            </>
          ) : (
            <>
              <div className="illustration art" />
              <h2>{t.iris.emptyTitle}</h2>
              <p>{t.iris.emptyDesc}</p>
            </>
          )}
          <div className="statline">
            <span>{t.iris.avgAcc}</span>
            <b>{pct(info.accuracy, lang)}</b>
          </div>
        </section>
      </div>
      <Save
        tab={1}
        value={entry}
        currentLabel={
          y
            ? `Iris ${species[y.label]} · [${x.join(", ")}]`
            : `Iris [${x.join(", ")}]`
        }
        currentOutput={y}
        recentEvent={recentEvent}
        apply={(v: any) => {
          if (v?.x) update(v.x);
        }}
        lang={lang}
        {...auth}
      />
    </>
  );
}

export function Cells({ info, lang = "vi", ...auth }: any) {
  const t = getT(lang);
  const [idx, select] = useState(0),
    c = info.cases[idx],
    [values, set] = useState<any[]>(c.x),
    [recentEvent, setRecentEvent] = useState<any>(null);
  const state = useRun(2, { x: values }, (inp, out) => {
    const editedFlag = String(inp.x) !== String(c.x);
    setRecentEvent({
      label: `${editedFlag ? t.cells.editedSample : t.cells.samplePrefix + c.id} → ${t.cells.labels[out.label]} (${fmt(out.confidence * 100, 1, lang)}%)`,
      input: inp,
      output: out,
      ts: Date.now(),
    });
  }, auth.user),
    y = state.result;
  const [group, groupSet] = useState(0),
    [problem, report] = useState(""),
    edited = String(values) !== String(c.x);

  const pick = (i: number) => {
    report("");
    select(i);
    set(info.cases[i].x);
  };

  function validate() {
    const bad = values.findIndex(
      (v, i) =>
        !Number.isFinite(v) || v < info.bounds[i][0] || v > info.bounds[i][1],
    );
    if (bad >= 0) {
      groupSet(Math.floor(bad / 10));
      report(
        t.cells.features[bad % 10] +
          t.cells.rangeErr +
          info.bounds[bad].join(" – ") +
          ".",
      );
      return;
    }
    report("");
    state.run();
  }

  function choose(id: number) {
    const i = info.cases.findIndex((item: any) => item.id === id);
    if (i >= 0) pick(i);
  }

  const riskText =
    y?.risk_level === "high"
      ? t.cells.riskHigh
      : y?.risk_level === "moderate"
        ? t.cells.riskMod
        : t.cells.riskLow;

  const exportRows = y
    ? [
        {
          sample_id: edited ? "custom" : c.id,
          actual_label: edited ? "N/A" : t.cells.labels[c.actual],
          predicted_label: t.cells.labels[y.label],
          p_malignant: y.p[0],
          p_benign: y.p[1],
          decision_margin: y.decision_margin,
          risk_level: y.risk_level,
          top_feature: y.top_features?.[0]?.name,
          top_feature_z: y.top_features?.[0]?.z,
        },
      ]
    : [];

  return (
    <>
      <p className="notice">{t.cells.notice}</p>
      <div className="panes">
        <form
          className="panel"
          onSubmit={(e) => {
            e.preventDefault();
            validate();
          }}
        >
          <div className="pair">
            <h2>{t.cells.sampleHeading}</h2>
            <Select
              label={t.cells.selectSample}
              value={idx}
              onChange={(e: any) => pick(+e.target.value)}
            >
              {info.cases.map((v: any, i: number) => (
                <option key={i} value={i}>
                  {t.cells.samplePrefix}
                  {v.id}
                </option>
              ))}
            </Select>
          </div>
          <div className="chips">
            <button
              type="button"
              onClick={() =>
                pick((idx + 1 + Math.floor(Math.random() * 113)) % 114)
              }
            >
              <Shuffle />
              {t.cells.random}
            </button>
            <button type="button" onClick={() => choose(73)}>
              {t.cells.missed}
            </button>
            <button type="button" onClick={() => choose(541)}>
              {t.cells.falseAlarm}
            </button>
            <button
              type="button"
              title={t.cells.restore}
              aria-label={t.cells.restore}
              onClick={() => pick(idx)}
            >
              <RotateCcw />
            </button>
          </div>
          <div className="groups">
            {t.cells.groups.map((g, i) => (
              <button
                type="button"
                key={i}
                aria-pressed={group === i}
                onClick={() => groupSet(i)}
              >
                {g}
              </button>
            ))}
          </div>
          <div className="features">
            {t.cells.features.map((s, j) => {
              const i = group * 10 + j,
                b = info.bounds[i];
              const step = Number(((b[1] - b[0]) / 100).toPrecision(1)) || 0.01;
              return (
                <div key={i} className="feat-cell" title={info.keys[i] + " · " + b.join(" – ")}>
                  <label htmlFor={"feature" + i}>{s}</label>
                  <NumberStepper
                    id={"feature" + i}
                    name={"feature" + i}
                    value={values[i]}
                    min={b[0]}
                    max={b[1]}
                    step={step}
                    ariaLabel={s}
                    lang={lang}
                    onChangeValue={(nv) =>
                      set(values.map((x, k) => (k === i ? nv : x)))
                    }
                  />
                </div>
              );
            })}
          </div>
          {problem && (
            <span role="alert" className="err">
              {problem}
            </span>
          )}
          <Run state={state} label={t.cells.submit} lang={lang} />
        </form>
        <section className="panel outcome" aria-live="polite">
          {y ? (
            <>
              <div className="pair anim-pop">
                <div>
                  <small>
                    SVM RBF ·{" "}
                    {edited
                      ? t.cells.editedSample
                      : t.cells.samplePrefix + c.id}
                  </small>
                  <h2 className="big">{t.cells.labels[y.label]}</h2>
                </div>
                <span className={`risk-badge ${y.risk_level || "low"}`}>
                  {y.risk_level === "high" ? (
                    <AlertTriangle size={15} />
                  ) : (
                    <CheckCircle2 size={15} />
                  )}
                  {riskText}
                </span>
              </div>
              <Bars names={[...t.cells.labels]} p={y.p} lang={lang} />
              <p>
                {edited ? (
                  t.cells.editedNote
                ) : (
                  <>
                    {t.cells.actualLabel} <b>{t.cells.labels[c.actual]}</b>.{" "}
                    {c.actual === y.label
                      ? t.cells.predRight
                      : t.cells.predWrong}
                  </>
                )}
              </p>

              {y.top_features && (
                <div className="extra-box">
                  <div className="pair" style={{ marginBottom: 8 }}>
                    <h4>{t.cells.topFeaturesTitle}</h4>
                    {y.decision_margin != null && (
                      <small>
                        {t.cells.decisionMargin}:{" "}
                        <b>{fmt(y.decision_margin, 3, lang)}</b>
                      </small>
                    )}
                  </div>
                  <div className="zbars">
                    {y.top_features.map((f: any) => {
                      const w = Math.min(100, (Math.abs(f.z) / 4) * 100);
                      return (
                        <div key={f.name} className="zbar-row">
                          <span className="zbar-name" title={`${f.value} (μ=${f.mean})`}>
                            {f.name}
                          </span>
                          <div className="zbar-track">
                            <div
                              className={`zbar-fill ${f.z >= 0 ? "pos" : "neg"}`}
                              style={{ width: `${w}%` }}
                            />
                          </div>
                          <b className="zbar-val">
                            {f.z >= 0 ? "+" : ""}
                            {fmt(f.z, 2, lang)}σ
                          </b>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              <p>{t.cells.boundaryNote}</p>

              <ExportBar
                filename={`hoanglab_da2_cell_${edited ? "custom" : c.id}`}
                payload={{
                  project: "da2",
                  sample_id: edited ? "custom" : c.id,
                  output: y,
                }}
                rows={exportRows}
                lang={lang}
              />
            </>
          ) : (
            <>
              <div className="illustration art" />
              <h2>{t.cells.emptyTitle}</h2>
              <p>{t.cells.emptyDesc}</p>
            </>
          )}
          <div className="statline">
            <span>{t.cells.testAcc}</span>
            <b>{pct(info.metrics.accuracy, lang)}</b>
          </div>
        </section>
      </div>
      <Save
        tab={2}
        starValue={{ x: values }}
        value={{ id: c.id }}
        currentLabel={
          y
            ? `${edited ? t.cells.editedSample : t.cells.samplePrefix + c.id} → ${t.cells.labels[y.label]}`
            : `${t.cells.samplePrefix}${c.id}`
        }
        currentOutput={y}
        recentEvent={recentEvent}
        disabled={edited}
        apply={(v: any) => {
          if (v?.id != null && !v?.x) choose(v.id);
          else if (v?.x) {
            const original = info.cases.find((row: any) => String(row.x) === String(v.x));
            if (v.id != null || original) choose(v.id ?? original.id);
            set(v.x);
          }
        }}
        lang={lang}
        {...auth}
      />
      <small>{t.cells.saveOnlyOrig}</small>
    </>
  );
}

const time = (t: string) =>
  t.slice(11, 16) +
  " · " +
  t.slice(8, 10) +
  "/" +
  t.slice(5, 7) +
  "/" +
  t.slice(0, 4);

function aqiFor(pm: number | null | undefined, lang: Lang) {
  const t = getT(lang).air.aqiBands;
  if (pm == null) return { key: "none", text: "—" };
  if (pm <= 35) return { key: "good", text: t.good };
  if (pm <= 75) return { key: "moderate", text: t.moderate };
  if (pm <= 115) return { key: "sensitive", text: t.sensitive };
  if (pm <= 150) return { key: "unhealthy", text: t.unhealthy };
  if (pm <= 250) return { key: "very_unhealthy", text: t.very_unhealthy };
  return { key: "hazardous", text: t.hazardous };
}

function Plot({ rows, h, s, lang }: any) {
  const t = getT(lang);
  const a = rows.slice(Math.max(0, h - 23), h + 1);
  const observed = a.map((r: any) => r[1][s]),
    forecast = [null, ...a.map((r: any) => r[2][s])];
  const top = Math.max(
    20,
    Math.ceil(Math.max(...observed, ...forecast) / 20) * 20,
  );
  const X = (i: number) => 45 + (510 * i) / a.length,
    Y = (y: number) => 188 - (164 * y) / top;
  function path(values: any[]) {
    return values
      .map((v, i) =>
        v == null
          ? ""
          : (i === 0 || values[i - 1] == null ? "M" : "L") + X(i) + "," + Y(v),
      )
      .join(" ");
  }
  return (
    <>
      <svg
        role="img"
        aria-label={t.air.observed + " / " + t.air.forecast}
        viewBox="0 0 580 224"
        className="plot"
      >
        {[0, 0.25, 0.5, 0.75, 1].map((v) => (
          <g key={v}>
            <text x="34" y={Y(top * v) + 5} textAnchor="end">
              {fmt(top * v, 0, lang)}
            </text>
            <path
              d={"M45 " + Y(top * v) + "H560"}
              stroke="currentColor"
              opacity=".15"
            />
          </g>
        ))}
        {a.map(
          (r: any, i: number) =>
            i % Math.ceil(a.length / 5) === 0 && (
              <text key={i} x={X(i)} y="214" textAnchor="middle">
                {r[0].slice(11, 16)}
              </text>
            ),
        )}
        {[observed, forecast].map((vs, k) => (
          <g key={k} stroke={k ? "#ff5c31" : "#3084e4"}>
            <path
              className="plot-line"
              d={path(vs)}
              strokeWidth="3"
              strokeLinejoin="round"
              fill="none"
              strokeDasharray={k ? "6 4" : "none"}
            />
            {vs.map(
              (v: any, i: number) =>
                v != null && (
                  <circle
                    key={i}
                    cx={X(i)}
                    cy={Y(v)}
                    r={i === vs.length - 1 ? 5 : 2}
                    fill={k ? "#ff5c31" : "#3084e4"}
                    className={i === vs.length - 1 ? "pulse-dot" : ""}
                  >
                    <title>
                      {k ? t.air.forecast : t.air.observed} {fmt(v, 1, lang)}{" "}
                      µg/m³
                    </title>
                  </circle>
                ),
            )}
          </g>
        ))}
      </svg>
      <div className="legend">
        <span>{t.air.observed}</span>
        <span>{t.air.forecast}</span>
      </div>
    </>
  );
}

export function Air({ info, lang = "vi", ...auth }: any) {
  const t = getT(lang);
  const [station, stationSet] = useState(3),
    [hour, seek] = useState(74),
    [play, toggle] = useState(true), // Always auto-play replay like a video
    [speed, setSpeed] = useState<1 | 2 | 3>(1);
  const [live, connect] = useState(false),
    [ticker, tick] = useState(0);
  const [recentEvent, setRecentEvent] = useState<any>(null);
  const q = useQuery(
    live ? "da3/live?station=" + station + "&t=" + ticker : "",
  );
  const rows = live && q.data ? q.data : info.rows,
    h = live && q.data ? rows.length - 1 : hour;
  const current = rows[h],
    value = current[1][station],
    predicted = current[2][station];
  const [custom, change] = useState<any>(""),
    state = useRun(
      3,
      { station, hour, value: custom === "" ? null : +custom },
      (inp, out) => {
        setRecentEvent({
          label: `${info.names[inp.station]} H${inp.hour + 1}${inp.value != null ? ` (PM=${inp.value})` : ""} → ${fmt(out.forecast, 1, lang)} µg/m³`,
          input: inp,
          output: out,
          ts: Date.now(),
        });
      },
      auth.user,
    );

  // Video playback timer with 1x / 2x / 3x speed
  useEffect(() => {
    if (!play || live) return;
    const ms = speed === 1 ? 1000 : speed === 2 ? 480 : 240;
    const id = setInterval(() => seek((v) => (v >= 167 ? 23 : v + 1)), ms);
    return () => clearInterval(id);
  }, [play, live, speed]);

  useEffect(() => {
    if (!live || !q.data) return;
    const id = setTimeout(() => tick((n) => n + 1), 30000);
    return () => clearTimeout(id);
  }, [live, q.data]);

  const setLive = (v: boolean) => {
    toggle(!v);
    connect(v);
  };

  const windowSlice = rows
    .slice(Math.max(0, h - 23), h + 1)
    .map((r: any) => r[1][station])
    .filter((v: any) => v != null && Number.isFinite(v));
  const wMin = windowSlice.length ? Math.min(...windowSlice) : null;
  const wMax = windowSlice.length ? Math.max(...windowSlice) : null;
  const wMean = windowSlice.length
    ? windowSlice.reduce((a: number, b: number) => a + b, 0) / windowSlice.length
    : null;

  const activeForecast =
    state.result?.forecast != null ? state.result.forecast : predicted;
  const aqi = aqiFor(activeForecast, lang);

  const exportRows = rows
    .slice(Math.max(0, h - 23), h + 1)
    .map((r: any) => ({
      timestamp: r[0],
      station: info.names[station],
      observed_pm25: r[1][station],
      forecast_1h_pm25: r[2][station],
    }));

  return (
    <>
      <div className="airnav">
        <Select
          label={t.air.station}
          value={station}
          onChange={(e: any) => stationSet(+e.target.value)}
        >
          {info.names.map((n: string, i: number) => (
            <option value={i} key={n}>
              {n}
            </option>
          ))}
        </Select>
        <div className="groups">
          <button aria-pressed={!live} onClick={() => setLive(false)}>
            {t.air.replay}
          </button>
          <button aria-pressed={live} onClick={() => setLive(true)}>
            <Radio />
            {t.air.live}
          </button>
        </div>
      </div>
      {live && !q.data ? (
        <Wait q={q} lang={lang} />
      ) : (
        <div className="panes air">
          <section className="panel">
            <div className="pair">
              <h2>
                PM2.5 <small>µg/m³</small>
              </h2>
              <small>{time(current[0])}</small>
            </div>
            <Plot rows={rows} h={h} s={station} lang={lang} />
            {!live && (
              <div className="video-player-bar">
                <div className="scrub">
                  <button
                    type="button"
                    aria-label={t.air.restart}
                    title={t.air.restart}
                    className="round sm"
                    onClick={() => seek(23)}
                  >
                    <SkipBack size={15} />
                  </button>
                  <button
                    type="button"
                    aria-label={t.air.rewind}
                    title={t.air.rewind}
                    className="round sm"
                    onClick={() => seek(Math.max(0, hour - 6))}
                  >
                    <Rewind size={15} />
                  </button>
                  <button
                    type="button"
                    aria-label={play ? t.air.pause : t.air.play}
                    title={play ? t.air.pause : t.air.play}
                    className="round"
                    onClick={() => toggle(!play)}
                  >
                    {play ? <Pause /> : <Play />}
                  </button>
                  <button
                    type="button"
                    aria-label={t.air.forward}
                    title={t.air.forward}
                    className="round sm"
                    onClick={() => seek(Math.min(167, hour + 6))}
                  >
                    <FastForward size={15} />
                  </button>
                  <input
                    aria-label={t.air.hourLabel}
                    name="hour"
                    type="range"
                    min="0"
                    max="167"
                    value={hour}
                    onChange={(e) => {
                      seek(+e.target.value);
                    }}
                  />
                  <small>{hour + 1}/168</small>
                </div>
                <div className="speed-bar">
                  <small>{t.air.speed}:</small>
                  <div className="chips">
                    {([1, 2, 3] as const).map((sp) => (
                      <button
                        key={sp}
                        type="button"
                        aria-pressed={speed === sp}
                        onClick={() => {
                          setSpeed(sp);
                          toggle(true);
                        }}
                      >
                        {sp}x
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
            <div className="air-window-strip">
              <small>{t.air.windowTitle}</small>
              <div className="air-stats-grid">
                <div>
                  <span>{t.air.min}</span>
                  <b>{fmt(wMin, 1, lang)}</b>
                </div>
                <div>
                  <span>{t.air.mean}</span>
                  <b>{fmt(wMean, 1, lang)}</b>
                </div>
                <div>
                  <span>{t.air.max}</span>
                  <b>{fmt(wMax, 1, lang)}</b>
                </div>
              </div>
            </div>
            <p>
              {live ? t.air.liveNote : t.air.replayNote} {t.air.tzNote}
            </p>
          </section>
          <section className="panel outcome">
            <div className="pair">
              <small>
                {info.names[station]} · {t.air.after1h}
              </small>
              <span className={`aqi-pill ${aqi.key}`}>{aqi.text}</span>
            </div>
            <h2 className="big">
              <AnimatedNumber
                value={predicted}
                decimals={1}
                lang={lang}
              />{" "}
              <small>µg/m³</small>
            </h2>
            {predicted == null && <p>{t.air.missingForecast}</p>}
            <div className="statline">
              <span>{t.air.currentPm}</span>
              <b>{fmt(value, 1, lang)} µg/m³</b>
            </div>
            <div className="statline">
              <span>{t.air.expectedDelta}</span>
              <b>
                {predicted == null || value == null
                  ? "—"
                  : (predicted > value ? "+" : "") +
                    fmt(predicted - value, 1, lang) +
                    " µg/m³"}
              </b>
            </div>
            {!live && (
              <form
                className="scenario"
                onSubmit={(e) => {
                  e.preventDefault();
                  toggle(false);
                  state.run();
                }}
              >
                <label>
                  {t.air.tryChange}
                  <NumberStepper
                    name="pm"
                    value={custom}
                    min={0}
                    max={1000}
                    step={5}
                    placeholder={t.air.placeholder}
                    required
                    ariaLabel={t.air.tryChange}
                    lang={lang}
                    onFocus={() => toggle(false)}
                    onChangeValue={(v) => change(v)}
                  />
                </label>
                <Run state={state} label={t.air.recompute} lang={lang} />
                {state.result && (
                  <div className="extra-box anim-pop" role="status">
                    <p style={{ margin: 0 }}>
                      {t.air.newScenario}{" "}
                      <b>{fmt(state.result.forecast, 1, lang)} µg/m³</b>
                    </p>
                    {state.result.models && (
                      <div className="ensemble-list">
                        <small>{t.air.ensembleTitle}</small>
                        {Object.entries(state.result.models).map(
                          ([mName, mVal]: any) => (
                            <div key={mName} className="ens-row">
                              <span>{mName}</span>
                              <b>{fmt(mVal, 1, lang)} µg/m³</b>
                            </div>
                          ),
                        )}
                      </div>
                    )}
                  </div>
                )}
              </form>
            )}
            <ExportBar
              filename={`hoanglab_da3_${info.names[station].toLowerCase()}_h${h + 1}`}
              payload={{
                project: "da3",
                station: info.names[station],
                hour_index: h,
                predicted,
                scenario: state.result,
                window_24h: exportRows,
              }}
              rows={exportRows}
              lang={lang}
            />
          </section>
        </div>
      )}
      <Save
        tab={3}
        starValue={{ station, hour, value: custom === "" ? null : +custom }}
        value={{ station, hour }}
        currentLabel={`${info.names[station]} · H${hour + 1} (${fmt(activeForecast, 1, lang)} µg/m³)`}
        currentOutput={state.result || { forecast: predicted, current: value }}
        recentEvent={recentEvent}
        disabled={live}
        apply={(v: any) => {
          connect(false);
          toggle(false);
          if (v?.hour != null) seek(v.hour);
          if (v?.station != null) stationSet(v.station);
          change(v?.value ?? "");
        }}
        lang={lang}
        {...auth}
      />
    </>
  );
}

export function Movies({ info, lang = "vi", ...auth }: any) {
  const t = getT(lang);
  const [id, select] = useState(1),
    [term, search] = useState(""),
    [limit, size] = useState(10),
    [selection, selectMovie] = useState(0),
    [history, stack] = useState<number[]>([]),
    [view, result] = useState<any>(),
    [error, fail] = useState(""),
    [recentEvent, setRecentEvent] = useState<any>(null);
  const q = useQuery(
    term.trim() ? "da4/search?q=" + encodeURIComponent(term.trim()) : "",
    230,
  );
  function pick(v: number) {
    search("");
    selectMovie(n => n + 1);
    if (id !== v) {
      stack([...history, id]);
      select(v);
    }
  }
  useEffect(() => {
    let off = false;
    fail("");
    result(null);
    api(selection ? "da4/predict" : "da4/predict?preview=1", { id, limit }, "POST", undefined, auth.user || "")
      .then((r) => {
        if (!off) {
          result(r);
          if (!selection) return;
          setRecentEvent({
            label: `${r.movie[1]} (Top ${limit})`,
            input: { id, limit },
            output: {
              movie: r.movie[1],
              top_match: r.items?.[0]?.[1],
            },
            ts: Date.now(),
          });
        }
      })
      .catch((e) => {
        if (!off) fail(e.message);
      });
    return () => {
      off = true;
    };
  }, [id, limit, selection]);

  const sharedMap: Record<number, string[]> = {};
  if (view?.analytics?.shared_genres) {
    for (const g of view.analytics.shared_genres) {
      sharedMap[g.id] = g.genres;
    }
  }

  const exportRows = view?.items
    ? view.items.map((m: any, idx: number) => ({
        rank: idx + 1,
        source_movie: view.movie[1],
        recommended_id: m[0],
        recommended_title: m[1],
        genres: m[2],
        avg_rating: m[3],
        total_ratings: m[4],
        similarity_score: m[5],
        common_raters: m[6],
      }))
    : [];

  return (
    <>
      <div className="panes films">
        <section className="panel">
          <h2>{t.movies.findTitle}</h2>
          <form
            className="search"
            onSubmit={(e) => {
              e.preventDefault();
              if (q.data?.length) pick(q.data[0][0]);
            }}
          >
            <Search />
            <input
              type="search"
              name="film"
              autoComplete="off"
              maxLength={100}
              aria-label={t.movies.filmLabel}
              value={term}
              onChange={(e) => search(e.target.value)}
              placeholder={t.movies.placeholder}
            />
          </form>
          {term.trim() ? (
            q.data ? (
              <div className="hits" aria-live="polite">
                {q.data.length ? (
                  q.data.map((m: any) => (
                    <button key={m[0]} onClick={() => pick(m[0])}>
                      {m[1]}
                      <ChevronRight size={16} />
                    </button>
                  ))
                ) : (
                  <p>{t.movies.notFound}</p>
                )}
              </div>
            ) : (
              <Wait q={q} lang={lang} />
            )
          ) : (
            <>
              <div className="chips">
                {[
                  [1, "Toy Story"],
                  [2571, "The Matrix"],
                  [318, "The Shawshank Redemption"],
                  [296, "Pulp Fiction"],
                ].map(([k, n]) => (
                  <button
                    key={k}
                    aria-pressed={id === k}
                    onClick={() => pick(Number(k))}
                  >
                    {n}
                  </button>
                ))}
              </div>
              <div className="illustration art" />
              {view && (
                <>
                  <h2>{view.movie[1]}</h2>
                  <p>{view.movie[2].replaceAll("|", " · ")}</p>
                  <small>
                    {t.movies.rating} {fmt(view.movie[3], 2, lang)}/5 ·{" "}
                    {view.movie[4]} {t.movies.votes}
                  </small>
                </>
              )}
              {history.length > 0 && (
                <button
                  className="minor fill"
                  onClick={() => {
                    select(history[history.length - 1]);
                    stack(history.slice(0, -1));
                  }}
                >
                  {t.movies.back}
                </button>
              )}
            </>
          )}
        </section>
        <section className="panel">
          <div className="pair">
            <h2>{t.movies.similarTitle}</h2>
            <Select
              label={t.movies.limitLabel}
              value={limit}
              onChange={(e: any) => { size(+e.target.value); selectMovie(n => n + 1); }}
            >
              {[5, 10, 20].map((i) => (
                <option value={i} key={i}>
                  Top {i}
                </option>
              ))}
            </Select>
          </div>
          {view ? (
            <>
              {view.items.length ? (
                <>
                  {view.analytics && (
                    <div className="movie-kpis anim-pop">
                      <div>
                        <small>{t.movies.avgSim}</small>
                        <b>{fmt(view.analytics.avg_similarity, 3, lang)}</b>
                      </div>
                      <div>
                        <small>{t.movies.maxCommon}</small>
                        <b>{view.analytics.max_common_raters}</b>
                      </div>
                      <div>
                        <small>{t.movies.avgRating}</small>
                        <b>{fmt(view.analytics.avg_rec_rating, 2, lang)}/5</b>
                      </div>
                    </div>
                  )}
                  <p>{t.movies.pickHint}</p>
                  <div className="recs">
                    {view.items.map((m: any, i: number) => {
                      const shared = sharedMap[m[0]] || [];
                      return (
                        <button
                          key={m[0]}
                          className="anim-stagger"
                          style={{ "--i": Math.min(i, 8) } as any}
                          onClick={() => pick(m[0])}
                        >
                          <span>{i + 1}</span>
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <b>{m[1]}</b>
                            <small>
                              {m[6]} {t.movies.commonRaters}
                              {shared.length > 0 && (
                                <em className="genre-match">
                                  {" "}
                                  · {shared.slice(0, 2).join(", ")}
                                </em>
                              )}
                            </small>
                            <div className="sim-bar">
                              <div
                                style={{
                                  width: `${Math.min(100, m[5] * 140)}%`,
                                }}
                              />
                            </div>
                          </div>
                          <strong>{fmt(m[5], 3, lang)}</strong>
                        </button>
                      );
                    })}
                  </div>
                  <details>
                    <summary>{t.movies.whySummary}</summary>
                    <p>{t.movies.whyBody}</p>
                  </details>
                  <ExportBar
                    filename={`hoanglab_da4_movie_${view.movie[0]}`}
                    payload={{ project: "da4", ...view }}
                    rows={exportRows}
                    lang={lang}
                  />
                </>
              ) : (
                <p>{t.movies.noRecs}</p>
              )}
            </>
          ) : error ? (
            <p role="alert">{error}</p>
          ) : (
            <Wait q={{}} lang={lang} />
          )}
        </section>
      </div>
      <Save
        tab={4}
        starValue={{ id, limit }}
        value={{ id }}
        currentLabel={view?.movie?.[1] ? `${view.movie[1]} (Top ${limit})` : `Movie #${id}`}
        currentOutput={
          view ? { movie: view.movie[1], top_match: view.items?.[0]?.[1] } : {}
        }
        recentEvent={recentEvent}
        apply={(v: any) => {
          if (v?.limit) size(v.limit);
          if (v?.id != null) pick(v.id);
        }}
        lang={lang}
        {...auth}
      />
    </>
  );
}

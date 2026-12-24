"use client";
import React, { useState, useRef, useEffect } from "react";
import {
  UserRound,
  Moon,
  Sun,
  LayoutGrid,
  List,
  CodeXml,
  Layers,
  GraduationCap,
  IdCard,
  Hand,
  Plus,
  X,
  ChartNoAxesCombined,
  Copy,
  UserRoundCheck,
  LogIn,
  Bookmark,
  Settings,
  Database,
  Sparkles,
  Globe,
  KeyRound,
  Shield,
} from "lucide-react";
import { Lang, getT } from "./i18n";
import { projectIcons, api, useQuery, Wait, fmt, pct } from "./shared";
import { Iris, Cells, Air, Movies } from "./Experiments";
import Cover from "./Cover";
import DatabaseView from "./DatabaseView";
import AmbientStage from "./AmbientStage";

const ids = ["", "da1", "da2", "da3", "da4", "db"];
const route = () => {
  const clean = location.pathname.replaceAll("/", "");
  if (clean === "cover") return 0;
  return Math.max(0, ids.indexOf(clean));
};

function Logo() {
  return (
    <span className="logo">
      <svg width="39" height="36" viewBox="0 0 42 36" aria-hidden="true">
        <g transform="skewX(-17)" fill="currentColor">
          <rect x="9" y="9" width="9" height="26" rx="4.5" />
          <rect x="20.5" y="1" width="9" height="34" rx="4.5" />
          <rect x="32" y="1" width="9" height="24" rx="4.5" fill="#ff5126" />
        </g>
      </svg>
      HoangLab
    </span>
  );
}

function Dialog({ close, children, wide = false }: any) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current!;
    d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className={wide ? "wide" : ""}
      aria-labelledby="dialog-title"
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div className="modalbody">
        <button className="round close" aria-label="Close" onClick={close}>
          <X />
        </button>
        {children}
      </div>
    </dialog>
  );
}

function SettingsModal({
  lang,
  setLang,
  dark,
  setDark,
  reducedMotion,
  setReducedMotion,
  listDefault,
  setListDefault,
  showCoverStartup,
  setShowCoverStartup,
  isAdmin,
  openCover,
  openDb,
  close,
}: any) {
  const t = getT(lang);
  return (
    <>
      <span className="appicon">
        <Settings size={30} />
      </span>
      <h2 id="dialog-title">{t.settings.title}</h2>
      <p>{t.settings.subtitle}</p>

      <div className="settings-list">
        <div className="setting-row">
          <span>{t.settings.themeLabel}</span>
          <div className="groups compact">
            <button
              type="button"
              aria-pressed={!dark}
              onClick={() => setDark(false)}
            >
              <Sun size={15} />
              {t.settings.light}
            </button>
            <button
              type="button"
              aria-pressed={dark}
              onClick={() => setDark(true)}
            >
              <Moon size={15} />
              {t.settings.dark}
            </button>
          </div>
        </div>

        <div className="setting-row">
          <span>{t.settings.langLabel}</span>
          <div className="groups compact">
            <button
              type="button"
              aria-pressed={lang === "vi"}
              onClick={() => setLang("vi")}
            >
              Tiếng Việt
            </button>
            <button
              type="button"
              aria-pressed={lang === "en"}
              onClick={() => setLang("en")}
            >
              English
            </button>
          </div>
        </div>

        <div className="setting-row">
          <span>{t.settings.motionLabel}</span>
          <div className="groups compact">
            <button
              type="button"
              aria-pressed={!reducedMotion}
              onClick={() => setReducedMotion(false)}
            >
              {t.settings.motionFull}
            </button>
            <button
              type="button"
              aria-pressed={reducedMotion}
              onClick={() => setReducedMotion(true)}
            >
              {t.settings.motionReduced}
            </button>
          </div>
        </div>

        <div className="setting-row">
          <span>{t.settings.layoutLabel}</span>
          <div className="groups compact">
            <button
              type="button"
              aria-pressed={!listDefault}
              onClick={() => setListDefault(false)}
            >
              {t.hero.gridView}
            </button>
            <button
              type="button"
              aria-pressed={listDefault}
              onClick={() => setListDefault(true)}
            >
              {t.hero.listView}
            </button>
          </div>
        </div>

        <div className="setting-row">
          <span>{t.settings.coverLabel}</span>
          <div className="groups compact">
            <button
              type="button"
              aria-pressed={showCoverStartup}
              onClick={() => setShowCoverStartup(true)}
            >
              {t.settings.on}
            </button>
            <button
              type="button"
              aria-pressed={!showCoverStartup}
              onClick={() => setShowCoverStartup(false)}
            >
              {t.settings.off}
            </button>
          </div>
        </div>
      </div>

      <div className="settings-shortcuts">
        <button
          type="button"
          className="minor"
          onClick={() => {
            close();
            openCover();
          }}
        >
          <Sparkles size={16} />
          {t.settings.reopenCover}
        </button>
        {isAdmin && (
          <button
            type="button"
            className="minor"
            onClick={() => {
              close();
              openDb();
            }}
          >
            <Database size={16} />
            {t.settings.openDb}
          </button>
        )}
      </div>
    </>
  );
}

function Account({ close, user, refresh, signIn, openDb, guest, lang }: any) {
  const t = getT(lang);
  const [register, change] = useState(false),
    [pwOpen, setPwOpen] = useState(false),
    [error, fail] = useState(""),
    [pwMsg, setPwMsg] = useState(""),
    [busy, wait] = useState(false);
  const local = user.mode === "local";

  async function submit(e: any) {
    e.preventDefault();
    wait(true);
    fail("");
    const form = new FormData(e.currentTarget);
    try {
      await signIn(form, register);
      close();
    } catch (e: any) {
      const isCloudAdmin = !register && user.db?.engine === "blobs" &&
        String(form.get("name")).trim().toLowerCase() === "admin";
      fail(isCloudAdmin && e.status === 401 ? t.db.cloudLoginError : e.message);
    } finally {
      wait(false);
    }
  }

  async function submitPassword(e: any) {
    e.preventDefault();
    fail("");
    setPwMsg("");
    const data = Object.fromEntries(new FormData(e.target)) as any;
    if (data.new_password !== data.confirm_password) {
      fail(t.account.pwMismatch);
      return;
    }
    wait(true);
    try {
      await api("change-password", {
        current_password: data.current_password,
        new_password: data.new_password,
      });
      setPwMsg(t.account.pwChanged);
      e.target.reset();
    } catch (err: any) {
      fail(err.message);
    } finally {
      wait(false);
    }
  }

  return (
    <>
      <span className="appicon">
        <UserRoundCheck size={32} />
      </span>
      <h2 id="dialog-title">
        {user.name
          ? t.account.account
          : register
            ? t.account.create
            : t.account.login}
      </h2>
      {user.name ? (
        <>
          <div className="pair" style={{ marginTop: 8 }}>
            <strong style={{ fontSize: "1.1rem" }}>{user.displayName ? user.displayName + " (@" + user.name + ")" : user.name}</strong>
            <span className={`role-pill ${user.role === "admin" ? "admin" : ""}`}>
              <Shield size={13} />
              {user.role === "admin" ? t.account.adminBadge : t.account.memberBadge}
            </span>
          </div>
          {user.role === "admin" && (
            <button type="button" className="primary fill db-account-link" onClick={openDb}>
              <Database size={18} /> {t.cover.exploreDb}
            </button>
          )}
          <p>{t.account.savedNote}</p>

          {local && (
            <div style={{ marginBottom: 14 }}>
              {!pwOpen ? (
                <button
                  type="button"
                  className="minor fill"
                  onClick={() => {
                    setPwOpen(true);
                    fail("");
                    setPwMsg("");
                  }}
                >
                  <KeyRound size={16} />
                  {t.account.changePwTitle}
                </button>
              ) : (
                <form className="pw-box" onSubmit={submitPassword}>
                  <h4 style={{ margin: "0 0 10px" }}>{t.account.changePwTitle}</h4>
                  <label>
                    {t.account.currentPw}
                    <input
                      name="current_password"
                      type="password"
                      autoComplete="current-password"
                      required
                    />
                  </label>
                  <label>
                    {t.account.newPw}
                    <input
                      name="new_password"
                      type="password"
                      autoComplete="new-password"
                      minLength={10}
                      maxLength={128}
                      required
                    />
                  </label>
                  <label>
                    {t.account.confirmPw}
                    <input
                      name="confirm_password"
                      type="password"
                      autoComplete="new-password"
                      minLength={10}
                      maxLength={128}
                      required
                    />
                  </label>
                  {error && (
                    <p className="err" role="alert">
                      {error}
                    </p>
                  )}
                  {pwMsg && (
                    <p className="db-notice-ok" role="status">
                      {pwMsg}
                    </p>
                  )}
                  <div className="pair" style={{ gap: 8, marginTop: 8 }}>
                    <button disabled={busy} className="primary" style={{ flex: 1 }}>
                      {t.account.updatePwBtn}
                    </button>
                    <button
                      type="button"
                      className="minor"
                      onClick={() => {
                        setPwOpen(false);
                        fail("");
                      }}
                    >
                      {t.account.cancel}
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}

          {local ? (
            <button
              className="primary fill"
              onClick={async () => {
                await api("logout", {});
                await refresh();
                close();
              }}
            >
              {t.account.logout}
            </button>
          ) : (
            <a className="primary fill" href={user.logout} target="_top">
              {t.account.logout}
            </a>
          )}
        </>
      ) : (
        <>
          <p>{t.account.loginPrompt}</p>
          {!user.mode ? (
            <Wait q={{error: user.error, reload: refresh}} lang={lang} />
          ) : local ? (
            <form onSubmit={submit}>
              <label>
                {t.account.username}
                <input
                  name="name"
                  minLength={3}
                  maxLength={32}
                  required
                  autoComplete="username"
                />
              </label>
              <label>
                {t.account.password}
                <input
                  name="password"
                  type="password"
                  autoComplete={register ? "new-password" : "current-password"}
                  minLength={10}
                  maxLength={128}
                  placeholder={t.account.pwPlaceholder}
                  required
                />
              </label>
              <button disabled={busy} className="primary fill">
                {register ? t.account.create : t.account.login}
              </button>
              <button
                type="button"
                className="textbtn fill"
                onClick={() => {
                  change(!register);
                  fail("");
                }}
              >
                {register ? t.account.hasAccount : t.account.registerLink}
              </button>
            </form>
          ) : (
            <a
              className="primary fill"
              href={user.login || "/signin-with-chatgpt?return_to=/"}
              target="_top"
            >
              <LogIn size={18} />
              {t.account.login}
            </a>
          )}
          {error && (
            <p className="err" role="alert">
              {error}
            </p>
          )}
          {local && !register && (
            <button type="button" onClick={openDb} className="minor fill">
              <Shield size={16} /> {t.db.openLogin}
            </button>
          )}
          <button onClick={guest} className="minor fill">
            <UserRound size={18} />
            {t.account.continueGuest}
          </button>
        </>
      )}
    </>
  );
}

function Overview({ link, lang, list, chooseLayout, isAdmin, openCover, openDb }: any) {
  const t = getT(lang);
  return (
    <>
      <section className="hero">
        <div className="bio">
          <div className="greet anim-stagger" style={{ "--i": 0 } as any}>
            <Hand size={21} strokeWidth={2.2} />
            {t.hero.greet}
          </div>
          <h1 className="anim-stagger" style={{ "--i": 1 } as any}>
            {t.hero.firstName}
            <br />
            {t.hero.lastName}
            <span>.</span>
          </h1>
          <p className="anim-stagger" style={{ "--i": 2 } as any}>
            {t.hero.role}
            <br />
            {t.hero.school}
          </p>
          <div className="meta anim-stagger" style={{ "--i": 3 } as any}>
            <span>
              <GraduationCap />
              {t.hero.classLabel}
            </span>
            <span>
              <IdCard />
              {t.hero.idLabel}
            </span>
            <button type="button" className="meta-btn" onClick={openCover}>
              <Sparkles size={15} />
              {t.hero.openCover}
            </button>
            {isAdmin && (
              <button type="button" className="meta-btn" onClick={openDb}>
                <Database size={15} />
                {t.hero.openDb}
              </button>
            )}
          </div>
        </div>
        <div className="visual" aria-hidden="true">
          <div className="belt"></div>
          <div className="orbit back"></div>
          <div className="portrait-card">
            <img
              className="portrait"
              fetchPriority="high"
              width="424"
              height="630"
              src="/assets/hoang-portrait.webp"
              alt=""
            />
          </div>
          <div className="orbit front"></div>
          <div className="glass tilecode">
            <CodeXml strokeWidth={2.3} />
          </div>
          <div className="glass tilelayers">
            <Layers strokeWidth={2.1} />
          </div>
          <span className="orb o1"></span>
          <span className="orb o2"></span>
          <div className="glass profile">
            <img src="/assets/hoang-avatar.webp" alt="" width="42" height="42" />
            <div>
              <b>HoangLab</b>
              <small>{t.hero.badgeSub}</small>
            </div>
          </div>
        </div>
      </section>
      <section className="portfolio" aria-labelledby="projects">
        <div className="pair">
          <h2 id="projects">
            {t.hero.portfolioTitle} <sup>04</sup>
          </h2>
          <div className="switch">
            <button
              aria-label={t.hero.gridView}
              title={t.hero.gridView}
              onClick={() => chooseLayout(false)}
              aria-pressed={!list}
            >
              <LayoutGrid />
            </button>
            <button
              aria-label={t.hero.listView}
              title={t.hero.listView}
              onClick={() => chooseLayout(true)}
              aria-pressed={list}
            >
              <List />
            </button>
          </div>
        </div>
        <div className={list ? "tiles list" : "tiles"}>
          {t.projects.slice(1).map((p, i) => (
            <a
              key={p.name}
              className={"project color" + (i + 1) + " anim-stagger"}
              style={{ "--i": i } as any}
              {...link(i + 1)}
            >
              <div className="art"></div>
              <span className="tag glass">DA{i + 1}</span>
              <div className="caption">
                <div>
                  <h3>{p.title}</h3>
                  <small>{p.model}</small>
                </div>
                <span className="enter">
                  <Plus />
                </span>
              </div>
              {list && <p>{p.desc}</p>}
            </a>
          ))}
        </div>
      </section>
    </>
  );
}

function Details({ id, info: q, lang }: any) {
  const t = getT(lang);
  const cm = q?.metrics?.confusion_matrix;
  return (
    <>
      <span className="appicon">
        <ChartNoAxesCombined />
      </span>
      <h2 id="dialog-title">
        {q.name} · DA{id}
      </h2>
      <p>{t.projects[id].model}</p>
      {id === 1 && (
        <>
          <p>{t.details.iris1}</p>
          <p>
            {t.details.iris2}
            <b>{pct(q.accuracy, lang)}</b>
            {t.details.iris3}
          </p>
        </>
      )}
      {id === 2 && (
        <>
          <p>{t.details.cell1}</p>
          <p>{t.details.cell2}</p>
          <p>
            Accuracy {pct(q.metrics.accuracy, lang)} · Sensitivity{" "}
            {pct(q.metrics.sensitivity, lang)} · ROC-AUC{" "}
            {fmt(q.metrics.roc_auc, 4, lang)}.
          </p>
          {cm && (
            <div className="extra-box">
              <h4>{t.cells.cmTitle}</h4>
              <div className="cm-grid">
                <div />
                <small>{t.cells.cmPredMal}</small>
                <small>{t.cells.cmPredBen}</small>
                <small>{t.cells.cmActualMal}</small>
                <div className="cm-cell good">{cm[0][0]}</div>
                <div className="cm-cell warn">{cm[0][1]}</div>
                <small>{t.cells.cmActualBen}</small>
                <div className="cm-cell warn">{cm[1][0]}</div>
                <div className="cm-cell good">{cm[1][1]}</div>
              </div>
            </div>
          )}
        </>
      )}
      {id === 3 && (
        <>
          <p>{t.details.air1}</p>
          <p>{t.details.air2}</p>
          <table>
            <thead>
              <tr>
                <th>{t.details.airModelCol}</th>
                <th>MAE</th>
                <th>RMSE</th>
              </tr>
            </thead>
            <tbody>
              {Object.keys(q.test).map((k) => (
                <tr key={k}>
                  <td>{k}</td>
                  <td>{fmt(q.test[k].mae, 3, lang)}</td>
                  <td>{fmt(q.test[k].rmse, 3, lang)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {q.importance && Object.keys(q.importance).length > 0 && (
            <div className="extra-box" style={{ marginTop: 14 }}>
              <h4>{t.air.importanceTitle}</h4>
              <div className="zbars">
                {Object.entries(q.importance)
                  .slice(0, 6)
                  .map(([fn, imp]: any) => (
                    <div key={fn} className="zbar-row">
                      <span className="zbar-name">{fn}</span>
                      <div className="zbar-track">
                        <div
                          className="zbar-fill pos"
                          style={{ width: `${Math.min(100, imp * 300)}%` }}
                        />
                      </div>
                      <b className="zbar-val">{pct(imp, lang)}</b>
                    </div>
                  ))}
              </div>
            </div>
          )}
        </>
      )}
      {id === 4 && (
        <>
          <p>{t.details.mov1}</p>
          <p>{t.details.mov2}</p>
          <a
            className="underline"
            href="/assets/MovieLens.txt"
            target="_blank"
            rel="noreferrer"
          >
            {t.details.movLicense}
          </a>
        </>
      )}
      <div className="apilinks">
        <a href={"/api/da" + id + "/info"} target="_blank" rel="noreferrer">
          {t.workspace.apiData}
        </a>
        <a href={"/api/da" + id + "/health"} target="_blank" rel="noreferrer">
          {t.workspace.apiHealth}
        </a>
      </div>
    </>
  );
}

function Workspace({ id, lang, ...props }: any) {
  const t = getT(lang);
  const q = useQuery("da" + id + "/info"),
    p = t.projects[id],
    App = [Iris, Iris, Cells, Air, Movies][id];
  const [open, show] = useState(false),
    [copied, copy] = useState("");
  return (
    <section className={"workspace color" + id}>
      <AmbientStage projectId={id} />
      <div className="workspace-inner">
        <div className="intro">
          <div className="thumb art" />
          <div>
            <small>
              DA{id} &nbsp; / &nbsp; {p.name}
            </small>
            <h1>{p.title}</h1>
            <p>{p.desc}</p>
          </div>
          <div className="tools">
            <button
              className="minor"
              disabled={!q.data}
              onClick={() => show(true)}
            >
              <ChartNoAxesCombined />
              {t.workspace.modelBtn}
            </button>
            <button
              className="round"
              aria-label={t.workspace.copyLink}
              title={t.workspace.copyLink}
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(location.href);
                  copy(t.workspace.copied);
                } catch {
                  copy(location.href);
                }
                setTimeout(() => copy(""), 2600);
              }}
            >
              <Copy size={18} />
            </button>
            {copied && (
              <span role="status" className="copied">
                {copied}
              </span>
            )}
          </div>
        </div>
        {q.data ? (
          <App info={q.data} lang={lang} {...props} />
        ) : (
          <Wait q={q} lang={lang} />
        )}
      </div>
      {open && (
        <Dialog close={() => show(false)}>
          <Details id={id} info={q.data} lang={lang} />
        </Dialog>
      )}
    </section>
  );
}

export default function Lab({ initial = 0, initialCover = false }) {
  const [id, set] = useState(initial);
  const [cover, setCover] = useState(
    initialCover || (initial === 0 && localStorage.getItem("showCover") !== "0"),
  );
  const [dark, theme] = useState(false);
  const [lang, setLangState] = useState<Lang>("vi");
  const [reducedMotion, setReducedMotion] = useState(false);
  const [listLayout, setListLayout] = useState(false);
  const [showCoverStartup, setShowCoverStartup] = useState(true);
  const [user, account] = useState<any>({});
  const [dialog, show] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [guest, isGuest] = useState(false);
  const [back, dir] = useState(false);

  const isAdmin = user?.role === "admin";
  const t = getT(lang);
  const login = () => show(true);
  const sessionRequest = useRef(0);
  const signingIn = useRef(false);
  const getSession = () => api("session?tab=" + ids[id]);
  const refresh = async () => {
    if (signingIn.current) return;
    const generation = ++sessionRequest.current;
    try {
      const session = await getSession();
      if (generation === sessionRequest.current) account(session);
    } catch (error: any) {
      if (generation === sessionRequest.current) account({ error: error.message });
    }
  };

  // A focus event (e.g. the password manager closing) must not supersede login.
  const signIn = async (form: FormData, register = false) => {
    if (signingIn.current) throw new Error(t.workspace.loading);
    signingIn.current = true;
    ++sessionRequest.current;
    const name = String(form.get("name") || "").trim();
    try {
      await api(register ? "register" : "login", {name, password: form.get("password")});
      let session;
      for (let attempt = 0; attempt < 3; attempt++) {
        if (attempt) await new Promise(resolve => setTimeout(resolve, 350 * attempt));
        try {
          session = await getSession();
        } catch (error) {
          if (attempt === 2) throw new Error(t.account.sessionError);
          continue;
        }
        if (session.name?.toLowerCase() === name.toLowerCase()) break;
      }
      if (!session?.name || session.name.toLowerCase() !== name.toLowerCase()) {
        throw new Error(t.account.cookieError);
      }
      account(session);
      isGuest(false);
      sessionStorage.removeItem("guest");
      if (session.role === "admin" && (id !== 5 || cover)) navigateTo(5);
    } finally {
      signingIn.current = false;
    }
  };

  useEffect(() => {
    const savedTheme = localStorage.getItem("theme");
    const savedLang = localStorage.getItem("lang") as Lang | null;
    const savedMotion = localStorage.getItem("motion") === "reduced";
    const savedLayout = localStorage.getItem("layout") === "list";
    const savedStartup = localStorage.getItem("showCover") !== "0";

    if (savedTheme) theme(savedTheme === "dark");
    if (savedLang === "en" || savedLang === "vi") setLangState(savedLang);
    setReducedMotion(savedMotion);
    setListLayout(savedLayout);
    setShowCoverStartup(savedStartup);
    isGuest(sessionStorage.getItem("guest") === "1");

    if (location.pathname === "/cover") {
      setCover(true);
    } else if (initial === 0 && savedStartup) {
      setCover(true);
    }

    const pop = () => {
      if (location.pathname === "/cover") {
        setCover(true);
      } else {
        setCover(false);
        set(route());
        dir(true);
      }
    };
    addEventListener("popstate", pop);
    return () => removeEventListener("popstate", pop);
  }, []);

  useEffect(() => {
    refresh();
    const onFocus = () => { refresh(); };
    const onRestore = (e: PageTransitionEvent) => { if (e.persisted) refresh(); };
    window.addEventListener("focus", onFocus);
    window.addEventListener("pageshow", onRestore);
    return () => {
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("pageshow", onRestore);
    };
  }, [id, cover]);

  useEffect(() => {
    if (cover) document.title = "HoangLab — Cover";
    else if (id === 5) document.title = t.db.title + " · HoangLab";
    else if (id) document.title = t.projects[id].title + " · HoangLab";
    else document.title = "HoangLab — Nguyễn Minh Hoàng";
  }, [id, lang, cover]);

  useEffect(() => {
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    localStorage.setItem("theme", dark ? "dark" : "light");
  }, [dark]);

  useEffect(() => {
    document.documentElement.lang = lang;
    localStorage.setItem("lang", lang);
  }, [lang]);

  useEffect(() => {
    document.documentElement.dataset.motion = reducedMotion
      ? "reduced"
      : "full";
    localStorage.setItem("motion", reducedMotion ? "reduced" : "full");
  }, [reducedMotion]);

  const chooseLayout = (v: boolean) => {
    setListLayout(v);
    localStorage.setItem("layout", v ? "list" : "grid");
  };

  const updateCoverStartup = (v: boolean) => {
    setShowCoverStartup(v);
    localStorage.setItem("showCover", v ? "1" : "0");
  };

  function navigateTo(target: number) {
    const href = "/" + ids[target];
    setCover(false);
    history.pushState(null, "", href);
    dir(target < id);
    set(target);
    window.scrollTo(0, 0);
  }

  function openCoverPage() {
    setCover(true);
    history.pushState(null, "", "/cover");
    window.scrollTo(0, 0);
  }

  function link(i: number) {
    const href = "/" + ids[i];
    return {
      href,
      onClick: (e: React.MouseEvent) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0)
          return;
        e.preventDefault();
        if (i === id && !cover) return;
        navigateTo(i);
      },
    };
  }

  const enterGuest = () => {
    isGuest(true);
    sessionStorage.setItem("guest", "1");
    show(false);
  };

  return (
    <>
      {cover ? (
        <Cover
          lang={lang}
          dark={dark}
          isAdmin={isAdmin}
          setLang={setLangState}
          setDark={theme}
          openSettings={() => setSettingsOpen(true)}
          onEnter={() => navigateTo(0)}
          onNavigate={(target) => navigateTo(target === "db" ? 5 : target)}
        />
      ) : (
        <div className="shell">
          <a className="skip" href="#main">
            {t.skipNav}
          </a>
          <header>
            <a aria-label="HoangLab · Overview" {...link(0)}>
              <Logo />
            </a>
            <nav aria-label="Projects">
              {[0, 1, 2, 3, 4].map((i) => {
                const Icon = projectIcons[i];
                const p = t.projects[i];
                return (
                  <a
                    key={i}
                    {...link(i)}
                    title={p.title}
                    aria-current={i === id ? "page" : undefined}
                  >
                    <Icon />
                    {i ? "DA" + i : t.nav.overview}
                  </a>
                );
              })}
              {isAdmin && (
                <a
                  {...link(5)}
                  title={t.db.title}
                  aria-current={id === 5 ? "page" : undefined}
                >
                  <Database />
                  {t.nav.db}
                </a>
              )}
            </nav>
            <div className="actions">
              <button
                className="round"
                aria-label={t.settings.langLabel}
                title={t.settings.langLabel}
                onClick={() => setLangState(lang === "vi" ? "en" : "vi")}
              >
                <Globe size={18} />
              </button>
              <button
                className="round theme"
                aria-label={dark ? t.settings.light : t.settings.dark}
                title={dark ? t.settings.light : t.settings.dark}
                onClick={() => theme(!dark)}
              >
                {dark ? <Sun /> : <Moon />}
              </button>
              <button
                className="round"
                aria-label={t.settings.title}
                title={t.settings.title}
                onClick={() => setSettingsOpen(true)}
              >
                <Settings />
              </button>
              <button className="primary account" onClick={login}>
                <UserRound />
                <span>
                  {user.displayName || user.name || (guest ? t.account.guest : t.account.login)}
                </span>
              </button>
            </div>
          </header>
          <main id="main" tabIndex={-1}>
            <div key={id} className={back ? "page reverse" : "page"}>
              {id === 5 ? (
                user.mode ? (
                  <DatabaseView key={user.name || "guest"} engine={user.db?.engine} lang={lang}
                    isAdmin={isAdmin} username={user.name} signIn={signIn} refreshSession={refresh} />
                ) : <Wait q={{error: user.error, reload: refresh}} lang={lang} />
              ) : id ? (
                user.mode ? <Workspace
                  key={user.name || ""}
                  id={id}
                  lang={lang}
                  user={user.name}
                  login={login}
                /> : <Wait q={{error: user.error, reload: refresh}} lang={lang} />
              ) : (
                <Overview
                  link={link}
                  lang={lang}
                  list={listLayout}
                  chooseLayout={chooseLayout}
                  isAdmin={isAdmin}
                  openCover={openCoverPage}
                  openDb={() => navigateTo(5)}
                />
              )}
            </div>
          </main>
          <footer>
            <span>© 2026 HoangLab · Nguyễn Minh Hoàng</span>
            <div className="footer-links">
              <button type="button" onClick={openCoverPage}>
                <Sparkles size={15} />
                {t.nav.cover}
              </button>
              <a {...link(5)}>
                <Database size={15} />
                {isAdmin ? t.nav.db : t.db.adminLink}
              </a>
              <button type="button" onClick={() => setSettingsOpen(true)}>
                <Settings size={15} />
                {t.settings.title}
              </button>
              {!user.name ? (
                <button onClick={guest ? login : enterGuest}>
                  <UserRound size={15} />
                  {guest ? t.account.guestViewing : t.account.guestAction}
                </button>
              ) : (
                <button onClick={login}>
                  <Bookmark size={15} />
                  {t.account.account}
                </button>
              )}
            </div>
          </footer>
        </div>
      )}

      {dialog && (
        <Dialog close={() => show(false)}>
          <Account
            user={user}
            refresh={refresh}
            signIn={signIn}
            openDb={() => {
              show(false);
              if (id !== 5 || cover) navigateTo(5);
            }}
            close={() => show(false)}
            guest={enterGuest}
            lang={lang}
          />
        </Dialog>
      )}

      {settingsOpen && (
        <Dialog close={() => setSettingsOpen(false)} wide>
          <SettingsModal
            lang={lang}
            setLang={setLangState}
            dark={dark}
            setDark={theme}
            reducedMotion={reducedMotion}
            setReducedMotion={setReducedMotion}
            listDefault={listLayout}
            setListDefault={chooseLayout}
            showCoverStartup={showCoverStartup}
            setShowCoverStartup={updateCoverStartup}
            isAdmin={isAdmin}
            openCover={openCoverPage}
            openDb={() => navigateTo(5)}
            close={() => setSettingsOpen(false)}
          />
        </Dialog>
      )}
    </>
  );
}

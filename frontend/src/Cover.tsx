"use client";
import React, { useRef, useState } from "react";
import {
  ArrowRight,
  Database,
  Globe,
  Moon,
  Settings,
  Sparkles,
  Sun,
  GraduationCap,
  IdCard,
  Layers,
  Cpu,
  Play,
  Pause,
  Film,
  Image as ImageIcon,
} from "lucide-react";
import { Lang, getT } from "./i18n";
import { projectIcons } from "./shared";

const CHAPTER_TIMES = [0, 3.0, 5.2, 7.4, 9.8];

export default function Cover({
  lang,
  dark,
  isAdmin,
  setLang,
  setDark,
  openSettings,
  onEnter,
  onNavigate,
}: {
  lang: Lang;
  dark: boolean;
  isAdmin: boolean;
  setLang: (l: Lang) => void;
  setDark: (d: boolean) => void;
  openSettings: () => void;
  onEnter: () => void;
  onNavigate: (target: number | "db") => void;
}) {
  const t = getT(lang);
  const [tilt, setTilt] = useState({ rx: 0, ry: 0 });
  const [exiting, setExiting] = useState(false);
  const [videoMode, setVideoMode] = useState(true);
  const [playing, setPlaying] = useState(true);
  const [chapter, setChapter] = useState(0);
  const videoRef = useRef<HTMLVideoElement>(null);

  function handleMove(e: React.MouseEvent<HTMLDivElement>) {
    if (document.documentElement.dataset.motion === "reduced") return;
    const rect = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width - 0.5;
    const py = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({ rx: -py * 8, ry: px * 10 });
  }

  function triggerEnter(target?: number | "db") {
    setExiting(true);
    setTimeout(() => {
      if (target !== undefined) onNavigate(target);
      else onEnter();
    }, 280);
  }

  function handleTimeUpdate() {
    const v = videoRef.current;
    if (!v) return;
    const ct = v.currentTime;
    let idx = 0;
    for (let i = CHAPTER_TIMES.length - 1; i >= 0; i--) {
      if (ct >= CHAPTER_TIMES[i]) {
        idx = i;
        break;
      }
    }
    setChapter(idx);
  }

  function togglePlay() {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) {
      v.play().catch(() => {});
      setPlaying(true);
    } else {
      v.pause();
      setPlaying(false);
    }
  }

  function seekChapter(i: number) {
    setVideoMode(true);
    setChapter(i);
    const v = videoRef.current;
    if (v) {
      v.currentTime = CHAPTER_TIMES[i];
      v.play().catch(() => {});
      setPlaying(true);
    }
  }

  return (
    <div className={`cover-root ${exiting ? "cover-exit" : ""}`}>
      <div className="cover-bg" aria-hidden="true">
        <div className="cover-glow g1" />
        <div className="cover-glow g2" />
        <div className="cover-grid" />
      </div>

      <header className="cover-bar">
        <span className="logo">
          <svg width="36" height="33" viewBox="0 0 42 36" aria-hidden="true">
            <g transform="skewX(-17)" fill="currentColor">
              <rect x="9" y="9" width="9" height="26" rx="4.5" />
              <rect x="20.5" y="1" width="9" height="34" rx="4.5" />
              <rect x="32" y="1" width="9" height="24" rx="4.5" fill="#ff5126" />
            </g>
          </svg>
          {t.brand}
        </span>

        <div className="actions">
          <button
            className="minor langpill"
            onClick={() => setLang(lang === "vi" ? "en" : "vi")}
            aria-label={t.settings.langLabel}
          >
            <Globe size={16} />
            <span>{lang === "vi" ? "VI" : "EN"}</span>
          </button>
          <button
            className="round theme"
            aria-label={dark ? t.settings.light : t.settings.dark}
            onClick={() => setDark(!dark)}
          >
            {dark ? <Sun size={18} /> : <Moon size={18} />}
          </button>
          <button
            className="round"
            aria-label={t.settings.title}
            title={t.settings.title}
            onClick={openSettings}
          >
            <Settings size={18} />
          </button>
        </div>
      </header>

      <main className="cover-main">
        <div className="cover-left">
          <div className="cover-pill anim-stagger" style={{ "--i": 0 } as any}>
            <Sparkles size={15} />
            <span>{t.cover.badge}</span>
          </div>

          <h1 className="cover-title anim-stagger" style={{ "--i": 1 } as any}>
            HoangLab<span>.</span>
          </h1>

          <p className="cover-subtitle anim-stagger" style={{ "--i": 2 } as any}>
            {t.cover.subtitle}
          </p>

          <div className="cover-author anim-stagger" style={{ "--i": 3 } as any}>
            <strong>{t.hero.firstName} {t.hero.lastName}</strong>
            <span>{t.hero.school}</span>
            <div className="meta">
              <span>
                <GraduationCap size={16} />
                {t.hero.classLabel}
              </span>
              <span>
                <IdCard size={16} />
                {t.hero.idLabel}
              </span>
            </div>
          </div>

          <div className="cover-cta anim-stagger" style={{ "--i": 4 } as any}>
            <button
              className="primary cover-enter-btn"
              onClick={() => triggerEnter()}
            >
              <span>{t.cover.enter}</span>
              <ArrowRight size={18} />
            </button>
            {isAdmin && (
              <button
                className="minor"
                onClick={() => triggerEnter("db")}
              >
                <Database size={17} />
                <span>{t.cover.exploreDb}</span>
              </button>
            )}
          </div>

          <div className="cover-quick anim-stagger" style={{ "--i": 5 } as any}>
            <small>{t.cover.quickProjects}</small>
            <div className="chips">
              {t.projects.slice(1).map((p, idx) => {
                const Icon = projectIcons[idx + 1];
                return (
                  <button
                    key={p.name}
                    type="button"
                    onClick={() => triggerEnter(idx + 1)}
                  >
                    <Icon size={15} />
                    <span>DA{idx + 1} · {p.name}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div
          className="cover-right-col anim-stagger"
          style={{ "--i": 2 } as any}
          onMouseMove={handleMove}
          onMouseLeave={() => setTilt({ rx: 0, ry: 0 })}
        >
          <div className="cover-media-switcher">
            <div className="groups compact">
              <button
                type="button"
                aria-pressed={videoMode}
                onClick={() => setVideoMode(true)}
              >
                <Film size={14} />
                {t.cover.modeVideo}
              </button>
              <button
                type="button"
                aria-pressed={!videoMode}
                onClick={() => setVideoMode(false)}
              >
                <ImageIcon size={14} />
                {t.cover.modePoster}
              </button>
            </div>
            {videoMode && (
              <button
                type="button"
                className="minor cover-play-pill"
                aria-label={playing ? t.cover.showreelPause : t.cover.showreelPlay}
                onClick={togglePlay}
              >
                {playing ? <Pause size={14} /> : <Play size={14} />}
                <span>{playing ? "LIVE" : "PAUSED"}</span>
              </button>
            )}
          </div>

          <div className="cover-stage-wrap">
            <div className="cover-orbit-ring" aria-hidden="true" />
            <div
              className="cover-poster-card"
              style={{
                transform: `perspective(1100px) rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)`,
              }}
            >
              {videoMode ? (
                <video
                  ref={videoRef}
                  src="/assets/hoanglab-showreel.mp4"
                  poster="/assets/hoang-cover.webp"
                  autoPlay
                  muted
                  loop
                  playsInline
                  onTimeUpdate={handleTimeUpdate}
                />
              ) : (
                <>
                  <img
                    src="/assets/hoang-cover.webp"
                    alt="HoangLab — Nguyễn Minh Hoàng"
                    width="428"
                    height="660"
                  />
                  <div className="cover-poster-shade" />
                  <div className="cover-poster-footer">
                    <div>
                      <b>HoangLab</b>
                      <small>{t.cover.cardCaption}</small>
                    </div>
                    <span className="cover-live-dot">
                      <i />
                      ML Ready
                    </span>
                  </div>
                </>
              )}
            </div>

            {!videoMode && (
              <>
                <div className="glass cover-float f1" aria-hidden="true">
                  <Cpu size={18} />
                  <div>
                    <b>04</b>
                    <small>{t.cover.statModels}</small>
                  </div>
                </div>
                <div className="glass cover-float f2" aria-hidden="true">
                  <Layers size={18} />
                  <div>
                    <b>98.67%</b>
                    <small>{t.cover.statAcc}</small>
                  </div>
                </div>
              </>
            )}
          </div>

          {videoMode && (
            <div className="cover-chapters-bar">
              {t.cover.chapters.map((ch, idx) => (
                <button
                  key={ch}
                  type="button"
                  className={chapter === idx ? "active" : ""}
                  onClick={() => seekChapter(idx)}
                >
                  {ch}
                </button>
              ))}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}

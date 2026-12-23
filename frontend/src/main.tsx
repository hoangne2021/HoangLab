import React from "react";
import { createRoot } from "react-dom/client";
import Lab from "./Lab";
import "./globals.css";

const p = location.pathname;
const tab = p.match(/^\/da([1-4])\/?$/);
const initial = p === "/db" || p === "/db/" ? 5 : tab ? +tab[1] : 0;
const initialCover = p === "/cover" || p === "/cover/";

createRoot(document.getElementById("app")!).render(
  <Lab initial={initial} initialCover={initialCover} />,
);

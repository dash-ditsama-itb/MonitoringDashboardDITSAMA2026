// Laporan Power BI dashboard Pendidikan Persiapan (GET /persiapan/reports).
import { useEffect, useRef, useState } from "react";
import { useApi } from "../stores/data.js";

export const REPORTS_PATH = "/persiapan/reports";
export const reportPath = (id) => `/pendidikan-persiapan/laporan/${id}`;

/** { reports, error, loading, reload } — urut sesuai susunan di Kelola laporan. */
export function useReports() {
  const { data, error, loading, reload } = useApi(REPORTS_PATH);
  return { reports: data?.data, error, loading, reload };
}

// ------------------------------------------------ bagian bertingkat ---
// Kolom `section` menyimpan jalur bagian, mis. "Layanan / Akademik TPB". Pengguna tidak mengetik jalur ini:
// Kelola laporan memakai pemilih bagian, jadi pemisah " / " hanya urusan penyimpanan.
export const SECTION_SEP = " / ";
export const splitSection = (section) => String(section || "").split("/").map((p) => p.trim().replace(/\s+/g, " ")).filter(Boolean);
export const joinSection = (parts) => parts.join(SECTION_SEP);
export const sectionTrail = (section) => splitSection(section).join(" › ");
const keyOf = (parts) => parts.map((p) => p.toLowerCase()).join("\u0000");
export const sectionKey = (section) => keyOf(splitSection(section));

/**
 * Pohon bagian dari daftar laporan (urutan posisi). Tiap bagian: { name, parts, key, depth, items, parent },
 * items = [{ group }] | [{ report }] berurutan sesuai kemunculan pertama. Nama bagian dicocokkan tanpa beda huruf besar/kecil.
 */
export function buildTree(reports) {
  const root = { name: "", parts: [], key: "", depth: -1, items: [], parent: null, index: new Map() };
  for (const r of reports || []) {
    let node = root;
    splitSection(r.section).forEach((name) => {
      const parts = [...node.parts, name];
      const key = keyOf(parts);
      let child = node.index.get(key);
      if (!child) {
        child = { name, parts, key, depth: parts.length - 1, items: [], parent: node, index: new Map() };
        node.index.set(key, child);
        node.items.push({ group: child });
      }
      node = child;
    });
    node.items.push({ report: r });
  }
  return root;
}

// urutan datar (menelusuri pohon) = urutan posisi yang disimpan backend
export const flattenReports = (node) => node.items.flatMap((it) => (it.report ? [it.report] : flattenReports(it.group)));
// semua bagian, menelusuri pohon (untuk pemilih bagian)
export const allGroups = (node) => node.items.flatMap((it) => (it.group ? [it.group, ...allGroups(it.group)] : []));
export const findGroup = (root, key) => allGroups(root).find((g) => g.key === key) || null;

// sama dengan backend: terima link atau seluruh kode <iframe> dari Power BI, ambil src-nya
export function extractEmbedUrl(value) {
  const text = String(value || "").trim();
  const src = /<iframe[^>]*\ssrc\s*=\s*["']([^"']+)["']/i.exec(text)?.[1];
  return (src ?? text).replace(/&amp;/g, "&").trim();
}

// ------------------------------------------------ isi halaman (HTML) ---
// Isi HTML laporan tampil di iframe sandbox tanpa allow-same-origin: skrip di dalamnya (kalau ada) berjalan terpisah
// dan tidak bisa membaca sesi login dashboard. Tinggi iframe dikirim oleh skrip kecil di dalamnya lewat postMessage.
const FRAME_HEAD = '<!doctype html><meta charset="utf-8"><base target="_blank"><style>'
  // flow-root: margin judul/paragraf pertama-terakhir ikut terhitung dalam tinggi body
  + 'html,body{margin:0}body{display:flow-root;font:14px/1.6 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:#1A2233}'
  + 'h1,h2,h3,h4{color:#204074;line-height:1.3;margin:.2em 0 .5em}p,ul,ol,table{margin:0 0 .8em}a{color:#2c5a98}'
  + 'img,video,iframe{max-width:100%;height:auto}table{border-collapse:collapse}th,td{border:1px solid #D3DCE8;padding:6px 10px;text-align:left}'
  + 'th{background:#F6F8FC}</style>';
const FRAME_SIZE = "<script>(()=>{const send=()=>parent.postMessage({ditsamaHtmlHeight:Math.ceil(document.body.getBoundingClientRect().height)},\"*\");"
  + "send();addEventListener(\"load\",send);new ResizeObserver(send).observe(document.body)})()</script>";

export function HtmlFrame({ html, title }) {
  const ref = useRef(null);
  const [height, setHeight] = useState(60);
  useEffect(() => {
    const onMessage = (e) => {
      const h = e.data?.ditsamaHtmlHeight;
      if (e.source === ref.current?.contentWindow && typeof h === "number") setHeight(Math.min(Math.max(h, 20), 20000));
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);
  return <iframe ref={ref} className="html-frame" title={title} sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox"
    srcDoc={FRAME_HEAD + html + FRAME_SIZE} style={{ height }} />;
}

export function isPowerBiUrl(url) {
  try {
    const u = new URL(url);
    return u.protocol === "https:" && u.hostname === "app.powerbi.com";
  } catch {
    return false;
  }
}

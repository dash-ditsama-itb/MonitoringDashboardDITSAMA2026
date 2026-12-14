// Masuk otomatis untuk peran Pimpinan: bila browser sudah masuk Akun ITB (mis. dari aplikasi eksekutif ITB),
// halaman masuk mencoba Akun ITB sekali per tab tanpa menampilkan halaman Microsoft. Backend hanya menerima
// peran Pimpinan; akun lain, atau browser tanpa Akun ITB, mendapat halaman masuk biasa.
// Juga berjalan di dalam iframe aplikasi eksekutif (EMBED_PARENTS), yang penyimpanannya terpisah dari tab biasa.
import { EMBED_PARENTS } from "../config.js";

const OFF = "ditsama-no-auto-login";     // localStorage: perangkat ini tidak mencoba lagi
const TRIED = "ditsama-auto-tried";      // sessionStorage: tab ini sudah mencoba
const isLeader = (user) => user?.role?.name?.trim().toLowerCase() === "pimpinan";

const setOff = (off) => { try { off ? localStorage.setItem(OFF, "1") : localStorage.removeItem(OFF); } catch { /* penyimpanan diblokir */ } };

/** Setelah masuk: perangkat milik peran lain tidak perlu mencoba masuk otomatis. */
export const autoLoginAfterLogin = (user) => setOff(!isLeader(user));
/** Setelah menekan Keluar: jangan langsung dimasukkan lagi, agar bisa berganti akun. */
export const autoLoginAfterSignOut = () => setOff(true);

/** null = tab biasa; "trusted" = di dalam iframe aplikasi eksekutif; "other" = di dalam iframe situs lain. */
export function embedKind() {
  if (typeof window === "undefined" || window.self === window.top) return null;
  let parent = window.location.ancestorOrigins?.[0];
  if (!parent) { try { parent = new URL(document.referrer).origin; } catch { parent = ""; } }
  return EMBED_PARENTS.includes(parent) ? "trusted" : "other";
}

/** Query untuk /auth/microsoft bila perlu dicoba sekarang (dicatat, supaya tidak berulang), atau null. */
export function takeAutoLogin() {
  if (typeof window === "undefined") return null;
  const embed = embedKind();
  if (embed === "other" || /[#&]microsoft_(token|error|auto)=/.test(window.location.hash)) return null;
  try {
    if (localStorage.getItem(OFF) || sessionStorage.getItem(TRIED)) return null;
    sessionStorage.setItem(TRIED, "1");
    if (sessionStorage.getItem(TRIED) !== "1") return null;
    return embed ? "?auto=1&embed=1" : "?auto=1";
  } catch {
    return null;
  }
}

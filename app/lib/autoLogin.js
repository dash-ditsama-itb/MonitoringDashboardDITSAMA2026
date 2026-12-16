// Masuk otomatis untuk peran Pimpinan: bila browser sudah masuk Akun ITB (mis. dari aplikasi eksekutif ITB),
// halaman masuk mencoba Akun ITB tanpa menampilkan halaman Microsoft. Backend hanya menerima
// peran Pimpinan; akun lain, atau browser tanpa Akun ITB, mendapat halaman masuk biasa (tab itu tidak mencoba lagi).
// Juga berjalan di dalam iframe aplikasi eksekutif (EMBED_PARENTS), yang penyimpanannya terpisah dari tab biasa.
import { EMBED_PARENTS } from "../config.js";

// Keluar tidak mematikan masuk otomatis: saat pimpinan membuka dashboard lagi (mis. dari aplikasi eksekutif),
// akun ITB-nya langsung dikenali. Hanya di halaman yang sedang terbuka setelah Keluar ia tidak dimasukkan lagi,
// supaya bisa berganti akun.
const OFF = "ditsama-no-auto-login-2";   // localStorage: perangkat dipakai peran lain, tidak perlu mencoba
const OLD_OFF = "ditsama-no-auto-login"; // versi lama, juga diisi saat Keluar; dibuang supaya pimpinan dikenali lagi
const TRIED = "ditsama-auto-tried";      // sessionStorage: tab ini sudah mencoba dan belum berhasil
const isLeader = (user) => user?.role?.name?.trim().toLowerCase() === "pimpinan";
let signedOutHere = false;               // Keluar di halaman ini (hilang saat halaman dibuka lagi)

const store = (area, key, on) => { try { on ? area().setItem(key, "1") : area().removeItem(key); } catch { /* penyimpanan diblokir */ } };
const local = () => localStorage, session = () => sessionStorage;
// perangkat yang tertahan versi lama (Keluar mematikan masuk otomatis selamanya) dipulihkan sekali
try {
  if (typeof window !== "undefined" && localStorage.getItem(OLD_OFF)) { store(local, OLD_OFF, false); store(session, TRIED, false); }
} catch { /* penyimpanan diblokir */ }

/** Setelah masuk: perangkat milik peran lain tidak perlu mencoba; pimpinan boleh dicoba lagi di tab ini. */
export const autoLoginAfterLogin = (user) => {
  store(local, OFF, !isLeader(user));
  store(session, TRIED, false);
  signedOutHere = false;
};
/** Setelah menekan Keluar: halaman ini menampilkan form masuk; membuka dashboard lagi mengenali akun ITB-nya. */
export const autoLoginAfterSignOut = () => {
  signedOutHere = true;
  store(session, TRIED, false);
};

/**
 * Pimpinan di dalam aplikasi eksekutif tidak keluar akun: Perspekta tidak memuat ulang dashboard saat berpindah menu,
 * jadi halaman masuk akan tertahan. Tombol Keluar diganti ke halaman utama (pilih dashboard).
 */
export const staysSignedIn = (user) => isLeader(user) && embedKind() === "trusted";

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
    if (signedOutHere || localStorage.getItem(OFF) || sessionStorage.getItem(TRIED)) return null;
    sessionStorage.setItem(TRIED, "1");
    if (sessionStorage.getItem(TRIED) !== "1") return null;
    return embed ? "?auto=1&embed=1" : "?auto=1";
  } catch {
    return null;
  }
}

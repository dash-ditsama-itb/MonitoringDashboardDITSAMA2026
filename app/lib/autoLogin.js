// Masuk otomatis untuk peran Pimpinan: bila browser sudah masuk Akun ITB (mis. dari aplikasi eksekutif ITB),
// halaman masuk mencoba Akun ITB sekali per tab tanpa menampilkan halaman Microsoft. Backend hanya menerima
// peran Pimpinan; akun lain, atau browser tanpa Akun ITB, mendapat halaman masuk biasa.
const OFF = "ditsama-no-auto-login";     // localStorage: perangkat ini tidak mencoba lagi
const TRIED = "ditsama-auto-tried";      // sessionStorage: tab ini sudah mencoba
const isLeader = (user) => user?.role?.name?.trim().toLowerCase() === "pimpinan";

const setOff = (off) => { try { off ? localStorage.setItem(OFF, "1") : localStorage.removeItem(OFF); } catch { /* penyimpanan diblokir */ } };

/** Setelah masuk: perangkat milik peran lain tidak perlu mencoba masuk otomatis. */
export const autoLoginAfterLogin = (user) => setOff(!isLeader(user));
/** Setelah menekan Keluar: jangan langsung dimasukkan lagi, agar bisa berganti akun. */
export const autoLoginAfterSignOut = () => setOff(true);

/** true = coba sekarang (dan catat, supaya tidak berulang). Di dalam iframe login Microsoft tidak bisa berjalan. */
export function takeAutoLogin() {
  if (typeof window === "undefined" || window.self !== window.top) return false;
  if (/[#&]microsoft_(token|error|auto)=/.test(window.location.hash)) return false;
  try {
    if (localStorage.getItem(OFF) || sessionStorage.getItem(TRIED)) return false;
    sessionStorage.setItem(TRIED, "1");
    return sessionStorage.getItem(TRIED) === "1";
  } catch {
    return false;
  }
}

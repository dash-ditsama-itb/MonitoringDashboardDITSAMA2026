// Tombol Akun ITB di dalam iframe aplikasi eksekutif: halaman Microsoft tidak boleh tampil di iframe, jadi dibuka di
// jendela kecil. Setelah selesai, jendela itu menyerahkan hasilnya (#microsoft_token / #microsoft_error) ke iframe.
const RESULT = "ditsama-sso";
const RECEIVED = "ditsama-sso-received";

/** Di iframe: buka jendela login; onResult(hash) dipanggil sekali bila selesai. null = jendela diblokir browser. */
export function openSsoPopup(url, onResult) {
  const popup = window.open(url, "ditsama-sso", "popup,width=520,height=680");
  if (!popup) return null;
  const receive = (e) => {
    if (e.origin !== window.location.origin || e.source !== popup || e.data?.type !== RESULT) return;
    window.removeEventListener("message", receive);
    popup.postMessage({ type: RECEIVED }, window.location.origin);
    onResult(String(e.data.hash || ""));
  };
  window.addEventListener("message", receive);
  return () => window.removeEventListener("message", receive);
}

/**
 * Di jendela login yang kembali dari Microsoft: serahkan hasil ke iframe pembukanya, lalu tutup jendela.
 * null = bukan jendela login. Promise false = tidak ada yang menerima, jadi jendela ini masuk sendiri seperti biasa.
 */
export function handOffSso() {
  if (typeof window === "undefined" || !window.opener || window.self !== window.top) return null;
  const { hash, origin } = window.location;
  if (!/[#&]microsoft_(token|error)=/.test(hash)) return null;
  return new Promise((resolve) => {
    const done = (ok) => { clearTimeout(timer); window.removeEventListener("message", receive); resolve(ok); if (ok) window.close(); };
    const receive = (e) => { if (e.origin === origin && e.data?.type === RECEIVED) done(true); };
    const timer = setTimeout(() => done(false), 1500);
    window.addEventListener("message", receive);
    // hanya diterima bila pembukanya halaman dashboard ini
    window.opener.postMessage({ type: RESULT, hash }, origin);
  });
}

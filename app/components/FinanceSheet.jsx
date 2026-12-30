// Kartu Spreadsheet Keuangan di halaman Keuangan: tautan ke spreadsheet yang tersinkron dua arah dengan dashboard.
// Sinkron berjalan saat tombol "Sinkronkan sekarang" diklik, dan otomatis tiap 12 jam (lebih sering menghabiskan jatah database).
// Administrator bisa menampilkan kunci sinkron untuk dipasang di Apps Script (Script Properties > SYNC_KEY).
import { useState } from "react";
import { FIN_SHEET_URL } from "../config.js";
import { api, errorText } from "../lib/api.js";
import { canEditFinance, canManageUsers } from "../lib/format.js";
import { useAuthStore } from "../stores/auth.js";
import { toast } from "./feedback.jsx";
import { refreshFinance } from "./Finance.jsx";
import { Icon } from "./Icon.jsx";
import { Spinner } from "./ui.jsx";

export function FinanceSheet() {
  const session = useAuthStore((s) => s.session);
  const [key, setKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [result, setResult] = useState(null);
  const admin = canManageUsers(session);

  async function sync() {
    setSyncing(true);
    setResult(null);
    try {
      const { data } = await api("/financial/sheet-sync", { method: "POST" });
      setResult(data);
      refreshFinance();
      toast(data.running ? "Sinkron masih berjalan di spreadsheet." : data.notes.length ? "Sinkron selesai, ada catatan yang perlu dicek." : "Sinkron selesai.");
    } catch (e) { toast(errorText(e), "err"); }
    finally { setSyncing(false); }
  }

  async function showKey() {
    setBusy(true);
    try { setKey((await api("/financial/sheet-sync-key")).data.key); }
    catch (e) { toast(errorText(e), "err"); }
    finally { setBusy(false); }
  }
  async function copy() {
    try { await navigator.clipboard.writeText(key); toast("Kunci disalin."); }
    catch { toast("Salin manual: blok teks kunci lalu Ctrl+C.", "err"); }
  }

  return (
    <section className="card">
      <div className="card-head">
        <div><h2 className="card-title">Spreadsheet Keuangan 2026</h2>
          <div className="card-sub">Tim keuangan bisa menambah, mengubah, dan menghapus pengajuan langsung di spreadsheet. Data dashboard dan spreadsheet disamakan otomatis tiap 12 jam, atau langsung lewat tombol Sinkronkan sekarang. PKS, pajak, dan periode baru tetap diinput di dashboard.</div></div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <a className="btn btn-sm" href={FIN_SHEET_URL} target="_blank" rel="noreferrer"><Icon name="external" size={15} />Buka spreadsheet</a>
          {canEditFinance(session) && (
            <button type="button" className="btn btn-sm btn-primary" onClick={sync} disabled={syncing}>
              {syncing ? <Spinner /> : <Icon name="refresh" size={15} />}{syncing ? "Menyinkronkan…" : "Sinkronkan sekarang"}
            </button>
          )}
        </div>
      </div>
      <div role="status">
        {syncing && <p className="hint">Menyamakan data dengan spreadsheet, bisa beberapa menit. Jangan mengetik di spreadsheet dulu.</p>}
        {result && (
          <div className="hint">
            {result.running
              ? "Sinkron masih berjalan di spreadsheet. Tunggu sekitar 3 menit, lalu muat ulang halaman ini dan cek tab Log Sinkron di spreadsheet."
              : `Disinkronkan pukul ${new Date(result.syncedAt).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" })}.`}
            {result.notes.length > 0 && <ul style={{ margin: "6px 0 0", paddingLeft: 18 }}>{result.notes.map((n, i) => <li key={i}>{n}</li>)}</ul>}
          </div>
        )}
      </div>
      {admin && (
        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          {!key ? (
            <button type="button" className="btn btn-sm" onClick={showKey} disabled={busy}>Tampilkan kunci sinkron (Administrator)</button>
          ) : (
            <>
              <input readOnly value={key} aria-label="Kunci sinkron" onFocus={(e) => e.target.select()} style={{ flex: "1 1 320px", fontFamily: "monospace" }} />
              <button type="button" className="btn btn-sm btn-primary" onClick={copy}>Salin</button>
              <button type="button" className="btn btn-sm" onClick={() => setKey("")}>Sembunyikan</button>
              <p className="hint" style={{ flexBasis: "100%", margin: 0 }}>Tempel di Apps Script spreadsheet: Project Settings → Script Properties → SYNC_KEY. Jangan dibagikan.</p>
            </>
          )}
        </div>
      )}
    </section>
  );
}

// Kartu Spreadsheet Keuangan di halaman Keuangan: tautan ke spreadsheet yang tersinkron dua arah dengan dashboard.
// Administrator bisa menampilkan kunci sinkron untuk dipasang di Apps Script (Script Properties > SYNC_KEY).
import { useState } from "react";
import { FIN_SHEET_URL } from "../config.js";
import { api, errorText } from "../lib/api.js";
import { canManageUsers } from "../lib/format.js";
import { useAuthStore } from "../stores/auth.js";
import { toast } from "./feedback.jsx";
import { Icon } from "./Icon.jsx";

export function FinanceSheet() {
  const session = useAuthStore((s) => s.session);
  const [key, setKey] = useState("");
  const [busy, setBusy] = useState(false);
  const admin = canManageUsers(session);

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
          <div className="card-sub">Tim keuangan bisa menambah, mengubah, dan menghapus pengajuan langsung di spreadsheet. Sinkron dua arah dengan dashboard tiap 5 menit; PKS, pajak, dan periode baru tetap diinput di dashboard.</div></div>
        <a className="btn btn-sm" href={FIN_SHEET_URL} target="_blank" rel="noreferrer"><Icon name="external" size={15} />Buka spreadsheet</a>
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

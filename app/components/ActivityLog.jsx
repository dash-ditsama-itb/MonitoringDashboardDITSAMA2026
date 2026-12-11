// Riwayat edit kegiatan di bagian paling bawah Data Kegiatan: siapa menambah, mengubah, menandai selesai,
// menghapus, atau mengimpor kegiatan, dan apa yang berubah. Hanya Administrator (semua program) dan PIC
// (program perannya) yang melihatnya; backend juga menyaring per program.
import { useState } from "react";
import { editablePrograms, fmtDateTime, fmtRelative, programLabel } from "../lib/format.js";
import { useAuthStore } from "../stores/auth.js";
import { useApi } from "../stores/data.js";
import { ErrorNote, TableSkeleton } from "./ui.jsx";

const ACTIONS = {
  create: ["Menambah", "ok"],
  update: ["Mengubah", "warn"],
  done: ["Menandai selesai", "ok"],
  undone: ["Membatalkan selesai", "warn"],
  delete: ["Menghapus", "crit"],
  import: ["Mengimpor", "idle"],
};
const PAGE = 50;
const MAX = 200;

export function ActivityLog() {
  const session = useAuthStore((s) => s.session);
  const mine = editablePrograms(session);
  const [program, setProgram] = useState("");
  const [limit, setLimit] = useState(PAGE);
  const res = useApi("/activity-logs", { ...(program ? { program } : {}), limit }, { enabled: mine.length > 0 });
  if (!mine.length) return null;
  const logs = res.data?.data;

  return (
    <section className="card">
      <div className="card-head">
        <div><h2 className="card-title">Riwayat edit</h2>
          <div className="card-sub">Siapa menambah, mengubah, menandai selesai, menghapus, atau mengimpor kegiatan · hanya terlihat oleh Administrator dan PIC</div></div>
        {mine.length > 1 && (
          <select className="tb-select" aria-label="Saring program riwayat" value={program}
            onChange={(e) => { setProgram(e.target.value); setLimit(PAGE); }}>
            <option value="">Semua program saya</option>
            {mine.map((p) => <option key={p.api} value={p.api}>{p.label}</option>)}
          </select>
        )}
      </div>
      <ErrorNote error={res.error} onRetry={() => res.reload()} />
      {!logs ? (res.loading && <TableSkeleton />) : !logs.length ? (
        <div className="empty-inline">Belum ada riwayat. Perubahan kegiatan dicatat sejak fitur ini dipasang.</div>
      ) : (
        <>
          <div className="tbl-scroll"><table className="tbl compact">
            <thead><tr><th>Waktu</th><th>Akun</th><th>Aksi</th><th>Kegiatan</th><th>Keterangan</th></tr></thead>
            <tbody>{logs.map((l) => {
              const [label, tone] = ACTIONS[l.action] || [l.action, "idle"];
              return (
                <tr key={l.id}>
                  <td title={fmtDateTime(l.createdAt)}><div className="cell-strong">{fmtRelative(l.createdAt)}</div>
                    <div className="row-meta"><span>{fmtDateTime(l.createdAt)}</span></div></td>
                  <td><div className="cell-strong">{l.userName}</div><div className="row-meta"><span className="trunc">{l.userEmail}</span></div></td>
                  <td><span className={"pill " + tone}>{label}</span></td>
                  <td className="wrap"><div className="cell-strong">{l.activityName}</div>
                    <div className="row-meta"><span>{programLabel(l.program)}</span></div></td>
                  <td className="wrap"><Changes log={l} /></td>
                </tr>
              );
            })}</tbody>
          </table></div>
          {logs.length >= limit && limit < MAX && (
            <div style={{ display: "flex", justifyContent: "center", paddingTop: 12 }}>
              <button type="button" className="btn btn-sm" onClick={() => setLimit((n) => Math.min(n + PAGE, MAX))}>Tampilkan lebih banyak</button>
            </div>
          )}
        </>
      )}
    </section>
  );
}

function Changes({ log }) {
  const list = log.changes || [];
  if (log.action === "delete") {
    const date = list.find((c) => c.field === "Tanggal")?.from;
    return <span className="muted">Kegiatan dihapus{date ? ` (tanggal ${date})` : ""}</span>;
  }
  if (log.action === "import") return <span>{list[0]?.to || "–"}</span>;
  if (log.action === "create") return <span className="muted">Kegiatan baru</span>;
  if (log.action === "done") return <span className="muted">Status: Belum selesai → Selesai</span>;
  if (log.action === "undone") return <span className="muted">Status: Selesai → Belum selesai</span>;
  if (!list.length) return <span className="muted">–</span>;
  return (
    <ul style={{ margin: 0, paddingLeft: 16 }}>
      {list.map((c, i) => (
        <li key={i}><b>{c.field}</b>: {c.from || "–"} → {c.to || "–"}</li>
      ))}
    </ul>
  );
}

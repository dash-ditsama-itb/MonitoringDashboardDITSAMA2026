// Nilai capaian kegiatan "Pengumuman Nilai Ujian" SIAP ITB di halaman Peserta (tab SIAP ITB).
// Sumber: GET /dashboard/peserta/siap/nilai-ujian = kegiatan SIAP yang namanya memuat "Pengumuman Nilai Ujian",
// dicocokkan dengan rata-rata nilai ujian di tanggal yang disebut namanya (kolom Nilai_<tgl> di sheet peserta SIAP).
// Backend mengisinya sendiri setiap kali data sheet dibaca ulang; tombol di sini hanya untuk "sinkronkan sekarang".
import { api as request, errorText } from "../lib/api.js";
import { canEditActivity, fmtDate, fmtNum, fmtScore } from "../lib/format.js";
import { useAuthStore } from "../stores/auth.js";
import { invalidate, useApi } from "../stores/data.js";
import { toast } from "./feedback.jsx";
import { Icon } from "./Icon.jsx";
import { useState } from "react";
import { ErrorNote, Spinner } from "./ui.jsx";

export const SIAP_NILAI_UJIAN = "/dashboard/peserta/siap/nilai-ujian";
const PROGRAM = "siap_itb";

const status = (x) =>
  !x.examKey ? ["Tanggal ujian tidak dikenali", "crit"]
  : x.value == null ? ["Belum ada nilai di sheet", "idle"]
  : x.value === x.current ? ["Sudah masuk", "ok"]
  : ["Menunggu sinkron", "warn"];

export function SiapNilaiUjian() {
  const session = useAuthStore((s) => s.session);
  const canWrite = canEditActivity(session, PROGRAM);
  const api = useApi(SIAP_NILAI_UJIAN);
  const [busy, setBusy] = useState(false);
  const d = api.data?.data;
  const items = d?.items || [];
  const pending = items.filter((x) => x.value != null && x.value !== x.current);

  const sync = async () => {
    setBusy(true);
    try {
      const out = await request(SIAP_NILAI_UJIAN, { method: "POST" });
      toast(`${fmtNum(out.data.updated)} kegiatan diperbarui nilai capaiannya.`);
      invalidate(SIAP_NILAI_UJIAN, "/activities", "/dashboard", "/activity-logs");
    } catch (e) { toast(errorText(e), "err"); }
    finally { setBusy(false); }
  };

  return (
    <section className="card">
      <div className="card-head">
        <div><h2 className="card-title">Nilai capaian Pengumuman Nilai Ujian <span className="title-prog">SIAP ITB</span></h2>
          <div className="card-sub">Rata-rata nilai tiap ujian otomatis masuk ke nilai capaian kegiatan "Pengumuman Nilai Ujian" di Data Kegiatan</div></div>
        {canWrite && d && pending.length > 0 && (
          <button type="button" className="btn btn-primary btn-sm" onClick={sync} disabled={busy}>
            {busy ? <Spinner /> : <Icon name="check" size={15} />}Sinkronkan {fmtNum(pending.length)} sekarang
          </button>
        )}
      </div>
      <ErrorNote error={api.error} onRetry={() => api.reload()} />
      {!d ? (api.loading && <div className="note"><Spinner />Mencocokkan kegiatan dengan nilai ujian…</div>) : !items.length ? (
        <div className="empty-inline">Belum ada kegiatan SIAP ITB bernama "Pengumuman Nilai Ujian …" di Data Kegiatan.</div>
      ) : <>
        <div className="tbl-scroll"><table className="tbl compact">
          <thead><tr>
            <th>Kegiatan</th><th>Tanggal kegiatan</th><th>Ujian</th><th className="num">Rata-rata ujian</th><th className="num">Nilai capaian</th><th>Status</th>
          </tr></thead>
          <tbody>{items.map((x) => {
            const [text, tone] = status(x);
            const exam = d.exams.find((e) => e.examKey === x.examKey);
            return (
              <tr key={x.id}>
                <td><div className="cell-strong">{x.name}</div></td>
                <td>{x.date ? fmtDate(x.date) : "–"}</td>
                <td>{x.examLabel ?? "–"}{x.matchedBy === "date" && <div className="row-meta"><span>ujian terakhir sebelum tanggal kegiatan</span></div>}</td>
                <td className="num">{fmtScore(x.averageScore)}{exam?.gradedCount ? <small className="muted" style={{ display: "block" }}>{fmtNum(exam.gradedCount)} peserta</small> : null}</td>
                <td className="num"><b>{x.current == null ? "–" : x.current + "%"}</b></td>
                <td><span className={"pill " + tone}>{text}</span></td>
              </tr>
            );
          })}</tbody>
        </table></div>
        <p className="hint">
          Cara kerja: kegiatan SIAP ITB yang namanya memuat <b>Pengumuman Nilai Ujian</b> diberi nilai capaian = rata-rata nilai ujian yang tanggalnya disebut di nama kegiatan
          (misalnya "Pengumuman Nilai Ujian 5 Desember 2026" → ujian 5 Des 2026), dibulatkan. Bila nama tidak memuat tanggal, dipakai ujian terakhir sebelum tanggal kegiatan.
          Pengisiannya otomatis setiap kali data sheet peserta dibaca ulang (paling lambat beberapa menit setelah sheet diisi, atau segera setelah tombol Muat ulang),
          dan tercatat di Riwayat edit atas nama "Otomatis (nilai ujian SIAP)". Nilai capaian yang diisi manual untuk kegiatan ini akan diganti dengan rata-rata dari sheet.
        </p>
      </>}
    </section>
  );
}

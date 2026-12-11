import { RequireAccess } from "../../components/Access.jsx";
import { ActivitiesTable } from "../../components/Activities.jsx";
import { ActivityLog } from "../../components/ActivityLog.jsx";
import { Bar, ErrorNote, Kpi, PageHead, SkeletonCard } from "../../components/ui.jsx";
import { ALL_PERIODS, editablePrograms, fmtNum, pct, progColor, PROGRAMS_AZ } from "../../lib/format.js";
import { useAuthStore } from "../../stores/auth.js";
import { useApi } from "../../stores/data.js";
import { useUiStore } from "../../stores/ui.js";

export default function InputData() {
  return <RequireAccess area="activities" page="Data Kegiatan"><InputPage /></RequireAccess>;
}

function InputPage() {
  const session = useAuthStore((s) => s.session);
  const mine = editablePrograms(session);
  const sub = !mine.length
    ? "Lihat dan ekspor kegiatan semua program. Peran Anda hanya dapat melihat data kegiatan."
    : mine.length < PROGRAMS_AZ.length
      ? `Catat dan kelola kegiatan. Anda dapat mengubah data ${mine.map((p) => p.label).join(", ") || "–"}; program lain hanya bisa dilihat.`
      : "Catat, impor, dan kelola kegiatan semua program.";
  return (
    <div className="page">
      <PageHead title="Data Kegiatan" sub={sub} />
      <Recap />
      <ActivitiesTable title="Semua kegiatan" />
      <ActivityLog />
    </div>
  );
}

// Rekap di atas tabel: status semua kegiatan (semua periode, sama dengan isi tabel) dan selesai/total per program.
// Klik satu program = menyaring tabel di bawahnya ke program itu (klik lagi untuk melepas).
function Recap() {
  const picked = useUiStore((s) => s.act.program);
  const patch = useUiStore((s) => s.patch);
  const { data, error, reload } = useApi("/dashboard", { period: ALL_PERIODS });
  const d = data?.data;
  if (!d) return error ? <ErrorNote error={error} onRetry={() => reload()} /> : <SkeletonCard lines={3} />;
  const k = d.kpi;
  const rows = PROGRAMS_AZ.map((p) => {
    const it = d.portfolio.find((x) => x.program === p.api);
    return { ...p, done: it?.completedActivities ?? 0, total: it?.totalActivities ?? 0 };
  });
  return (
    <>
      <div className="kpi-row five">
        <Kpi icon="clipboard" label="Total kegiatan" value={fmtNum(k.totalActivities)} hint="semua program dan periode" />
        <Kpi icon="checkCircle" label="Selesai" value={fmtNum(k.totalDone)} hint={`${pct(k.totalDone, k.totalActivities)}% dari semua kegiatan`} />
        <Kpi icon="trend" label="Sedang berlangsung" value={fmtNum(k.totalOngoing)} hint="berjalan hari ini" />
        <Kpi icon="calendar" label="Akan datang" value={fmtNum(k.totalUpcoming)} hint="belum dimulai" />
        <Kpi icon="alert" tone={k.totalLate ? "t-neg" : ""} label="Telat update" value={fmtNum(k.totalLate)} hint="sudah lewat, belum ditandai selesai" />
      </div>
      <section className="card">
        <div className="card-head"><div><h2 className="card-title">Rekap per program</h2>
          <div className="card-sub">Kegiatan selesai / total · klik program untuk menyaring tabel di bawah</div></div></div>
        <ul className="recap-list">
          {rows.map((p) => (
            <li key={p.api}>
              <button type="button" className={picked === p.api ? "on" : ""} aria-pressed={picked === p.api}
                onClick={() => patch("act", { program: picked === p.api ? "" : p.api, page: 1 })}>
                <span className="prog-name"><span className="port-dot" style={{ background: progColor(p.api) }} aria-hidden="true" />{p.label}</span>
                <Bar value={pct(p.done, p.total)} tone={p.total && p.done === p.total ? "ok" : ""} />
                <b>{fmtNum(p.done)}/{fmtNum(p.total)}</b>
              </button>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}

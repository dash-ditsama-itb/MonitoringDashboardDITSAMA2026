import { useState } from "react";
import { data } from "react-router";
import { api } from "../../lib/api.js";
import { RequireAccess } from "../../components/Access.jsx";
import { ActivitiesTable, useActivityActions } from "../../components/Activities.jsx";
import { ActivityForm } from "../../components/ActivityForm.jsx";
import { Gantt } from "../../components/Gantt.jsx";
import { Icon } from "../../components/Icon.jsx";
import { InfoTip } from "../../components/InfoTip.jsx";
import { lastPerformed, ProgramProgress } from "../../components/ProgressSummary.jsx";
import { ErrorNote, PageHead, PageSkeleton, Pending, ProgramAbout } from "../../components/ui.jsx";
import { activityStatus, ALL_PERIODS, canEditActivity, CURRENT_PERIOD, fmtDate, periodText, phaseLabel, programByKey, PROG_COLORS, setActivityPrograms } from "../../lib/format.js";
import { RekapPeserta } from "../../components/RekapPeserta.jsx";
import { ProgramIssueSummary } from "../../components/IssueSummary.jsx";
import { SugtSummary } from "../../components/Sugt.jsx";
import { PHASES } from "../../config.js";
import { useAuthStore } from "../../stores/auth.js";
import { useApi } from "../../stores/data.js";

export async function clientLoader({ params }) {
  const key = params.programKey ?? "SUGT";
  // program tambahan belum dimuat saat halaman dibuka langsung
  if (!programByKey(key)) setActivityPrograms(await api("/activity-programs").then((r) => r.data).catch(() => []));
  const program = programByKey(key);
  if (!program) throw data(`Program "${params.programKey}" tidak dikenal.`, { status: 404 });
  return { program };
}

const phaseColor = (ph) => PROG_COLORS[Math.max(0, PHASES.findIndex(([v]) => v === ph)) % PROG_COLORS.length];

export default function ProgramDashboard({ loaderData }) {
  return <RequireAccess area="activities" page="Dashboard program">
    {/* program lain = halaman baru: dipasang ulang agar data program sebelumnya tidak tampil di bawah judul baru */}
    <ProgramPage key={loaderData.program.key} loaderData={loaderData} />
  </RequireAccess>;
}

function ProgramPage({ loaderData }) {
  const { program } = loaderData;
  // periode berjalan = bawaan; angka, agenda, dan linimasa mengikuti periode terpilih
  const [period, setPeriod] = useState(CURRENT_PERIOD);
  const { data: res, error, loading, reload } = useApi("/dashboard/activity/program/" + program.api, { period });
  const d = res?.data;
  const all = d?.period?.choice === ALL_PERIODS;
  const withPeriod = all || new Set((d?.timeline || []).map((t) => t.period ?? "")).size > 1;

  return (
    <div className="page">
      <PageHead title={<>{program.fullName}{program.label !== program.fullName && <span className="title-abbr">{program.label}</span>}</>} />
      <ErrorNote error={error} onRetry={() => reload()} />
      <ProgramAbout program={program} />
      {!d ? <PageSkeleton kpis={0} /> : (
        <Pending busy={loading}>
          {d.periods?.length > 1 && (
            <div className="period-chips" role="group" aria-label="Pilih periode">
              {d.periods.map((p) => {
                const value = p.current ? CURRENT_PERIOD : p.label ?? "Tanpa periode";
                const on = !all && (d.period.label ?? null) === (p.label ?? null) && (p.label !== null || d.period.choice === "Tanpa periode");
                return <button key={p.label ?? "-"} type="button" className={"period-chip" + (on ? " on" : "")} aria-pressed={on} onClick={() => setPeriod(value)}>
                  {periodText(p.label)}{p.current && <small>berjalan</small>}</button>;
              })}
              <button type="button" className={"period-chip" + (all ? " on" : "")} aria-pressed={all} onClick={() => setPeriod(ALL_PERIODS)}>Semua periode</button>
            </div>
          )}
          <ProgramProgress program={program} kpi={d.kpi} last={lastPerformed(d.activities)} period={d.period} periods={d.periods} />
          {program.api === "sugt" && <SugtSummary />}
          <div className="grid g-2">
            <MilestoneCard title="Sedang berlangsung" info="ongoing" tone="green" items={byStatus(d.activities, "ongoing")} program={program}
              empty="Tidak ada kegiatan hari ini." />
            <MilestoneCard title="Telat update" info="late" tone="orange" items={byStatus(d.activities, "late")} program={program} bulk
              empty="Semua kegiatan yang sudah lewat sudah ditandai selesai." />
          </div>
          <MilestoneCard title="Agenda mendatang" info="upcoming" tone="yellow" items={byStatus(d.activities, "upcoming")} program={program}
            empty="Belum ada kegiatan yang tanggalnya setelah hari ini." />
          <section className="card">
            <div className="card-head"><div><h2 className="card-title with-info">Linimasa fase kegiatan<InfoTip k="timeline" /></h2><div className="card-sub">Rentang tanggal tiap fase program ini{d.period?.label && !all ? ` · ${periodText(d.period.label)}` : withPeriod ? " · dipisah per periode" : ""}</div></div></div>
            <Gantt rows={d.timeline.map((t) => ({
              key: (t.period ?? "") + t.phase, label: (withPeriod ? periodText(t.period) + " · " : "") + phaseLabel(t.phase),
              color: phaseColor(t.phase), start: t.startDate, end: t.endDate, count: t.activityCount,
            }))} />
          </section>
        </Pending>
      )}
      <RekapPeserta program={program.api} programLabel={program.label} period={d?.period} />
      <ProgramIssueSummary program={program} period={d?.period?.choice ?? period} />
      <ActivitiesTable fixedProgram={program.api} title={"Kegiatan " + program.label} />
    </div>
  );
}

// kegiatan per status, urut tanggal (terlama di atas; Telat update = yang paling lama belum diupdate di atas).
// Agenda = Akan Datang: tanggal setelah hari ini, atau agenda belum bertanggal (di bawah)
const byStatus = (activities = [], status) => activities.filter((a) => activityStatus(a) === status)
  .sort((a, b) => (a.date ? new Date(a.date) : Infinity) - (b.date ? new Date(b.date) : Infinity));

const MILESTONE_LIMIT = 8; // sisanya lewat "Lihat semua"

// daftar kegiatan Berlangsung / Telat update / Agenda + tombol Isi data / Selesai / Hapus;
// bulk: kotak centang + Pilih semua + Tandai selesai sekaligus (dipakai di Telat update)
function MilestoneCard({ title, info, tone, items, program, empty, bulk }) {
  const session = useAuthStore((s) => s.session);
  const can = canEditActivity(session, program.api);
  const actions = useActivityActions();
  const [form, setForm] = useState(null);
  const [all, setAll] = useState(false);
  const [picked, setPicked] = useState(() => new Set());
  const shown = all ? items : items.slice(0, MILESTONE_LIMIT);
  const multi = bulk && can && items.length > 0;
  // pilihan hanya untuk kegiatan yang masih ada di daftar
  const chosen = items.filter((a) => picked.has(a.id));
  const allPicked = items.length > 0 && chosen.length === items.length;
  const pick = (id) => setPicked((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const markChosen = async () => { if (await actions.markDoneMany(chosen)) setPicked(new Set()); };
  return (
    <section className="card">
      <div className="card-head">
        <div className="card-title-row"><h2 className="card-title with-info">{title}<InfoTip k={info} /></h2><span className={"nav-badge " + tone}>{items.length}</span></div>
      </div>
      {multi && (
        <div className="ms-bulk">
          <label className="ms-pick">
            <input type="checkbox" checked={allPicked} onChange={() => setPicked(allPicked ? new Set() : new Set(items.map((a) => a.id)))} />
            Pilih semua ({items.length})
          </label>
          <button type="button" className="btn btn-sm btn-primary" disabled={!chosen.length || actions.busyId === "bulk"} onClick={markChosen}>
            <Icon name="check" size={15} />{actions.busyId === "bulk" ? "Menandai…" : `Tandai selesai (${chosen.length})`}
          </button>
        </div>
      )}
      {!items.length ? <div className="empty-inline">{empty}</div> : (
        <ul className="ms-list">
          {shown.map((a) => (
            <li key={a.id} className={(actions.busyId === a.id || (actions.busyId === "bulk" && picked.has(a.id)) ? "busy" : "") + (multi ? " pickable" : "")}>
              {multi && <input type="checkbox" className="ms-check" checked={picked.has(a.id)} onChange={() => pick(a.id)} aria-label={"Pilih " + a.name} />}
              <div className="ms-txt"><b>{a.name}</b>
                <small><Icon name="calendar" size={13} />{a.date ? fmtDate(a.date, { weekday: "short" }) : "Belum dijadwalkan"}{a.phase && " · " + phaseLabel(a.phase)}{a.location && " · " + a.location}</small>
              </div>
              {can && (
                <div className="row-actions">
                  <button type="button" className="btn btn-sm" onClick={() => setForm(a)}><Icon name="pencil" size={15} />Isi data</button>
                  <button type="button" className="icon-btn" title="Tandai selesai" aria-label={"Tandai selesai " + a.name} onClick={() => actions.toggleDone(a)}><Icon name="check" size={16} /></button>
                  <button type="button" className="icon-btn danger" title="Hapus" aria-label={"Hapus " + a.name} onClick={() => actions.remove(a)}><Icon name="trash" size={16} /></button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      {items.length > MILESTONE_LIMIT && (
        <button type="button" className="see-more" onClick={() => setAll(!all)}>
          {all ? "Tampilkan lebih sedikit" : `Lihat semua (${items.length})`}<Icon name={all ? "up" : "down"} size={15} />
        </button>
      )}
      <ActivityForm open={!!form} activity={form} defaultProgram={program.api} initialMode="ongoing" onClose={() => setForm(null)} />
    </section>
  );
}

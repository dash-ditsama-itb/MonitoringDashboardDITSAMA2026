// Kartu kemajuan: persentase + uraian kegiatan terakhir yang sudah terlaksana.
import { useState } from "react";
import {
  activityStatus, attendance, fmtDate, fmtDateLong, fmtNum, fmtRelative, pct, periodText, phaseLabel, programLabel, progressLabel,
} from "../lib/format.js";
import { ActivityDetail } from "./Activities.jsx";
import { Icon } from "./Icon.jsx";
import { InfoTip } from "./InfoTip.jsx";
import { Bar, StatusBadge } from "./ui.jsx";

// kegiatan terakhir yang sudah terlaksana (tanggal hari ini atau sebelumnya, paling baru)
export function lastPerformed(activities) {
  const today = new Date(); today.setHours(23, 59, 59, 999);
  return activities
    .filter((a) => a.date && new Date(a.date) <= today)
    .sort((a, b) => new Date(b.date) - new Date(a.date) || new Date(b.createdAt) - new Date(a.createdAt))[0] || null;
}

// kalimat ringkas dari data kegiatan: kapan, di mana, kehadiran, nilai, isu
function describe(a) {
  const att = attendance(a.participants);
  const parts = [`Dilaksanakan ${fmtDateLong(a.date)}${a.location ? ` di ${a.location}` : ""}${a.phase ? ` (${phaseLabel(a.phase)})` : ""}.`];
  if (att.reg) parts.push(`Dihadiri ${att.pres.toLocaleString("id-ID")} dari ${att.reg.toLocaleString("id-ID")} peserta terdaftar (${att.pct}%).`);
  const scores = [a.achievementValue != null && `nilai capaian ${a.achievementValue}`, a.feedback != null && `umpan balik ${a.feedback}`].filter(Boolean);
  if (scores.length) parts.push(scores.join(" dan ").replace(/^./, (c) => c.toUpperCase()) + ".");
  if (a.progress) parts.push(`Keberjalanan: ${progressLabel(a.progress)}.`);
  if (a.issues?.length) parts.push(`${a.issues.length} isu tercatat.`);
  return parts.join(" ");
}

/**
 * last: kegiatan lengkap (rincian bisa dibuka) atau ringkasan kalender (tanpa peserta/nilai).
 * info: kunci keterangan (lib/kpi.js); kpi: jumlah kegiatan per status, ditampilkan di keterangan.
 * value/unit/note opsional: angka besar (mis. "3/10") + satuannya + keterangan di bawah bar; default `${progress}%`.
 * status opsional: [label, nada] status program, tampil di samping angka.
 * second opsional: angka kedua di bawahnya { label, value, unit, progress } (mis. Kegiatan Selesai).
 * links opsional: tautan rincian per program; kartu jadi dua baris: angka utama + tautan, angka kedua + kegiatan terakhir.
 */
export function ProgressSummary({ label, info, progress, value, unit, note, status, second, links, others, othersLabel = "Periode lain", kpi, last, showProgram }) {
  const [open, setOpen] = useState(false);
  const full = !!last?.participants;
  const name = showProgram ? `${programLabel(last?.program)} — ${last?.name}` : last?.name;
  const secondBlock = second && (
    <div className="pc-second">
      <span className="kpi-lab"><Icon name="checkCircle" size={15} />{second.label}</span>
      <div className="pc-valrow"><b className="pc-val sm">{second.value}</b>{second.unit && <span className="pc-unit">{second.unit}</span>}</div>
      <Bar value={second.progress} tone={second.progress >= 80 ? "ok" : second.progress >= 50 ? "" : "warn"} />
    </div>
  );
  return (
    <section className={"card progress-card" + (links ? " with-links" : "")}>
      <div className="pc-progress">
        <span className="kpi-lab"><Icon name="trend" size={15} />{label}<InfoTip k={info} now={kpi && `Saat ini: ${kpi.totalDone} selesai dari ${kpi.totalActivities} kegiatan (${kpi.totalOngoing} berlangsung, ${kpi.totalLate ?? 0} telat update, ${kpi.totalUpcoming} akan datang).`} /></span>
        <div className="pc-valrow"><b className="pc-val">{value ?? progress + "%"}</b>{unit && <span className="pc-unit">{unit}</span>}
          {status && <span className={"pill pc-status " + status[1]}>{status[0]}</span>}</div>
        <Bar value={progress} tone={progress >= 80 ? "ok" : progress >= 50 ? "" : "warn"} />
        {note && <span className="pc-note">{note}</span>}
        {others?.length > 0 && (
          <div className="pc-periods">
            <span className="kpi-lab">{othersLabel}</span>
            {others.map((p) => (
              <div key={p.label ?? "-"} className="pc-period">
                <span>{periodText(p.label)}{p.current && <span className="pill">berjalan</span>}</span>
                <span className="pc-period-val">{fmtNum(p.done)}/{fmtNum(p.total)} ({pct(p.done, p.total)}%)<Bar value={pct(p.done, p.total)} tone={p.done === p.total ? "ok" : ""} /></span>
              </div>
            ))}
          </div>
        )}
        {!links && secondBlock}
      </div>
      {links && (
        <div className="pc-links">
          <span className="kpi-lab"><Icon name="grid" size={15} />Rincian per Program<InfoTip k="programLinks" /></span>
          <span className="pc-note">Klik program untuk membuka Dashboard Program.</span>
          <div className="prog-links">{links}</div>
        </div>
      )}
      {links && secondBlock}
      <div className="pc-last">
        <span className="kpi-lab"><Icon name="checkCircle" size={15} />Kegiatan Terakhir<InfoTip k="lastActivity" /></span>
        {!last ? <p className="pc-desc muted">Belum ada kegiatan yang terlaksana.</p> : (
          <>
            <div className="pc-head">
              {full
                ? <button type="button" className="row-link" onClick={() => setOpen(true)}>{name}</button>
                : <b className="pc-name">{name}</b>}
              <StatusBadge status={activityStatus(last)} />
            </div>
            <p className="pc-desc">{describe(last)}</p>
            <div className="row-meta">
              <span title={fmtDate(last.date)}>{fmtRelative(last.date)}</span>
              {last.pic && <span>PIC {last.pic}</span>}
            </div>
          </>
        )}
      </div>
      {full && <ActivityDetail activity={open ? last : null} onClose={() => setOpen(false)} canEdit={false} />}
    </section>
  );
}

// lima indikator performa kegiatan (strip dari backend, nilai 0–100; 0 = belum terisi, tidak ada = tidak tersedia)
export const PERF = [
  ["achievementValue", "Nilai Capaian Peserta", "target"],
  ["attendancePercentage", "Performa Kehadiran Peserta", "userCheck"],
  ["activityProgress", "Performa Keberjalanan Kegiatan", "trend"],
  ["feedback", "Umpan Balik Peserta", "message"],
  ["issueAlert", "Nilai Isu & Peringatan", "alert"],
];

/** Kartu Performa 5 indikator. info: ganti kunci keterangan per indikator, empty: teks indikator kosong. */
export function Performance({ strip, title, sub = "Rata-rata seluruh kegiatan sesuai filter · tekan (i) untuk cara hitungnya",
  info = {}, empty = "belum ada kegiatan yang mengisi" }) {
  return (
    <section className="card">
      <div className="card-head"><div><h2 className="card-title">{title}</h2><div className="card-sub">{sub}</div></div></div>
      <ul className="perf">
        {PERF.map(([k, label, icon]) => {
          const v = strip[k];
          return (
            <li key={k}>
              <span className="perf-ic"><Icon name={icon} size={16} /></span>
              <span className="perf-lab">{label}<InfoTip k={info[k] || k} />{!v && <small>{empty}</small>}</span>
              <Bar value={v} tone={!v ? "" : v < 60 ? "crit" : v < 80 ? "warn" : "ok"} />
              <b className={"perf-val" + (v ? "" : " muted")}>{v == null ? "–" : v + "%"}</b>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

// program dihitung Selesai bila punya kegiatan dan semuanya Selesai
export const isProgramDone = (p) => p.totalActivities > 0 && p.completedActivities === p.totalActivities;

// status program dari kegiatannya: [label, nada pill]
export function programStatus(p) {
  if (isProgramDone(p)) return ["Selesai", "ok"];
  if (p.completedActivities > 0 || p.ongoingActivities > 0 || p.lateActivities > 0) return ["Sedang berlangsung", ""];
  return ["Belum dilaksanakan", "idle"];
}

/** Kemajuan satu program (dashboard utama terfilter & dashboard program): kegiatan selesai / total + status program.
 *  period: { choice, label } periode yang ditampilkan; periods: semua periode program, yang lain tampil sebagai rincian. */
export function ProgramProgress({ program, kpi, last, showProgram, period, periods }) {
  const all = period?.choice === "Semua periode";
  const scope = !period || (!period.label && !all) ? "" : all ? "semua periode" : periodText(period.label).toLowerCase();
  const note = kpi.totalActivities
    ? `${fmtNum(kpi.totalDone)} dari ${fmtNum(kpi.totalActivities)} kegiatan ${scope ? scope : "program"} selesai (${kpi.progress}%)`
    : "Belum ada kegiatan tercatat";
  const status = programStatus({ completedActivities: kpi.totalDone, ongoingActivities: kpi.totalOngoing, lateActivities: kpi.totalLate, totalActivities: kpi.totalActivities });
  // semua periode: rincian tiap periode; satu periode: periode lainnya
  const others = (periods || []).filter((p) => all || (p.label ?? "") !== (period?.label ?? ""));
  return <ProgressSummary label={"Kemajuan " + program.label + (scope ? ` · ${all ? "Semua periode" : periodText(period.label)}` : "")} info="programProgress" kpi={kpi} progress={kpi.progress}
    value={`${kpi.totalDone}/${kpi.totalActivities}`} unit={`kegiatan (${kpi.progress}%)`} note={note} status={status}
    others={periods?.length > 1 || all ? others : []} othersLabel={all ? "Rincian per periode" : "Periode lain"} last={last} showProgram={showProgram} />;
}

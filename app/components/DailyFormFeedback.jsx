// Umpan balik formulir harian tanpa nama narasumber (mis. MAUNG STEMBA): satu formulir per peserta per hari,
// nilai 1–4 per aspek (materi, relevansi, narasumber, mekanisme, konsumsi) beserta komentar dan saran.
// Data dari backend: dailyForms[] di /dashboard/dosen (tab Dosen_<program> berkolom "Hari").
import { useMemo, useState } from "react";
import { ChartCanvas } from "./ChartCanvas.jsx";
import { Icon } from "./Icon.jsx";
import { Bar, EmptyState, Kpi, SearchInput, Segmented } from "./ui.jsx";
import { fmtNum } from "../lib/format.js";

const ALL = "Semua";
const SARAN = "saran";
const ASPECT_COL = ["#204074", "#3a6db0", "#E08A2E", "#16A34A", "#9B5DE5", "#0EA5B7", "#C2410C"];
const DIST_COL = ["#C2410C", "#E8862B", "#9EC1E6", "#204074", "#16A34A"];   // nilai 1..skala
const PAGE = 30;

const num2 = (v) => (v == null ? "–" : Number(v).toLocaleString("id-ID", { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
const num1 = (v) => (v == null ? "–" : Number(v).toLocaleString("id-ID", { minimumFractionDigits: 1, maximumFractionDigits: 1 }));
// nada nilai relatif terhadap skala (3,5 dari 4 = 87,5%)
const toneOf = (v, scale) => { const p = (v / scale) * 100; return p >= 87.5 ? "ok" : p >= 75 ? "" : p >= 62.5 ? "warn" : "crit"; };
const shortDate = (s) => String(s || "").replace(/\s+\d{4}$/, "");

export function DailyFormFeedback({ form }) {
  const [day, setDay] = useState(ALL);
  const days = form.days;
  const cur = day === ALL ? null : days.find((d) => d.day === day);
  const aspects = cur ? cur.aspects : form.aspects;
  const scale = form.scale;
  const low = [...form.aspects].filter((a) => a.averageScore != null).sort((a, b) => a.averageScore - b.averageScore)[0];

  return (
    <>
      <div className="kpi-row six">
        <Kpi label="Formulir masuk" value={fmtNum(form.responses)} hint={`${days.length} hari`} icon="clipboard" />
        <Kpi label="Peserta mengisi" value={fmtNum(form.respondents)} hint="nama unik" icon="users" />
        <Kpi label="Asal sekolah" value={fmtNum(form.schools)} icon="building" />
        <Kpi label={`Rata-rata (1–${scale})`} value={num2(form.averageScore)} tone={toneOf(form.averageScore, scale)} icon="star" />
        <Kpi label="Skor umpan balik" value={num1(form.feedbackScore)} hint="skala 100" icon="trophy" />
        <Kpi label="Aspek terendah" value={low ? num2(low.averageScore) : "–"} hint={low?.label} icon="alert" />
      </div>

      <section className="card">
        <div className="card-head daily-head">
          <div><h2 className="card-title">Penilaian per aspek{cur && <span className="title-prog">{cur.day}</span>}</h2>
            <div className="card-sub">{cur
              ? `${cur.date} · ${fmtNum(cur.respondents)} formulir · rata-rata 1–${scale}`
              : `Semua hari · ${fmtNum(form.responses)} formulir · rata-rata 1–${scale}`} · batang warna = sebaran nilai</div></div>
          <Segmented label="Pilih hari" value={day} onChange={setDay}
            options={[[ALL, "Semua hari"], ...days.map((d) => [d.day, d.date ? `${d.day} · ${shortDate(d.date)}` : d.day])]} />
        </div>
        <AspectRows aspects={aspects} scale={scale} />
        {cur && <div className="asp-total"><span>Rata-rata {cur.day} · {aspects.length} aspek</span><b>{num2(cur.averageScore)}</b></div>}
      </section>

      <div className="grid g-2">
        <SpeakerByDay form={form} />
        <TrendCard form={form} />
      </div>
      <DayTable form={form} />

      <Comments form={form} day={day} />
    </>
  );
}

function AspectRows({ aspects, scale }) {
  return (
    <ul className="daily-asp">
      {aspects.map((a) => {
        const total = a.distribution.reduce((s, x) => s + x, 0) || 1;
        return (
          <li key={a.key}>
            <div className="daily-asp-top">
              <span title={a.question}>{a.label}</span>
              <b>{num2(a.averageScore)}</b>
            </div>
            <Bar value={((a.averageScore || 0) / scale) * 100} tone={toneOf(a.averageScore || 0, scale)} />
            <div className="daily-dist" title={a.distribution.map((c, i) => `Nilai ${i + 1}: ${c}`).join(" · ")}>
              {a.distribution.map((c, i) => c > 0 && (
                <span key={i} style={{ width: (c / total) * 100 + "%", background: DIST_COL[i] }}>{(c / total) >= 0.08 ? c : ""}</span>
              ))}
            </div>
            <small className="muted">{fmtNum(a.responseCount)} penilaian · {a.distribution.map((c, i) => `${i + 1}: ${c}`).join(" · ")}</small>
          </li>
        );
      })}
    </ul>
  );
}

// nilai angka di atas tiap batang
const barValues = {
  id: "barValues",
  afterDatasetsDraw(chart) {
    const { ctx } = chart;
    ctx.save();
    ctx.font = "700 12px system-ui, sans-serif";
    ctx.fillStyle = "#1A2233";
    ctx.textAlign = "center";
    chart.getDatasetMeta(0).data.forEach((bar, i) => {
      const v = chart.data.datasets[0].data[i];
      if (v != null) ctx.fillText(num2(v), bar.x, bar.y - 6);
    });
    ctx.restore();
  },
};

// diagram batang penilaian narasumber per hari, sumbu 0 sampai nilai maksimal skala (4)
function SpeakerByDay({ form }) {
  const key = form.aspects.find((a) => a.key === "narasumber")?.key;
  const rows = form.days.map((d) => ({ d, a: d.aspects.find((x) => x.key === key) }));
  const config = useMemo(() => ({
    type: "bar",
    data: {
      labels: rows.map(({ d }) => (d.date ? [d.day, shortDate(d.date)] : d.day)),
      datasets: [{
        label: "Kejelasan narasumber",
        data: rows.map(({ a }) => a?.averageScore ?? null),
        backgroundColor: rows.map(({ a }) => (a?.averageScore != null && a.averageScore === Math.max(...rows.map((r) => r.a?.averageScore ?? 0)) ? "#204074" : "#3a6db0")),
        borderRadius: 6, maxBarThickness: 64,
      }],
    },
    options: {
      responsive: true, maintainAspectRatio: false, layout: { padding: { top: 18 } },
      plugins: { legend: { display: false },
        tooltip: { callbacks: { label: (c) => `Rata-rata ${num2(c.parsed.y)} dari ${form.scale} · ${fmtNum(rows[c.dataIndex].a?.responseCount || 0)} penilaian` } } },
      scales: { y: { min: 0, max: form.scale, ticks: { stepSize: 1 } }, x: { grid: { display: false } } },
    },
    plugins: [barValues],
  }), [form]);
  if (!key) return null;
  const all = form.aspects.find((a) => a.key === key);
  return (
    <section className="card">
      <div className="card-head"><div><h2 className="card-title">Penilaian narasumber per hari</h2>
        <div className="card-sub">"{all.question}" · rata-rata 1–{form.scale}, maksimal {form.scale} · semua hari {num2(all.averageScore)}</div></div></div>
      <ChartCanvas config={config} height={300} />
    </section>
  );
}

function TrendCard({ form }) {
  const config = useMemo(() => ({
    type: "line",
    data: {
      labels: form.days.map((d) => d.day),
      datasets: [
        ...form.aspects.map((a, k) => ({
          label: a.label, borderColor: ASPECT_COL[k % ASPECT_COL.length], backgroundColor: ASPECT_COL[k % ASPECT_COL.length],
          data: form.days.map((d) => d.aspects.find((x) => x.key === a.key)?.averageScore ?? null), tension: 0.3, pointRadius: 3,
        })),
        { label: "Rata-rata", borderColor: "#1A2233", backgroundColor: "#1A2233", borderDash: [6, 4], borderWidth: 2,
          data: form.days.map((d) => d.averageScore), tension: 0.3, pointRadius: 0 },
      ],
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      plugins: { legend: { position: "bottom", labels: { boxWidth: 10, font: { size: 11 } } },
        tooltip: { callbacks: { label: (c) => `${c.dataset.label}: ${num2(c.parsed.y)}` } } },
      scales: { y: { min: Math.max(1, Math.floor(Math.min(...form.days.flatMap((d) => d.aspects.map((a) => a.averageScore ?? form.scale))) * 2) / 2 - 0.5), max: form.scale, ticks: { stepSize: 0.5 } },
        x: { grid: { display: false } } },
    },
  }), [form]);
  return (
    <section className="card">
      <div className="card-head"><div><h2 className="card-title">Tren per hari</h2>
        <div className="card-sub">Rata-rata tiap aspek dari hari ke hari · garis putus-putus = rata-rata semua aspek</div></div></div>
      <ChartCanvas config={config} height={300} />
    </section>
  );
}

function DayTable({ form }) {
  return (
    <section className="card">
      <div className="card-head"><div><h2 className="card-title">Ringkasan per hari</h2>
        <div className="card-sub">Rata-rata 1–{form.scale} · kuning = lebih rendah dari rata-rata aspek itu di semua hari</div></div></div>
      <div className="tbl-scroll">
        <table className="mini-tbl daily-tbl">
          <thead><tr><th>Hari</th><th className="num">Formulir</th>{form.aspects.map((a) => <th key={a.key} className="num" title={a.question}>{a.label}</th>)}<th className="num">Rata-rata</th></tr></thead>
          <tbody>{form.days.map((d) => (
            <tr key={d.day}>
              <td className="daily-day"><b>{d.day}</b><div className="muted small">{shortDate(d.date)}</div></td>
              <td className="num">{fmtNum(d.respondents)}</td>
              {form.aspects.map((a) => {
                const v = d.aspects.find((x) => x.key === a.key)?.averageScore;
                return <td key={a.key} className={"num" + (v != null && a.averageScore != null && a.averageScore - v >= 0.05 ? " below" : "")}>{num2(v)}</td>;
              })}
              <td className="num cell-strong">{num2(d.averageScore)}</td>
            </tr>
          ))}</tbody>
          <tfoot><tr><td>Semua hari</td><td className="num">{fmtNum(form.responses)}</td>
            {form.aspects.map((a) => <td key={a.key} className="num">{num2(a.averageScore)}</td>)}<td className="num cell-strong">{num2(form.averageScore)}</td></tr></tfoot>
        </table>
      </div>
    </section>
  );
}

function Comments({ form, day }) {
  const [aspect, setAspect] = useState(ALL);
  const [q, setQ] = useState("");
  const [lowOnly, setLowOnly] = useState(false);
  const [shown, setShown] = useState(PAGE);
  const lowMax = Math.floor(form.scale / 2);   // skala 1–4: nilai 1–2 dianggap rendah
  const labelOf = Object.fromEntries([...form.aspects.map((a) => [a.key, a.label]), [SARAN, "Saran & masukan"]]);
  const inDay = form.comments.filter((c) => day === ALL || c.day === day);
  const count = (k) => inDay.filter((c) => c.aspect === k).length;
  const needle = q.trim().toLowerCase();
  const list = inDay.filter((c) => (aspect === ALL || c.aspect === aspect)
    && (!lowOnly || (c.score != null && c.score <= lowMax))
    && (!needle || [c.text, c.name, c.school].some((t) => t.toLowerCase().includes(needle))));

  return (
    <section className="card">
      <div className="card-head"><div><h2 className="card-title">Komentar &amp; saran peserta{day !== ALL && <span className="title-prog">{day}</span>}</h2>
        <div className="card-sub">{fmtNum(inDay.length)} komentar · pilih aspek untuk menyaring</div></div></div>
      <div className="daily-chips" role="group" aria-label="Saring aspek komentar">
        {[[ALL, "Semua", inDay.length], ...form.aspects.map((a) => [a.key, a.label, count(a.key)]), [SARAN, "Saran & masukan", count(SARAN)]].map(([k, t, n]) => (
          <button key={k} type="button" className={"chip" + (aspect === k ? " on" : "")} aria-pressed={aspect === k}
            onClick={() => { setAspect(k); setShown(PAGE); }}>{t}<span>{fmtNum(n)}</span></button>
        ))}
      </div>
      <div className="tbl-toolbar">
        <SearchInput value={q} onChange={(v) => { setQ(v); setShown(PAGE); }} placeholder="Cari kata, nama, atau sekolah" delay={150} />
        <label className="check-inline"><input type="checkbox" checked={lowOnly} onChange={(e) => { setLowOnly(e.target.checked); setShown(PAGE); }} />
          Hanya nilai rendah (1–{lowMax})</label>
      </div>
      {!list.length ? <EmptyState icon="search" title="Tidak ada komentar yang cocok">Ubah aspek, hari, atau kata kunci.</EmptyState> : (
        <div className="daily-cmts">
          {list.slice(0, shown).map((c, i) => (
            <figure className="quote" key={i}>
              <blockquote>{c.text}</blockquote>
              <figcaption>
                <span className={"pill" + (c.aspect === SARAN ? " idle" : "")}>{labelOf[c.aspect] || c.aspect}</span>
                {c.score != null && <span className={"pill " + toneOf(c.score, form.scale)}>Nilai {c.score}</span>}
                {[c.name, c.school, c.day].filter(Boolean).join(" · ")}
              </figcaption>
            </figure>
          ))}
        </div>
      )}
      {list.length > shown && (
        <button type="button" className="btn btn-sm daily-more" onClick={() => setShown(shown + PAGE)}>
          <Icon name="down" size={15} />Tampilkan lagi ({fmtNum(list.length - shown)} tersisa)
        </button>
      )}
    </section>
  );
}

// Nilai per sekolah SUGT di halaman Peserta (tab SUGT), di bawah Capaian peserta.
// Sumber: sheet Peserta_SUGT_Nilai (GET /dashboard/peserta/sugt/nilai) = rekap LMS per sekolah: jumlah pengerjaan
// dan nilai rata-rata tiap pre-test, kuis Modul 1-5, dan post-test, untuk 47 sekolah SUGT dan sekolah pengimbasan.
import { useMemo, useState } from "react";
import { byLabel, fmtNum } from "../lib/format.js";
import { ChartCanvas } from "./ChartCanvas.jsx";
import { Icon } from "./Icon.jsx";
import { clusterText, uniq } from "./SugtPeserta.jsx";
import { EmptyState, ErrorNote, Kpi, Pagination, Pending, SearchInput, SelectField, SortTh, Spinner } from "./ui.jsx";

const ALL = "Semua";
const PER_PAGE = 25;
const MIN_TRIES = 5;   // peringkat terendah hanya sekolah dengan pengerjaan cukup banyak
const GROUPS = [["sugt", "Sekolah SUGT", "#3a6db0"], ["imbas", "Sekolah pengimbasan", "#8B5CF6"]];
const groupName = (g) => GROUPS.find((x) => x[0] === g)?.[1] ?? g;
const one = (n) => n == null ? "–" : n.toLocaleString("id-ID", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const kind = (exam) => /^pre/i.test(exam) ? "pre" : /^post/i.test(exam) ? "post" : /^modul/i.test(exam) ? "modul" : "other";

/** rata-rata semua pengerjaan (nilai sekolah ditimbang jumlah pengerjaannya); null bila belum ada */
function weighted(cells) {
  let n = 0, total = 0;
  for (const c of cells) if (c && c.score != null && c.count > 0) { n += c.count; total += c.score * c.count; }
  return n ? { score: total / n, count: n } : null;
}
// rata-rata sekolah: rata-rata nilai tes yang sudah ada pengerjaannya
function schoolAverage(s) {
  const list = s.scores.filter((c) => c.score != null && c.count > 0).map((c) => c.score);
  return list.length ? list.reduce((a, v) => a + v, 0) / list.length : null;
}

// angka di ujung setiap batang (fungsi format tidak boleh ditaruh di options: Chart.js memanggilnya sebagai opsi "scriptable")
const endLabels = (fmt) => ({
  id: "endLabels",
  afterDatasetsDraw(chart) {
    const { ctx, data } = chart;
    const horizontal = chart.options.indexAxis === "y";
    ctx.save();
    ctx.font = '700 11px system-ui, -apple-system, "Segoe UI", sans-serif';
    ctx.fillStyle = "#1A2233";
    ctx.textBaseline = horizontal ? "middle" : "bottom";
    ctx.textAlign = horizontal ? "left" : "center";
    data.datasets.forEach((set, k) => {
      if (!chart.isDatasetVisible(k)) return;
      chart.getDatasetMeta(k).data.forEach((bar, i) => {
        const v = set.data[i];
        if (v == null) return;
        horizontal ? ctx.fillText(fmt(v), bar.x + 6, bar.y) : ctx.fillText(fmt(v), bar.x, bar.y - 4);
      });
    });
    ctx.restore();
  },
});

/** series = [nama, angka[], warna][]; score = sumbu 0-100 dengan satu desimal */
function barChart(labels, series, { horizontal = false, score = false, unit = "" } = {}) {
  const fmt = score ? one : fmtNum;
  const valueAxis = { beginAtZero: true, ...(score ? { max: 100 } : {}), ticks: { precision: 0 } };
  return {
    type: "bar",
    plugins: [endLabels(fmt)],
    data: { labels, datasets: series.map(([label, data, color]) => ({ label, data, backgroundColor: color, borderRadius: 4, maxBarThickness: horizontal ? 18 : 28 })) },
    options: {
      indexAxis: horizontal ? "y" : "x", locale: "id-ID", responsive: true, maintainAspectRatio: false,
      layout: { padding: horizontal ? { right: 44 } : { top: 18 } },
      interaction: { mode: "index", axis: horizontal ? "y" : "x", intersect: false },
      plugins: {
        legend: { display: series.length > 1, position: horizontal ? "top" : "bottom", align: horizontal ? "end" : "center" },
        tooltip: { callbacks: { label: (t) => `${t.dataset.label}: ${t.raw == null ? "belum ada data" : fmt(t.raw) + unit}` } },
      },
      scales: horizontal
        ? { x: valueAxis, y: { grid: { display: false }, ticks: { autoSkip: false } } }
        : { y: valueAxis, x: { grid: { display: false }, ticks: { autoSkip: false, maxRotation: 0 } } },
    },
  };
}

const Title = ({ children }) => <h2 className="card-title">{children} <span className="title-prog">SUGT</span></h2>;

function ChartCard({ title, sub, config, height, children }) {
  return (
    <section className="card">
      <div className="card-head"><div><Title>{title}</Title><div className="card-sub">{sub}</div></div></div>
      {config ? <ChartCanvas config={config} height={height} /> : children}
    </section>
  );
}

/** Bagian tersendiri di bawah Capaian peserta (tab SUGT). api = useApi("/dashboard/peserta/sugt/nilai"). */
export function SugtNilai({ api }) {
  const d = api.data?.data;
  const [f, setF] = useState({ group: "", cluster: "", exam: "" });
  const exams = d?.exams || [];
  const examIx = Math.max(0, exams.indexOf(f.exam || exams.find((e) => kind(e) === "post") || exams[0]));
  const rows = useMemo(() => (d?.schools || []).filter((s) =>
    (!f.group || s.group === f.group) && (!f.cluster || s.cluster === f.cluster)), [d, f.group, f.cluster]);

  const view = useMemo(() => {
    if (!d) return null;
    const groups = GROUPS.filter(([g]) => rows.some((s) => s.group === g));
    const perExam = (list) => exams.map((_, i) => weighted(list.map((s) => s.scores[i])));
    const series = (pick) => groups.map(([g, name, color]) => [name, perExam(rows.filter((s) => s.group === g)).map((w) => w ? pick(w) : null), color]);
    // "Pre-Test STEM" -> dua baris "Pre" / "STEM" supaya sembilan label muat di kartu setengah lebar
    const short = exams.map((e) => e.replace(/^pre[\s-]*test/i, "Pre").replace(/^post[\s-]*test/i, "Post").split(" "));
    const ofKind = (k) => weighted(rows.flatMap((s) => s.scores.filter((_, i) => kind(exams[i]) === k)));
    // per klaster: hanya sekolah SUGT (pengimbasan tidak punya klaster)
    const clusters = uniq(rows.filter((s) => s.cluster).map((s) => s.cluster)).sort(byLabel());
    const clusterAvg = clusters.map((c) => weighted(rows.filter((s) => s.cluster === c).map((s) => s.scores[examIx])));
    const clusterLabel = (c) => clusterText(rows.find((s) => s.cluster === c) || { cluster: c });
    const lowest = rows.filter((s) => (s.scores[examIx]?.count ?? 0) >= MIN_TRIES && s.scores[examIx].score != null)
      .sort((a, b) => a.scores[examIx].score - b.scores[examIx].score).slice(0, 10);
    return {
      groups, ofKind,
      tries: rows.reduce((a, s) => a + s.scores.reduce((b, c) => b + (c.count || 0), 0), 0),
      registered: rows.reduce((a, s) => a + (s.registered || 0), 0),
      withData: rows.filter((s) => s.scores.some((c) => c.count > 0)).length,
      avgChart: barChart(short, series((w) => w.score), { score: true }),
      triesChart: barChart(short, series((w) => w.count), { unit: " pengerjaan" }),
      clusters, clusterChart: clusters.length ? barChart(clusters.map(clusterLabel), [["Rata-rata", clusterAvg.map((w) => w?.score ?? null), GROUPS[0][2]]], { horizontal: true, score: true }) : null,
      lowest, lowestChart: lowest.length ? barChart(lowest.map((s) => s.school.length > 28 ? s.school.slice(0, 27) + "…" : s.school),
        [["Rata-rata", lowest.map((s) => s.scores[examIx].score), "#E08A2E"]], { horizontal: true, score: true }) : null,
    };
  }, [d, rows, examIx]);

  if (!d) {
    return <>
      <ErrorNote error={api.error} onRetry={() => api.reload()} />
      {api.loading && <section className="card"><div className="note"><Spinner />Memuat nilai per sekolah SUGT…</div></section>}
    </>;
  }
  if (!d.schools.length) {
    return (
      <section className="card">
        <div className="card-head"><div><Title>Nilai per sekolah</Title></div></div>
        <EmptyState icon="trend" title="Belum ada data nilai per sekolah">Data tampil otomatis setelah sheet Peserta_SUGT_Nilai di spreadsheet peserta terisi.</EmptyState>
      </section>
    );
  }

  const count = (g) => d.schools.filter((s) => s.group === g).length;
  const clusterOptions = uniq(d.schools.filter((s) => s.cluster && (!f.group || s.group === f.group)).map((s) => s.cluster)).sort(byLabel())
    .map((c) => [c, clusterText(d.schools.find((s) => s.cluster === c))]);
  const exam = exams[examIx];
  const pre = view.ofKind("pre"), modul = view.ofKind("modul"), post = view.ofKind("post");
  const lab = (t) => <>{t}<span className="kpi-prog">SUGT</span></>;
  const two = view.groups.length > 1;

  return (
    <>
      <section className="card">
        <div className="card-head">
          <div><Title>Nilai per sekolah</Title>
            <div className="card-sub">Rekap LMS: pre-test, kuis Modul 1–5, dan post-test · {fmtNum(count("sugt"))} sekolah SUGT dan {fmtNum(count("imbas"))} sekolah pengimbasan</div></div>
        </div>
        <div className="filter-bar" style={{ padding: "4px 0 0" }}>
          <SelectField label="Kelompok sekolah" value={f.group || ALL} onChange={(v) => setF({ ...f, group: v === ALL ? "" : v, cluster: v === "imbas" ? "" : f.cluster })}
            options={[[ALL, "Semua sekolah"], ...GROUPS.map(([g, name]) => [g, `${name} (${count(g)})`])]} />
          {clusterOptions.length > 0 && <SelectField label="Klaster" value={f.cluster || ALL} onChange={(v) => setF({ ...f, cluster: v === ALL ? "" : v })}
            options={[[ALL, "Semua klaster"], ...clusterOptions]} />}
          <SelectField label="Tes untuk klaster & peringkat" value={exam} onChange={(v) => setF({ ...f, exam: v })} options={exams} />
          {(f.group || f.cluster) && <button type="button" className="btn btn-sm filter-reset" onClick={() => setF({ ...f, group: "", cluster: "" })}>Reset filter</button>}
        </div>
        {d.note && <p className="hint"><Icon name="info" size={14} /> {d.note}</p>}
      </section>

      <ErrorNote error={api.error} onRetry={() => api.reload()} />
      <Pending busy={api.loading}>
        <div className="kpi-row six">
          <Kpi label={lab("Sekolah")} icon="building" value={fmtNum(rows.length)} hint={`${fmtNum(view.withData)} sudah punya pengerjaan`} />
          <Kpi label={lab("Akun terdaftar")} icon="users" value={view.registered ? fmtNum(view.registered) : "–"} hint={view.registered ? "akun LMS sekolah SUGT" : "tidak tercatat untuk pengimbasan"} />
          <Kpi label={lab("Total pengerjaan")} icon="layers" value={fmtNum(view.tries)} hint="semua tes dan kuis, termasuk ulang" />
          <Kpi label={lab("Rata-rata pre-test")} icon="clipboard" value={one(pre?.score)} hint={pre ? `${fmtNum(pre.count)} pengerjaan` : "belum ada data"} />
          <Kpi label={lab("Rata-rata kuis modul")} icon="book" value={one(modul?.score)} hint={modul ? `Modul 1–5 · ${fmtNum(modul.count)} pengerjaan` : "belum ada data"} />
          <Kpi label={lab("Rata-rata post-test")} icon="grad" value={one(post?.score)} hint={post ? `${fmtNum(post.count)} pengerjaan` : "belum ada data"} />
        </div>
        <p className="hint">Rata-rata di kartu dan grafik dihitung dari semua pengerjaan, jadi sekolah dengan lebih banyak pengerjaan berbobot lebih besar. Kolom <b>Rata-rata</b> di tabel adalah rata-rata nilai tes milik sekolah itu.</p>

        {!rows.length ? <section className="card"><EmptyState icon="building" title="Tidak ada sekolah untuk filter ini" /></section> : <>
          <div className="grid g-2">
            <ChartCard title="Rata-rata nilai per tes" sub={two ? "Sekolah SUGT dibandingkan sekolah pengimbasan" : groupName(view.groups[0]?.[0])} config={view.avgChart} height={300} />
            <ChartCard title="Jumlah pengerjaan per tes" sub="Termasuk pengerjaan ulang, bukan jumlah peserta" config={view.triesChart} height={300} />
          </div>
          <div className="grid g-2">
            {view.clusterChart
              ? <ChartCard title={`Rata-rata ${exam} per klaster`} sub="Hanya sekolah SUGT; sekolah pengimbasan tidak berklaster" config={view.clusterChart} height={view.clusters.length * 40 + 60} />
              : <ChartCard title={`Rata-rata ${exam} per klaster`} sub="Sekolah pengimbasan tidak berklaster"><div className="empty-inline">Pilih kelompok Sekolah SUGT atau Semua sekolah.</div></ChartCard>}
            {view.lowestChart
              ? <ChartCard title={`Nilai ${exam} terendah`} sub={`${view.lowest.length} sekolah dengan rata-rata terendah · minimal ${MIN_TRIES} pengerjaan`} config={view.lowestChart} height={view.lowest.length * 30 + 60} />
              : <ChartCard title={`Nilai ${exam} terendah`} sub={`Minimal ${MIN_TRIES} pengerjaan`}><div className="empty-inline">Belum ada sekolah dengan {MIN_TRIES} pengerjaan atau lebih.</div></ChartCard>}
          </div>
          <ScoreTable rows={rows} exams={exams} />
        </>}
      </Pending>
    </>
  );
}

function ScoreTable({ rows, exams }) {
  const [q, setQ] = useState("");
  // awalnya urut akun terdaftar (sekolah SUGT terbesar dulu): sekolah dengan 1-2 pengerjaan bernilai 100 tidak langsung di puncak
  const [sort, setSort] = useState("reg:desc");
  const [at, setAt] = useState({ page: 1, perPage: PER_PAGE });
  const list = useMemo(() => {
    const ql = q.trim().toLowerCase();
    const [by, dir] = sort.split(":");
    const sign = dir === "asc" ? 1 : -1;
    const value = by === "school" ? null
      : by === "avg" ? schoolAverage
      : by === "reg" ? (s) => s.registered
      : (s) => s.scores[Number(by.slice(1))]?.score ?? null;
    const name = byLabel((s) => s.school);
    return rows.filter((s) => !ql || `${s.school} ${s.cluster} ${s.clusterName} ${s.province}`.toLowerCase().includes(ql))
      .sort((a, b) => {
        if (!value) return sign * name(a, b);
        const x = value(a), y = value(b);
        if (x == null || y == null) return (x == null) - (y == null) || name(a, b);   // tanpa data selalu di bawah
        return sign * (x - y) || name(a, b);
      });
  }, [rows, q, sort]);
  const totalPages = Math.max(1, Math.ceil(list.length / at.perPage));
  const page = Math.min(at.page, totalPages);
  const shown = list.slice((page - 1) * at.perPage, page * at.perPage);
  const th = (col, label, className, first = "desc") => <SortTh col={col} sort={sort} onSort={(s) => { setSort(s); setAt({ ...at, page: 1 }); }} className={className} first={first}>{label}</SortTh>;
  const cell = (c) => c && c.count > 0 && c.score != null
    ? <><div>{one(c.score)}</div><small className="muted" style={{ display: "block" }}>{fmtNum(c.count)}×</small></>
    : <span className="muted">–</span>;
  return (
    <section className="card">
      <div className="card-head">
        <div><Title>Nilai per sekolah</Title><div className="card-sub">{fmtNum(list.length)} sekolah · nilai rata-rata, dengan jumlah pengerjaan di bawahnya · klik judul kolom untuk mengurutkan</div></div>
        <SearchInput className="compact" value={q} onChange={(v) => { setQ(v); setAt({ ...at, page: 1 }); }} placeholder="Cari sekolah, klaster, provinsi" delay={150} />
      </div>
      {!list.length ? <div className="empty-inline">Tidak ada sekolah yang cocok.</div> : (
        <div className="tbl-scroll"><table className="tbl compact asm-tbl nilai-tbl">
          <thead><tr>
            {th("school", "Sekolah", undefined, "asc")}
            {th("reg", "Akun", "num")}
            {exams.map((e, i) => <SortTh key={e} col={"x" + i} sort={sort} onSort={(s) => { setSort(s); setAt({ ...at, page: 1 }); }} className="num">{e}</SortTh>)}
            {th("avg", "Rata-rata", "num")}
          </tr></thead>
          <tbody>{shown.map((s) => {
            const avg = schoolAverage(s);
            return (
              <tr key={s.group + s.school}>
                <td><div className="cell-strong">{s.school}</div>
                  <div className="row-meta">{s.group === "imbas" ? <span className="tag-soft">Pengimbasan</span> : <span>{clusterText(s)}</span>}{s.province && <span>{s.province}</span>}</div></td>
                <td className="num">{s.registered == null ? <span className="muted">–</span> : fmtNum(s.registered)}</td>
                {s.scores.map((c, i) => <td key={i} className="num">{cell(c)}</td>)}
                <td className="num"><b>{avg == null ? "–" : one(avg)}</b></td>
              </tr>
            );
          })}</tbody>
        </table></div>
      )}
      <Pagination pagination={{ totalRecords: list.length, currentPage: page, totalPages }} perPage={at.perPage} noun="sekolah"
        onPage={(p) => setAt({ ...at, page: p })} onPerPage={(p) => setAt({ page: 1, perPage: p })} />
    </section>
  );
}

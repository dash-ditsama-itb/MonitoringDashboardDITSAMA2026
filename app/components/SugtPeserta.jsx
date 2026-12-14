// Tab SUGT di halaman Peserta: sheet Peserta_SUGT berisi jumlah siswa & GTK-MS per sekolah, bukan daftar nama,
// jadi tampilannya sendiri (GET /dashboard/peserta/sugt). Grafik, kartu, dan tabel mengikuti filter yang sama.
import { useMemo, useState } from "react";
import { byLabel, fmtNum } from "../lib/format.js";
import { ChartCanvas } from "./ChartCanvas.jsx";
import { EmptyState, ErrorNote, Kpi, PageSkeleton, Pending, SearchInput, SelectField, SortTh, Spinner } from "./ui.jsx";
import { Icon } from "./Icon.jsx";

const ALL = "Semua";
const TOP = 10;
// warna mengikuti isinya: "Pengimbasan" sama di grafik siswa dan GTK-MS
const STUDENTS = [["Kelas 12", (s) => s.students.grade12, "#3a6db0"], ["Kelas 11", (s) => s.students.grade11, "#E08A2E"], ["Pengimbasan", (s) => s.students.outreach, "#8B5CF6"]];
const STAFF = [["Sekolah induk", (s) => s.staff.host, "#0891B2"], ["Pengimbasan", (s) => s.staff.outreach, "#8B5CF6"]];
const SORT_VALUES = {
  school: (s) => s.school, cluster: (s) => s.cluster,
  g12: (s) => s.students.grade12, g11: (s) => s.students.grade11, out: (s) => s.students.outreach, students: (s) => s.students.total,
  host: (s) => s.staff.host, staffOut: (s) => s.staff.outreach, staff: (s) => s.staff.total,
};
const COLS = ["g12", "g11", "out", "students", "host", "staffOut", "staff"];
const DEFAULT_SORT = "students:desc";

const sum = (list, get) => list.reduce((a, s) => a + get(s), 0);
const uniq = (list) => [...new Set(list.filter(Boolean))];
const clusterText = (s) => [s.cluster, s.clusterName].filter(Boolean).join(" · ");

function sortSchools(list, sort) {
  const [by, dir] = sort.split(":");
  const get = SORT_VALUES[by], sign = dir === "asc" ? 1 : -1;
  const compare = by === "school" || by === "cluster" ? byLabel(get) : (a, b) => get(a) - get(b);
  return [...list].sort((a, b) => sign * compare(a, b) || b.students.total - a.students.total || byLabel(SORT_VALUES.school)(a, b));
}

// angka total di ujung batang bertumpuk
const totalLabels = {
  id: "totalLabels",
  afterDatasetsDraw(chart) {
    const { ctx, data, scales } = chart;
    ctx.save();
    ctx.font = '700 12px system-ui, -apple-system, "Segoe UI", sans-serif';
    ctx.fillStyle = "#1A2233"; ctx.textBaseline = "middle";
    data.labels.forEach((_, i) => {
      const total = data.datasets.reduce((a, d, k) => a + (chart.isDatasetVisible(k) ? d.data[i] : 0), 0);
      ctx.fillText(fmtNum(total), scales.x.getPixelForValue(total) + 6, scales.y.getPixelForValue(i));
    });
    ctx.restore();
  },
};

/** Batang mendatar bertumpuk; groups = [{ label, list }], series = [nama, ambil nilai, warna][]. */
const stacked = (groups, series, noun) => ({
  type: "bar",
  plugins: [totalLabels],
  data: {
    labels: groups.map((g) => g.label),
    datasets: series.map(([label, get, color]) => ({ label, data: groups.map((g) => sum(g.list, get)), backgroundColor: color,
      borderColor: "#fff", borderWidth: { right: 2 }, borderSkipped: false, maxBarThickness: 24 })),
  },
  options: {
    indexAxis: "y", locale: "id-ID", responsive: true, maintainAspectRatio: false, layout: { padding: { right: 44 } },
    interaction: { mode: "index", axis: "y", intersect: false },
    plugins: {
      legend: { position: "top", align: "end" },
      tooltip: { callbacks: {
        label: (t) => `${t.dataset.label}: ${fmtNum(t.parsed.x)}`,
        footer: (items) => { const g = groups[items[0]?.dataIndex]; return g ? `Total ${fmtNum(items.reduce((a, t) => a + t.parsed.x, 0))} ${noun} · ${fmtNum(g.list.length)} sekolah` : ""; },
      } },
    },
    scales: { x: { stacked: true, beginAtZero: true, ticks: { precision: 0 } }, y: { stacked: true, grid: { display: false }, ticks: { autoSkip: false } } },
  },
});

function ChartCard({ title, sub, config, rows }) {
  return (
    <section className="card">
      <div className="card-head"><div><h2 className="card-title">{title} <span className="title-prog">SUGT</span></h2><div className="card-sub">{sub}</div></div></div>
      <ChartCanvas config={config} height={rows * 34 + 80} />
    </section>
  );
}

/** api = hasil useApi("/dashboard/peserta/sugt"), dimuat halaman Peserta supaya tombol Muat ulang ikut menyegarkannya. */
export function SugtPeserta({ api }) {
  const schools = api.data?.data?.schools;
  const [cluster, setCluster] = useState(ALL);
  const [province, setProvince] = useState(ALL);

  const inCluster = (schools || []).filter((s) => cluster === ALL || s.cluster === cluster);
  const provinces = uniq(inCluster.map((s) => s.province)).sort(byLabel());
  const picked = provinces.includes(province) ? province : ALL;
  const rows = useMemo(() => (schools || []).filter((s) => (cluster === ALL || s.cluster === cluster) && (picked === ALL || s.province === picked)), [schools, cluster, picked]);

  const charts = useMemo(() => {
    const clusters = uniq(rows.map((s) => s.cluster)).sort(byLabel()).map((c) => {
      const list = rows.filter((s) => s.cluster === c);
      return { label: list[0].clusterName ? [c, ...wrap(list[0].clusterName)] : c, list };
    });
    const provs = uniq(rows.map((s) => s.province)).map((p) => ({ label: p, list: rows.filter((s) => s.province === p) }))
      .sort((a, b) => sum(b.list, SORT_VALUES.students) - sum(a.list, SORT_VALUES.students) || byLabel((g) => g.label)(a, b));
    return { clusters, provs, students: stacked(clusters, STUDENTS, "siswa"), staff: stacked(clusters, STAFF, "GTK-MS"), provStudents: stacked(provs, STUDENTS, "siswa") };
  }, [rows]);

  if (!schools) {
    return <>
      <ErrorNote error={api.error} onRetry={() => api.reload()} />
      {api.loading && <div className="note"><Spinner />Memuat data peserta SUGT… pemuatan pertama bisa memakan waktu beberapa detik.</div>}
      {api.loading && <PageSkeleton kpis={6} />}
    </>;
  }
  if (!schools.length) {
    return (
      <section className="card">
        <EmptyState icon="users" title="Belum ada data peserta SUGT">Data tampil otomatis setelah sheet Peserta_SUGT di spreadsheet peserta terisi.</EmptyState>
      </section>
    );
  }

  const clusterOptions = uniq(schools.map((s) => s.cluster)).sort(byLabel()).map((c) => [c, clusterText(schools.find((s) => s.cluster === c))]);
  const students = sum(rows, SORT_VALUES.students), staff = sum(rows, SORT_VALUES.staff);
  const lab = (t) => <>{t}<span className="kpi-prog">SUGT</span></>;
  return (
    <>
      <section className="card filter-bar">
        <SelectField label="Kluster" value={cluster} options={[[ALL, "Semua kluster"], ...clusterOptions]} onChange={setCluster} />
        <SelectField label="Provinsi" value={picked} options={[[ALL, "Semua provinsi"], ...provinces]} onChange={setProvince} />
        {(cluster !== ALL || picked !== ALL) && <button type="button" className="btn btn-sm filter-reset" onClick={() => { setCluster(ALL); setProvince(ALL); }}>Reset filter</button>}
      </section>
      <ErrorNote error={api.error} onRetry={() => api.reload()} />
      <Pending busy={api.loading}>
        <div className="kpi-row six">
          <Kpi label={lab("Total peserta")} icon="users" value={fmtNum(students + staff)} hint="siswa + GTK-MS" />
          <Kpi label={lab("Siswa")} icon="grad" value={fmtNum(students)} hint={STUDENTS.map(([t, get]) => `${fmtNum(sum(rows, get))} ${t.toLowerCase()}`).join(" · ")} />
          <Kpi label={lab("GTK-MS")} icon="user" value={fmtNum(staff)} hint={STAFF.map(([t, get]) => `${fmtNum(sum(rows, get))} ${t.toLowerCase()}`).join(" · ")} />
          <Kpi label={lab("Sekolah")} icon="building" value={fmtNum(rows.length)} hint={`${fmtNum(rows.filter((s) => s.students.outreach + s.staff.outreach > 0).length)} dengan pengimbasan`} />
          <Kpi label={lab("Provinsi")} icon="pin" value={fmtNum(uniq(rows.map((s) => s.province)).length)} />
          <Kpi label={lab("Kab./Kota")} icon="pin" value={fmtNum(uniq(rows.map((s) => s.regency)).length)} />
        </div>
        <div className="grid g-2">
          <ChartCard title="Siswa per kluster" sub="Kelas 12 dan 11 sekolah induk, ditambah siswa pengimbasan" config={charts.students} rows={charts.clusters.length * 2} />
          <ChartCard title="GTK-MS per kluster" sub="Dari sekolah induk dan pengimbasan" config={charts.staff} rows={charts.clusters.length * 2} />
        </div>
        <ChartCard title="Siswa per provinsi" sub={`${fmtNum(charts.provs.length)} provinsi · urut jumlah siswa`} config={charts.provStudents} rows={charts.provs.length} />
        <SchoolTable rows={rows} />
      </Pending>
    </>
  );
}

// nama kluster panjang dipecah supaya label grafik tidak menghabiskan lebar kartu
function wrap(name, max = 20) {
  return name.split(" ").reduce((lines, word) => {
    const last = lines[lines.length - 1];
    if (last && (last + " " + word).length <= max) lines[lines.length - 1] = last + " " + word; else lines.push(word);
    return lines;
  }, []);
}

function SchoolTable({ rows }) {
  const [q, setQ] = useState("");
  const [sort, setSort] = useState(DEFAULT_SORT);
  const [all, setAll] = useState(false);
  const ql = q.trim().toLowerCase();
  const list = sortSchools(ql ? rows.filter((s) => `${s.school} ${s.regency} ${s.province} ${clusterText(s)}`.toLowerCase().includes(ql)) : rows, sort);
  const shown = all || ql ? list : list.slice(0, TOP);
  const mismatch = rows.filter((s) => s.totalMismatch);
  const th = (col, label, className = "num", first) => <SortTh col={col} sort={sort} onSort={setSort} className={className} first={first}>{label}</SortTh>;
  const cls = (c) => "num" + (c === "students" || c === "staff" ? " cell-strong" : " sm-hide");
  return (
    <section className="card">
      <div className="card-head">
        <div><h2 className="card-title">Peserta per sekolah <span className="title-prog">SUGT</span></h2><div className="card-sub">{fmtNum(rows.length)} sekolah{ql && ` · ${fmtNum(list.length)} cocok`} · klik judul kolom untuk mengurutkan</div></div>
        <SearchInput className="compact" value={q} onChange={setQ} placeholder="Cari sekolah, kota, atau provinsi" delay={0} />
      </div>
      {!list.length ? <div className="empty-inline">Tidak ada sekolah yang cocok.</div> : (
        <div className="tbl-scroll"><table className="tbl compact asm-tbl sugt-tbl">
          <thead>
            <tr className="sm-hide"><th colSpan={2} /><th colSpan={4} className="num">Siswa</th><th colSpan={3} className="num">GTK-MS</th></tr>
            <tr>{th("school", "Sekolah", "", "asc")}{th("cluster", "Kluster", "sm-hide", "asc")}
              {th("g12", "Kelas 12", "num sm-hide")}{th("g11", "Kelas 11", "num sm-hide")}{th("out", "Pengimbasan", "num sm-hide")}{th("students", "Total siswa")}
              {th("host", "Induk", "num sm-hide")}{th("staffOut", "Pengimbasan", "num sm-hide")}{th("staff", "Total GTK-MS")}</tr>
          </thead>
          <tbody>{shown.map((s) => (
            <tr key={s.school + s.regency}>
              <td><div className="cell-strong">{s.school}</div><div className="row-meta"><span>{s.regency}</span><span>{s.province}</span></div></td>
              <td className="sm-hide" title={s.clusterName}>{s.cluster}</td>
              {COLS.map((c) => <td key={c} className={cls(c)}>{fmtNum(SORT_VALUES[c](s))}</td>)}
            </tr>
          ))}</tbody>
          <tfoot><tr><td className="cell-strong">Total {fmtNum(list.length)} sekolah</td><td className="sm-hide" />
            {COLS.map((c) => <td key={c} className={cls(c)}>{fmtNum(sum(list, SORT_VALUES[c]))}</td>)}</tr></tfoot>
        </table></div>
      )}
      {!ql && list.length > TOP && <button type="button" className="see-more" onClick={() => setAll(!all)}>{all ? `Tampilkan ${TOP} teratas` : `Lihat semua (${list.length})`}<Icon name={all ? "up" : "down"} size={15} /></button>}
      {mismatch.length > 0 && <p className="hint">Kolom Total di sheet Peserta_SUGT berbeda dengan jumlah rinciannya untuk {mismatch.map((s) => s.school).join(" dan ")}. Di sini dipakai jumlah rinciannya.</p>}
    </section>
  );
}

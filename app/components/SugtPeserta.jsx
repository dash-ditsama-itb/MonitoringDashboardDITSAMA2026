// Tab SUGT di halaman Peserta: sheet Peserta_SUGT (luring) dan Peserta_SUGT_Daring berisi jumlah per sekolah, bukan
// daftar nama, jadi tampilannya sendiri (GET /dashboard/peserta/sugt). Grafik, kartu, dan tabel mengikuti filter yang sama.
// Karena tanpa nama, orang yang ikut luring sekaligus daring (atau beberapa modul) tidak bisa dikenali: peserta daring
// satu sekolah = peserta di modul teramainya, dan total gabungan selalu disertai catatan.
import { Fragment, useMemo, useState } from "react";
import { byLabel, fmtNum } from "../lib/format.js";
import { ChartCanvas } from "./ChartCanvas.jsx";
import { EmptyState, ErrorNote, Kpi, PageSkeleton, Pending, SearchInput, SelectField, SortTh, Spinner } from "./ui.jsx";
import { Icon } from "./Icon.jsx";

const ALL = "Semua";
const TOP = 10;
// warna mengikuti isinya: "Pengimbasan" sama di grafik siswa dan GTK-MS
const STUDENTS = [["Kelas 12", (s) => s.students.grade12, "#3a6db0"], ["Kelas 11", (s) => s.students.grade11, "#E08A2E"], ["Pengimbasan", (s) => s.students.outreach, "#8B5CF6"]];
const STAFF = [["Sekolah induk", (s) => s.staff.host, "#0891B2"], ["Pengimbasan", (s) => s.staff.outreach, "#8B5CF6"]];
const offline = (s) => s.students.total + s.staff.total;
const online = (s) => s.online?.participants ?? 0;
const MODES = [["Luring", offline, "#3a6db0"], ["Daring", online, "#E08A2E"]];
const ONLINE_COLOR = MODES[1][2];
const SORT_VALUES = {
  school: (s) => s.school, cluster: (s) => s.cluster,
  g12: (s) => s.students.grade12, g11: (s) => s.students.grade11, out: (s) => s.students.outreach, students: (s) => s.students.total,
  host: (s) => s.staff.host, staffOut: (s) => s.staff.outreach, staff: (s) => s.staff.total,
  offline, online, both: (s) => offline(s) + online(s), attendance: (s) => s.online?.attendance ?? 0,
};
const moduleCount = (i) => (s) => s.online?.modules[i]?.count ?? 0;

// kolom tabel per pilihan Pelaksanaan: [id, judul, tampil di HP?], groups = judul gabungan di atasnya [teks, jumlah kolom]
const TABLES = {
  [ALL]: { sort: "both:desc", groups: [["Luring", 3], ["Daring", 1], ["", 1]],
    cols: [["students", "Siswa"], ["staff", "GTK-MS"], ["offline", "Total luring", true], ["online", "Peserta daring", true], ["both", "Luring + daring"]] },
  luring: { sort: "students:desc", groups: [["Siswa", 4], ["GTK-MS", 3]],
    cols: [["g12", "Kelas 12"], ["g11", "Kelas 11"], ["out", "Pengimbasan"], ["students", "Total siswa", true], ["host", "Induk"], ["staffOut", "Pengimbasan"], ["staff", "Total GTK-MS", true]] },
  daring: { sort: "online:desc", groups: null, cols: null },   // kolom modul mengikuti sheet, lihat tableFor
};
const STRONG = new Set(["students", "staff", "offline", "online", "both"]);
const tableFor = (mode, modules) => mode !== "daring" ? TABLES[mode] : { sort: TABLES.daring.sort,
  groups: [["Peserta tiap modul", modules.length], ["", 2]],
  cols: [...modules.map((m, i) => ["m" + i, m]), ["online", "Peserta daring", true], ["attendance", "Kehadiran", true]] };
const valueOf = (col) => SORT_VALUES[col] || moduleCount(+col.slice(1));

export const sum = (list, get) => list.reduce((a, s) => a + get(s), 0);
export const uniq = (list) => [...new Set(list.filter(Boolean))];
export const clusterText = (s) => [s.cluster, s.clusterName].filter(Boolean).join(" · ");

function sortSchools(list, sort) {
  const [by, dir] = sort.split(":");
  const get = valueOf(by), sign = dir === "asc" ? 1 : -1;
  const compare = by === "school" || by === "cluster" ? byLabel(get) : (a, b) => get(a) - get(b);
  return [...list].sort((a, b) => sign * compare(a, b) || byLabel(SORT_VALUES.school)(a, b));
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
      legend: { display: series.length > 1, position: "top", align: "end" },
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

const perModule = (rows, modules) => modules.map((label, i) => ({ label, list: rows.filter((s) => s.online?.modules[i]?.count != null).map((s) => ({ n: moduleCount(i)(s) })) }));

/** api = hasil useApi("/dashboard/peserta/sugt"), dimuat halaman Peserta supaya tombol Muat ulang ikut menyegarkannya. */
export function SugtPeserta({ api }) {
  const schools = api.data?.data?.schools;
  const modules = api.data?.data?.modules;
  const [mode, setMode] = useState(ALL);
  const [cluster, setCluster] = useState(ALL);
  const [province, setProvince] = useState(ALL);

  const inMode = useMemo(() => (schools || []).filter((s) => mode === ALL || (mode === "luring" ? s.offline : s.online)), [schools, mode]);
  const provinces = uniq(inMode.filter((s) => cluster === ALL || s.cluster === cluster).map((s) => s.province)).sort(byLabel());
  const picked = provinces.includes(province) ? province : ALL;
  const rows = useMemo(() => inMode.filter((s) => (cluster === ALL || s.cluster === cluster) && (picked === ALL || s.province === picked)), [inMode, cluster, picked]);

  const charts = useMemo(() => {
    const size = mode === ALL ? SORT_VALUES.both : mode === "luring" ? SORT_VALUES.students : online;
    const clusters = uniq(rows.map((s) => s.cluster)).sort(byLabel()).map((c) => {
      const list = rows.filter((s) => s.cluster === c);
      return { label: list[0].clusterName ? [c, ...wrap(list[0].clusterName)] : c, list };
    });
    const provs = uniq(rows.map((s) => s.province)).map((p) => ({ label: p, list: rows.filter((s) => s.province === p) }))
      .sort((a, b) => sum(b.list, size) - sum(a.list, size) || byLabel((g) => g.label)(a, b));
    const mods = perModule(rows, modules || []);
    const perProv = `${fmtNum(provs.length)} provinsi · urut jumlah `;
    const tall = clusters.length * 2;
    const moduleCard = { title: "Peserta daring per modul", sub: "Kehadiran di tiap modul; orang yang sama bisa ikut beberapa modul", rows: mods.length * 1.6,
      config: stacked(mods, [["Peserta", (x) => x.n, ONLINE_COLOR]], "peserta") };
    if (mode === "luring") return [
      { title: "Siswa per kluster", sub: "Kelas 12 dan 11 sekolah induk, ditambah siswa pengimbasan", rows: tall, config: stacked(clusters, STUDENTS, "siswa") },
      { title: "GTK-MS per kluster", sub: "Dari sekolah induk dan pengimbasan", rows: tall, config: stacked(clusters, STAFF, "GTK-MS") },
      { title: "Siswa per provinsi", sub: perProv + "siswa", rows: provs.length, config: stacked(provs, STUDENTS, "siswa") },
    ];
    if (mode === "daring") return [
      { title: "Peserta daring per kluster", sub: "Modul teramai tiap sekolah", rows: tall, config: stacked(clusters, [MODES[1]], "peserta daring") },
      moduleCard,
      { title: "Peserta daring per provinsi", sub: perProv + "peserta", rows: provs.length, config: stacked(provs, [MODES[1]], "peserta daring") },
    ];
    return [
      { title: "Luring dan daring per kluster", sub: "Orang yang sama bisa terhitung di keduanya", rows: tall, config: stacked(clusters, MODES, "luring + daring") },
      moduleCard,
      { title: "Luring dan daring per provinsi", sub: perProv + "gabungan", rows: provs.length, config: stacked(provs, MODES, "luring + daring") },
    ];
  }, [rows, mode, modules]);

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
        <EmptyState icon="users" title="Belum ada data peserta SUGT">Data tampil otomatis setelah sheet Peserta_SUGT atau Peserta_SUGT_Daring di spreadsheet peserta terisi.</EmptyState>
      </section>
    );
  }

  const clusterOptions = uniq(schools.map((s) => s.cluster)).sort(byLabel()).map((c) => [c, clusterText(schools.find((s) => s.cluster === c))]);
  const total = (col) => sum(rows, SORT_VALUES[col]);
  const parts = (series) => series.map(([t, get]) => `${fmtNum(sum(rows, get))} ${t.toLowerCase()}`).join(" · ");
  const uncounted = rows.flatMap((s) => s.online?.modules || []).filter((m) => m.count == null);
  const lab = (t) => <>{t}<span className="kpi-prog">SUGT</span></>;
  const kpi = {
    both: <Kpi key="both" label={lab("Luring + daring")} icon="users" value={fmtNum(total("both"))} hint="orang yang sama bisa terhitung dua kali" />,
    offline: <Kpi key="offline" label={lab(mode === ALL ? "Peserta luring" : "Total peserta luring")} icon="users" value={fmtNum(total("offline"))}
      hint={mode === ALL ? `${fmtNum(total("students"))} siswa · ${fmtNum(total("staff"))} GTK-MS` : "siswa + GTK-MS"} />,
    online: <Kpi key="online" label={lab("Peserta daring")} icon="grad" value={fmtNum(total("online"))}
      hint={mode === ALL ? `modul teramai tiap sekolah · ${fmtNum(total("attendance"))} kehadiran` : "modul teramai tiap sekolah"} />,
    attendance: <Kpi key="attendance" label={lab("Kehadiran daring")} icon="layers" value={fmtNum(total("attendance"))} hint={`jumlah ${modules?.length || 0} modul, satu orang bisa dihitung beberapa kali`} />,
    average: <Kpi key="average" label={lab("Rata-rata per modul")} icon="layers" value={fmtNum(Math.round(total("attendance") / (modules?.length || 1)))} hint="kehadiran ÷ jumlah modul" />,
    students: <Kpi key="students" label={lab("Siswa")} icon="grad" value={fmtNum(total("students"))} hint={parts(STUDENTS)} />,
    staff: <Kpi key="staff" label={lab("GTK-MS")} icon="user" value={fmtNum(total("staff"))} hint={parts(STAFF)} />,
  };
  const shownKpis = mode === "luring" ? ["offline", "students", "staff"] : mode === "daring" ? ["online", "attendance", "average"] : ["both", "offline", "online"];
  return (
    <>
      <section className="card filter-bar">
        <SelectField label="Pelaksanaan" value={mode} options={[[ALL, "Semua (luring + daring)"], ["luring", "Luring"], ["daring", "Daring"]]} onChange={setMode} />
        <SelectField label="Kluster" value={cluster} options={[[ALL, "Semua kluster"], ...clusterOptions]} onChange={setCluster} />
        <SelectField label="Provinsi" value={picked} options={[[ALL, "Semua provinsi"], ...provinces]} onChange={setProvince} />
        {(mode !== ALL || cluster !== ALL || picked !== ALL) && <button type="button" className="btn btn-sm filter-reset" onClick={() => { setMode(ALL); setCluster(ALL); setProvince(ALL); }}>Reset filter</button>}
      </section>
      <ErrorNote error={api.error} onRetry={() => api.reload()} />
      {mode !== "luring" && (
        <div className="note"><Icon name="info" size={17} /><span>
          {mode === ALL && <><b>Total luring + daring bukan jumlah orang unik.</b> Data hanya berisi jumlah per sekolah tanpa nama, jadi peserta yang ikut luring sekaligus daring terhitung dua kali. </>}
          Peserta daring dihitung dari modul dengan peserta terbanyak di tiap sekolah, karena satu orang bisa ikut beberapa modul; jumlah orang sebenarnya bisa lebih banyak.
          {uncounted.length > 0 && ` ${fmtNum(uncounted.length)} isian modul tidak ikut dihitung karena tidak ada angkanya (${fmtNum(uncounted.filter((m) => m.async).length)} asinkron, ${fmtNum(uncounted.filter((m) => !m.async).length)} kosong).`}
        </span></div>
      )}
      <Pending busy={api.loading}>
        <div className="kpi-row six">
          {shownKpis.map((k) => kpi[k])}
          <Kpi label={lab("Sekolah")} icon="building" value={fmtNum(rows.length)} hint={mode === "luring" ? `${fmtNum(rows.filter((s) => s.students.outreach + s.staff.outreach > 0).length)} dengan pengimbasan` : mode === ALL ? `${fmtNum(rows.filter((s) => s.offline && s.online).length)} ikut luring dan daring` : undefined} />
          <Kpi label={lab("Provinsi")} icon="pin" value={fmtNum(uniq(rows.map((s) => s.province)).length)} />
          <Kpi label={lab("Kab./Kota")} icon="pin" value={fmtNum(uniq(rows.map((s) => s.regency)).length)} />
        </div>
        <div className="grid g-2">{charts.slice(0, 2).map((c) => <ChartCard key={c.title} {...c} />)}</div>
        <ChartCard key={charts[2].title} {...charts[2]} />
        <SchoolTable key={mode} rows={rows} mode={mode} modules={modules || []} />
      </Pending>
    </>
  );
}

// nama kluster panjang dipecah supaya label grafik tidak menghabiskan lebar kartu
export function wrap(name, max = 20) {
  return name.split(" ").reduce((lines, word) => {
    const last = lines[lines.length - 1];
    if (last && (last + " " + word).length <= max) lines[lines.length - 1] = last + " " + word; else lines.push(word);
    return lines;
  }, []);
}

function SchoolTable({ rows, mode, modules }) {
  const { sort: defaultSort, groups, cols } = tableFor(mode, modules);
  const [q, setQ] = useState("");
  const [sort, setSort] = useState(defaultSort);
  const [all, setAll] = useState(false);
  const ql = q.trim().toLowerCase();
  const list = sortSchools(ql ? rows.filter((s) => `${s.school} ${s.regency} ${s.province} ${clusterText(s)}`.toLowerCase().includes(ql)) : rows, sort);
  const shown = all || ql ? list : list.slice(0, TOP);
  const mismatch = mode === "daring" ? [] : rows.filter((s) => s.totalMismatch);
  const th = (col, label, className = "num", first) => <SortTh col={col} sort={sort} onSort={setSort} className={className} first={first}>{label}</SortTh>;
  const cls = ([c, , phone]) => "num" + (STRONG.has(c) ? " cell-strong" : "") + (phone ? "" : " sm-hide");
  const cell = (c, s) => {
    const m = /^m\d+$/.test(c) && s.online?.modules[+c.slice(1)];
    return m && m.count == null ? <span className="muted">{m.async ? "Asinkron" : "–"}</span> : fmtNum(valueOf(c)(s));
  };
  return (
    <section className="card">
      <div className="card-head">
        <div><h2 className="card-title">Peserta per sekolah <span className="title-prog">SUGT</span></h2><div className="card-sub">{fmtNum(rows.length)} sekolah{ql && ` · ${fmtNum(list.length)} cocok`} · klik judul kolom untuk mengurutkan</div></div>
        <SearchInput className="compact" value={q} onChange={setQ} placeholder="Cari sekolah, kota, atau provinsi" delay={0} />
      </div>
      {!list.length ? <div className="empty-inline">Tidak ada sekolah yang cocok.</div> : (
        <div className="tbl-scroll"><table className="tbl compact asm-tbl sugt-tbl">
          <thead>
            <tr className="sm-hide"><th colSpan={2} />{groups.map(([t, n], i) => <th key={i} colSpan={n} className="num">{t}</th>)}</tr>
            <tr>{th("school", "Sekolah", "", "asc")}{th("cluster", "Kluster", "sm-hide", "asc")}
              {cols.map(([c, label, phone]) => <Fragment key={c}>{th(c, label, phone ? "num" : "num sm-hide")}</Fragment>)}</tr>
          </thead>
          <tbody>{shown.map((s) => (
            <tr key={s.school + s.regency}>
              <td><div className="cell-strong">{s.school}</div><div className="row-meta"><span>{s.regency}</span><span>{s.province}</span></div></td>
              <td className="sm-hide" title={s.clusterName}>{s.cluster}</td>
              {cols.map((c) => <td key={c[0]} className={cls(c)}>{cell(c[0], s)}</td>)}
            </tr>
          ))}</tbody>
          <tfoot><tr><td className="cell-strong">Total {fmtNum(list.length)} sekolah</td><td className="sm-hide" />
            {cols.map((c) => <td key={c[0]} className={cls(c)}>{fmtNum(sum(list, valueOf(c[0])))}</td>)}</tr></tfoot>
        </table></div>
      )}
      {!ql && list.length > TOP && <button type="button" className="see-more" onClick={() => setAll(!all)}>{all ? `Tampilkan ${TOP} teratas` : `Lihat semua (${list.length})`}<Icon name={all ? "up" : "down"} size={15} /></button>}
      {mismatch.length > 0 && <p className="hint">Kolom Total di sheet Peserta_SUGT berbeda dengan jumlah rinciannya untuk {mismatch.map((s) => s.school).join(" dan ")}. Di sini dipakai jumlah rinciannya.</p>}
    </section>
  );
}

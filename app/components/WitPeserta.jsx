// Tab WIT di halaman Peserta: sheet Peserta_WIT = isian formulir pendaftaran WIT x ITB: STEMBA Bootcamp, jadi isinya
// pendaftar, bukan peserta terpilih, dan tidak ikut "Semua program" (GET /dashboard/peserta/wit).
// Kontak, jawaban esai, dan rincian kebutuhan khusus tidak dikirim backend.
import { useMemo, useState } from "react";
import { byLabel, fmtNum } from "../lib/format.js";
import { ChartCanvas } from "./ChartCanvas.jsx";
import { Icon } from "./Icon.jsx";
import { uniq, wrap } from "./SugtPeserta.jsx";
import { Bar, EmptyState, ErrorNote, Kpi, PageSkeleton, Pagination, Pending, SearchInput, SelectField, SortTh, Spinner } from "./ui.jsx";

const ALL = "Semua";
const TOP = 10;
const PER_PAGE = 25;
const BLUE = "#3a6db0", LIGHT = "#9EC1E6";
const AGES = ["< 25", "26", "31", "36", "41", "46", "51", "56", "> 60"];
const YEARS = ["< 1", "1", "4", "> 6"];
const LEVELS = ["PAUD/TK", "SD/MI", "SMP/MTs", "SMA/MA", "SMK", "SLB"];
const NO_NAME = "(nama tidak diisi)";
// 2.704 dari 2.705 ditulis 99,9%, bukan dibulatkan jadi 100%
const pct = (n, total) => total ? Math.min(n / total * 100, n < total ? 99.9 : 100).toLocaleString("id-ID", { maximumFractionDigits: 1 }) + "%" : "–";
// "Belajar Serasa Bermain: Pengantar Gamifikasi Pendidikan" -> bagian depannya cukup untuk kolom sempit
const shortTopic = (t) => String(t || "").split(":")[0];
const order = (list) => (name) => { const i = list.findIndex((x) => name.startsWith(x)); return i < 0 ? list.length : i; };

/** [nama, jumlah orang][]; pick boleh mengembalikan beberapa nilai (mis. dua jenjang) untuk satu orang. */
function count(rows, pick) {
  const m = new Map();
  for (const r of rows) for (const v of new Set([pick(r)].flat())) if (v !== "" && v != null) m.set(v, (m.get(v) || 0) + 1);
  return [...m].sort((a, b) => b[1] - a[1] || byLabel((x) => x[0])(a, b));
}
const inOrder = (list, names) => { const o = order(names); return [...list].sort((a, b) => o(String(a[0])) - o(String(b[0]))); };

// angka di ujung setiap batang
const endLabels = {
  id: "endLabels",
  afterDatasetsDraw(chart) {
    const { ctx, data } = chart;
    ctx.save();
    ctx.font = '700 12px system-ui, -apple-system, "Segoe UI", sans-serif';
    ctx.fillStyle = "#1A2233"; ctx.textBaseline = "middle";
    data.datasets.forEach((set, k) => {
      if (chart.isDatasetVisible(k)) chart.getDatasetMeta(k).data.forEach((bar, i) => ctx.fillText(fmtNum(set.data[i]), bar.x + 6, bar.y));
    });
    ctx.restore();
  },
};

/** Batang mendatar; series = [nama, angka[], warna][]. */
const bars = (labels, series, total) => ({
  type: "bar",
  plugins: [endLabels],
  data: { labels, datasets: series.map(([label, data, color]) => ({ label, data, backgroundColor: color, borderRadius: 4, maxBarThickness: 20 })) },
  options: {
    indexAxis: "y", locale: "id-ID", responsive: true, maintainAspectRatio: false, layout: { padding: { right: 44 } },
    interaction: { mode: "index", axis: "y", intersect: false },
    plugins: { legend: { display: series.length > 1, position: "top", align: "end" },
      tooltip: { callbacks: { label: (t) => `${t.dataset.label}: ${fmtNum(t.parsed.x)} (${pct(t.parsed.x, total)})` } } },
    scales: { x: { beginAtZero: true, ticks: { precision: 0 } }, y: { grid: { display: false }, ticks: { autoSkip: false } } },
  },
});

const Title = ({ children }) => <h2 className="card-title">{children} <span className="title-prog">WIT</span></h2>;

function ChartCard({ title, sub, config, height }) {
  return (
    <section className="card">
      <div className="card-head"><div><Title>{title}</Title><div className="card-sub">{sub}</div></div></div>
      <ChartCanvas config={config} height={height} />
    </section>
  );
}

function ShareCard({ title, sub, items, total, children }) {
  return (
    <section className="card">
      <div className="card-head"><div><Title>{title}</Title><div className="card-sub">{sub}</div></div></div>
      <ul className="perf rating share">
        {items.map(([name, n]) => (
          <li key={name}>
            <span className="perf-lab">{name}<small>{fmtNum(n)} orang</small></span>
            <Bar value={total ? n / total * 100 : 0} />
            <b className="perf-val">{pct(n, total)}</b>
          </li>
        ))}
      </ul>
      {children}
    </section>
  );
}

/** api = hasil useApi("/dashboard/peserta/wit"), dimuat halaman Peserta supaya tombol Muat ulang ikut menyegarkannya. */
export function WitPeserta({ api }) {
  const d = api.data?.data;
  const [f, setF] = useState({});
  const people = d?.registrants;
  const rows = useMemo(() => (people || []).filter((r) =>
    (!f.province || r.province === f.province) && (!f.level || r.levels.includes(f.level)) &&
    (!f.topic || d.topics[r.topics[0]] === f.topic) && (!f.year || r.year === f.year)), [people, f]);

  const charts = useMemo(() => {
    if (!d) return [];
    const n = rows.length;
    const first = new Map(count(rows, (r) => r.topics[0]));
    const any = count(rows, (r) => r.topics);
    const topics = any.map(([i]) => i).sort((a, b) => (first.get(b) || 0) - (first.get(a) || 0));
    const anyOf = new Map(any);
    const provinces = count(rows, (r) => r.province), subjects = count(rows, (r) => r.subjects);
    const one = (title, sub, list, label = (x) => x) => ({ title, sub, height: list.length * 30 + 50,
      config: bars(list.map(([x]) => label(x)), [["Pendaftar", list.map(([, c]) => c), BLUE]], n) });
    return [
      { title: "Topik yang diminati", sub: "Pilihan utama, dan yang memilihnya di prioritas mana pun", height: topics.length * 58 + 70,
        config: bars(topics.map((i) => wrap(d.topics[i], 20)), [["Pilihan utama", topics.map((i) => first.get(i) || 0), BLUE], ["Prioritas mana pun", topics.map((i) => anyOf.get(i)), LIGHT]], n) },
      one("Jenjang tempat mengajar", "Satu guru bisa mengajar di lebih dari satu jenjang", inOrder(count(rows, (r) => r.levels), LEVELS)),
      one(provinces.length > TOP ? `${TOP} provinsi teratas` : "Provinsi", `Dari ${fmtNum(provinces.length)} provinsi`, provinces.slice(0, TOP)),
      one(subjects.length > TOP ? `${TOP} mata pelajaran teratas` : "Mata pelajaran", "Satu guru bisa mengampu beberapa mata pelajaran", subjects.slice(0, TOP), (x) => wrap(x, 24)),
      one("Usia", "Kelompok usia pendaftar", inOrder(count(rows, (r) => r.age), AGES)),
      one("Tahun lulus", "Lulus dari program Wardah Inspiring Teacher", count(rows, (r) => r.year).sort((a, b) => b[0].localeCompare(a[0]))),
      one("Aplikasi yang pernah dipakai", "Satu orang bisa memilih beberapa aplikasi", count(rows, (r) => r.apps), (i) => wrap(d.apps[i], 24)),
    ];
  }, [rows, d]);

  if (!d) {
    return <>
      <ErrorNote error={api.error} onRetry={() => api.reload()} />
      {api.loading && <div className="note"><Spinner />Memuat data pendaftar WIT… pemuatan pertama bisa memakan waktu beberapa detik.</div>}
      {api.loading && <PageSkeleton kpis={6} />}
    </>;
  }
  if (!people.length) {
    return (
      <section className="card">
        <EmptyState icon="users" title="Belum ada data pendaftar WIT">Data tampil otomatis setelah sheet Peserta_WIT di spreadsheet peserta terisi.</EmptyState>
      </section>
    );
  }

  const n = rows.length;
  const names = (list) => uniq(list).sort(byLabel());
  const filters = [
    ["province", "Provinsi", names(people.map((r) => r.province))],
    ["level", "Jenjang", LEVELS.filter((l) => people.some((r) => r.levels.includes(l)))],
    ["topic", "Pilihan utama", count(people, (r) => r.topics[0]).map(([i]) => d.topics[i])],
    ["year", "Tahun lulus WIT", names(people.map((r) => r.year)).reverse()],
  ];
  const women = rows.filter((r) => r.gender === "P").length, men = rows.filter((r) => r.gender === "L").length;
  const ready = rows.filter((r) => !r.notReady.length).length;
  const veterans = rows.filter((r) => r.experience.startsWith("> 6")).length;
  const schools = new Set(rows.map((r) => r.school.toLowerCase().replace(/[^a-z0-9]/g, "")).filter(Boolean)).size;
  const lab = (t) => <>{t}<span className="kpi-prog">WIT</span></>;
  const card = (c) => <ChartCard key={c.title} {...c} />;
  return (
    <>
      <section className="card filter-bar">
        {filters.map(([k, label, list]) => (
          <SelectField key={k} label={label} value={f[k] || ALL} options={[[ALL, "Semua " + label.toLowerCase().replace("wit", "WIT")], ...list]}
            onChange={(v) => setF({ ...f, [k]: v === ALL ? "" : v })} />
        ))}
        {Object.values(f).some(Boolean) && <button type="button" className="btn btn-sm filter-reset" onClick={() => setF({})}>Reset filter</button>}
      </section>
      <ErrorNote error={api.error} onRetry={() => api.reload()} />
      <div className="note"><Icon name="info" size={17} /><span>
        <b>Ini data pendaftar, belum tentu peserta terpilih.</b> Sumbernya formulir pendaftaran WIT x ITB: STEMBA Bootcamp, jadi tidak ikut dijumlahkan di tab Semua program.
        {d.submissions > people.length && ` Ada ${fmtNum(d.submissions)} isian dari ${fmtNum(people.length)} orang; isian dengan email atau nomor WhatsApp yang sama dihitung satu orang dan dipakai isian terakhirnya.`}
      </span></div>
      <Pending busy={api.loading}>
        <div className="kpi-row six">
          <Kpi label={lab("Pendaftar")} icon="users" value={fmtNum(n)} hint={n < people.length ? `dari ${fmtNum(people.length)} orang` : `${fmtNum(d.submissions)} isian formulir`} />
          <Kpi label={lab("Provinsi")} icon="pin" value={fmtNum(uniq(rows.map((r) => r.province)).length)} />
          <Kpi label={lab("Sekolah / instansi")} icon="building" value={fmtNum(schools)} hint="perkiraan, nama ditulis sendiri oleh pendaftar" />
          <Kpi label={lab("Perempuan")} icon="user" value={pct(women, n)} hint={`${fmtNum(women)} perempuan · ${fmtNum(men)} laki-laki`} />
          <Kpi label={lab("Mengajar > 6 th")} icon="grad" value={pct(veterans, n)} hint={`${fmtNum(veterans)} orang`} />
          <Kpi label={lab("Siap ikut")} icon="checkCircle" value={pct(ready, n)} hint={`${fmtNum(ready)} orang menjawab Ya untuk ${d.readiness.length} syarat`} />
        </div>
        {!n ? <section className="card"><EmptyState icon="users" title="Tidak ada pendaftar untuk filter ini" /></section> : <>
          <div className="grid g-2">{charts.slice(0, 2).map(card)}</div>
          <div className="grid g-2">{charts.slice(2, 4).map(card)}</div>
          <div className="grid g-2">{charts.slice(4, 6).map(card)}</div>
          <div className="grid g-2">
            {card(charts[6])}
            <ShareCard title="Kesiapan mengikuti program" sub="Pendaftar yang menjawab Ya" total={n}
              items={d.readiness.map((name, i) => [name, n - rows.filter((r) => r.notReady.includes(i)).length])}>
              {d.specialNeeds > 0 && <p className="hint">{fmtNum(d.specialNeeds)} dari {fmtNum(people.length)} pendaftar menuliskan disabilitas atau kebutuhan khusus. Rinciannya hanya ada di spreadsheet.</p>}
            </ShareCard>
          </div>
          <Registrants rows={rows} topics={d.topics} />
        </>}
      </Pending>
    </>
  );
}

const SORT_VALUES = { name: (r) => r.name || "~", school: (r) => r.school, level: (r) => LEVELS.indexOf(r.levels[0]) + 1 + " ", topic: (r) => String(r.topics[0] ?? 9), year: (r) => r.year };

function Registrants({ rows, topics }) {
  const [q, setQ] = useState("");
  const [sort, setSort] = useState("name:asc");
  const [at, setAt] = useState({ page: 1, perPage: PER_PAGE });
  const list = useMemo(() => {
    const ql = q.trim().toLowerCase();
    const [by, dir] = sort.split(":");
    const compare = byLabel(SORT_VALUES[by]), sign = dir === "asc" ? 1 : -1;
    return rows.filter((r) => !ql || `${r.name} ${r.school} ${r.regency} ${r.province} ${r.subjects.join(" ")}`.toLowerCase().includes(ql))
      .sort((a, b) => sign * compare(a, b) || byLabel(SORT_VALUES.name)(a, b));
  }, [rows, q, sort]);
  const totalPages = Math.max(1, Math.ceil(list.length / at.perPage));
  const page = Math.min(at.page, totalPages);   // filter menyusut: kembali ke halaman terakhir yang ada
  const shown = list.slice((page - 1) * at.perPage, page * at.perPage);
  const th = (col, label, className) => <SortTh col={col} sort={sort} onSort={(s) => { setSort(s); setAt({ ...at, page: 1 }); }} className={className} first="asc">{label}</SortTh>;
  return (
    <section className="card">
      <div className="card-head">
        <div><Title>Daftar pendaftar</Title><div className="card-sub">{fmtNum(list.length)} pendaftar · klik judul kolom untuk mengurutkan</div></div>
        <SearchInput className="compact" value={q} onChange={(v) => { setQ(v); setAt({ ...at, page: 1 }); }} placeholder="Cari nama, sekolah, atau mapel" delay={200} />
      </div>
      {!list.length ? <div className="empty-inline">Tidak ada pendaftar yang cocok.</div> : (
        <div className="tbl-scroll"><table className="tbl compact asm-tbl wit-tbl">
          <thead><tr>{th("name", "Nama")}{th("school", "Sekolah / instansi", "sm-hide")}{th("level", "Jenjang dan mapel", "sm-hide")}{th("topic", "Pilihan utama")}{th("year", "Lulus WIT", "num sm-hide")}</tr></thead>
          <tbody>{shown.map((r, i) => (
            <tr key={i}>
              <td><div className="cell-strong">{r.name || NO_NAME}</div><div className="row-meta"><span className="sm-only">{r.school}</span><span>{r.regency}</span><span>{r.province}</span></div></td>
              <td className="sm-hide">{r.school || "–"}</td>
              <td className="sm-hide"><div>{r.levels.join(", ")}</div><div className="row-meta"><span>{r.subjects.join(", ")}</span></div></td>
              <td title={topics[r.topics[0]]}>{shortTopic(topics[r.topics[0]]) || "–"}</td>
              <td className="num sm-hide">{r.year}</td>
            </tr>
          ))}</tbody>
        </table></div>
      )}
      <Pagination pagination={{ totalRecords: list.length, currentPage: page, totalPages }} perPage={at.perPage} noun="pendaftar"
        onPage={(p) => setAt({ ...at, page: p })} onPerPage={(p) => setAt({ page: 1, perPage: p })} />
    </section>
  );
}

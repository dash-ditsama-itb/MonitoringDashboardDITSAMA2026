// Tab MAUNG di halaman Peserta: sheet Peserta_Maung = kehadiran guru di Asesmen Kompetensi Guru Tahap 1 (GET /dashboard/peserta/maung).
// Satu guru satu baris, satu sesi. "Tidak Mengikuti Asesmen" bukan sesi: guru terdata yang tidak ikut di sesi mana pun.
import { useMemo, useState } from "react";
import { fmtNum } from "../lib/format.js";
import { ChartCanvas } from "./ChartCanvas.jsx";
import { Icon } from "./Icon.jsx";
import { uniq } from "./SugtPeserta.jsx";
import { Bar, EmptyState, ErrorNote, Kpi, PageSkeleton, Pagination, Pending, SearchInput, Segmented, SelectField, SortTh, Spinner } from "./ui.jsx";
import { bars, count, pct } from "./WitPeserta.jsx";

const ALL = "Semua";
const TOP = 10;
const PER_PAGE = 25;
const BLUE = "#3a6db0";
// jadwal tidak ada di sheet; diambil dari Laporan Program Asesmen Kompetensi Guru Sekolah Maung 2026, bagian Tahap 1
const SCHEDULE = {
  "Sesi 1": "Sabtu, 21 November 2026 · 07.00–13.15",
  "Sesi 2": "Sabtu, 21 November 2026 · 13.30–20.15",
  "Sesi 3": "Minggu, 22 November 2026 · 07.00–13.15",
  "Sesi 4": "Minggu, 22 November 2026 · 13.30–20.15",
  Susulan: "Jumat, 27 November 2026 · 06.45–13.45",
};
const noSession = (s) => /^tidak mengikuti/i.test(s);
const sessionLabel = (s) => noSession(s) ? "Tidak mengikuti asesmen" : s;
const shortKab = (s) => String(s).replace(/^Kabupaten\s+/i, "Kab. ");
const present = (rows) => rows.filter((r) => r.present).length;
// "SMAN 2" sebelum "SMAN 10"
const byName = (a, b) => String(a).localeCompare(String(b), "id", { sensitivity: "base", numeric: true });

const Title = ({ children }) => <h2 className="card-title">{children} <span className="title-prog">MAUNG</span></h2>;

/** Kehadiran per kelompok: [{ name, sub, all, here }]. */
const groups = (rows, pick, sub) => {
  const m = new Map();
  for (const r of rows) { const k = pick(r); if (m.has(k)) m.get(k).push(r); else m.set(k, [r]); }
  return [...m].map(([name, list]) => ({ name, sub: sub(list[0]), all: list.length, here: present(list) }));
};

function AttendanceRow({ name, sub, all, here }) {
  return (
    <tr>
      <td><div className="cell-strong">{name}</div>{sub && <div className="row-meta"><span>{sub}</span></div>}</td>
      <td className="num">{fmtNum(all)}</td><td className="num">{fmtNum(here)}</td><td className="num">{fmtNum(all - here)}</td>
      <td className="c-share sm-hide"><Bar value={all ? here / all * 100 : 0} /></td>
      <td className="num cell-strong">{pct(here, all)}</td>
    </tr>
  );
}

function Sessions({ rows }) {
  const list = groups(rows, (r) => r.session, (r) => SCHEDULE[r.session]).sort((a, b) => noSession(a.name) - noSession(b.name) || byName(a.name, b.name));
  return (
    <section className="card">
      <div className="card-head"><div><Title>Kehadiran per sesi</Title><div className="card-sub">Asesmen Kompetensi Guru Tahap 1 · terdaftar dan hadir di tiap sesi</div></div></div>
      <div className="tbl-scroll"><table className="tbl compact asm-tbl">
        <thead><tr><th>Sesi</th><th className="num">Terdaftar</th><th className="num">Hadir</th><th className="num">Tidak hadir</th><th className="c-share sm-hide" aria-hidden="true" /><th className="num">Kehadiran</th></tr></thead>
        <tbody>{list.map((g) => <AttendanceRow key={g.name} {...g} name={sessionLabel(g.name)} />)}</tbody>
        {list.length > 1 && <tfoot><AttendanceRow name="Total" all={rows.length} here={present(rows)} /></tfoot>}
      </table></div>
    </section>
  );
}

function ChartCard({ title, sub, list }) {
  const config = useMemo(() => bars(list.map(([name]) => shortKab(name)), [["Guru", list.map(([, n]) => n), BLUE]], list.reduce((a, [, n]) => a + n, 0)), [list]);
  return (
    <section className="card">
      <div className="card-head"><div><Title>{title}</Title><div className="card-sub">{sub}</div></div></div>
      <ChartCanvas config={config} height={list.length * 30 + 50} />
    </section>
  );
}

/** Tabel dengan cari, urut, dan halaman; columns = [kunci, judul, nilai urut, className, arah pertama]. */
function PagedTable({ title, noun, rows, columns, initial, placeholder, textOf, children, tools }) {
  const [q, setQ] = useState("");
  const [sort, setSort] = useState(initial);
  const [at, setAt] = useState({ page: 1, perPage: PER_PAGE });
  const list = useMemo(() => {
    const ql = q.trim().toLowerCase();
    const [by, dir] = sort.split(":");
    const value = columns.find(([k]) => k === by)[2], sign = dir === "asc" ? 1 : -1;
    return rows.filter((r) => !ql || textOf(r).toLowerCase().includes(ql)).sort((a, b) => {
      const x = value(a), y = value(b);
      return sign * (typeof x === "number" ? x - y : byName(x, y)) || byName(a.name, b.name);
    });
  }, [rows, q, sort]);
  const totalPages = Math.max(1, Math.ceil(list.length / at.perPage));
  const page = Math.min(at.page, totalPages);   // filter menyusut: kembali ke halaman terakhir yang ada
  return (
    <section className="card">
      <div className="card-head">
        <div><Title>{title}</Title><div className="card-sub">{fmtNum(list.length)} {noun} · klik judul kolom untuk mengurutkan</div></div>
        <SearchInput className="compact" value={q} onChange={(v) => { setQ(v); setAt({ ...at, page: 1 }); }} placeholder={placeholder} delay={200} />
      </div>
      {tools}
      {!list.length ? <div className="empty-inline">Tidak ada {noun} yang cocok.</div> : (
        <div className="tbl-scroll"><table className="tbl compact asm-tbl">
          <thead><tr>{columns.map(([k, label, , className, first]) => <SortTh key={k} col={k} sort={sort} first={first} className={className} onSort={(s) => { setSort(s); setAt({ ...at, page: 1 }); }}>{label}</SortTh>)}</tr></thead>
          <tbody>{list.slice((page - 1) * at.perPage, page * at.perPage).map(children)}</tbody>
        </table></div>
      )}
      <Pagination pagination={{ totalRecords: list.length, currentPage: page, totalPages }} perPage={at.perPage} noun={noun}
        onPage={(p) => setAt({ ...at, page: p })} onPerPage={(p) => setAt({ page: 1, perPage: p })} />
    </section>
  );
}

const SCHOOL_COLUMNS = [
  ["name", "Sekolah", (g) => g.name, undefined, "asc"], ["all", "Terdaftar", (g) => g.all, "num"], ["here", "Hadir", (g) => g.here, "num"],
  ["away", "Tidak hadir", (g) => g.all - g.here, "num"], ["rate", "Kehadiran", (g) => g.here / g.all, "num"],
];
function Schools({ rows }) {
  const list = useMemo(() => groups(rows, (r) => r.school, (r) => r.regency), [rows]);
  return (
    <PagedTable title="Kehadiran per sekolah" noun="sekolah" rows={list} columns={SCHOOL_COLUMNS} initial="all:desc" placeholder="Cari sekolah atau kota" textOf={(g) => `${g.name} ${g.sub}`}>
      {(g) => (
        <tr key={g.name}>
          <td><div className="cell-strong">{g.name}</div><div className="row-meta"><span>{g.sub}</span></div></td>
          <td className="num">{fmtNum(g.all)}</td><td className="num">{fmtNum(g.here)}</td><td className="num">{fmtNum(g.all - g.here)}</td><td className="num cell-strong">{pct(g.here, g.all)}</td>
        </tr>
      )}
    </PagedTable>
  );
}

const TEACHER_COLUMNS = [
  ["name", "Nama guru", (r) => r.name, undefined, "asc"], ["school", "Sekolah", (r) => r.school, "sm-hide", "asc"], ["regency", "Kabupaten / kota", (r) => r.regency, "sm-hide", "asc"],
  ["session", "Sesi", (r) => sessionLabel(r.session), undefined, "asc"], ["present", "Kehadiran", (r) => r.present ? 1 : 0, undefined, "asc"],
];
function Teachers({ rows }) {
  const [show, setShow] = useState(ALL);
  const list = useMemo(() => rows.filter((r) => show === ALL || r.present === (show === "Hadir")), [rows, show]);
  return (
    <PagedTable title="Daftar guru" noun="guru" rows={list} columns={TEACHER_COLUMNS} initial="name:asc" placeholder="Cari nama guru atau sekolah" textOf={(r) => `${r.name} ${r.school} ${r.regency}`}
      tools={<div className="maung-tools"><Segmented label="Tampilkan guru" value={show} onChange={setShow} options={[[ALL, `Semua (${fmtNum(rows.length)})`], ["Hadir", `Hadir (${fmtNum(present(rows))})`], ["Tidak hadir", `Tidak hadir (${fmtNum(rows.length - present(rows))})`]]} /></div>}>
      {(r, i) => (
        <tr key={i}>
          <td><div className="cell-strong">{r.name}</div><div className="row-meta sm-only"><span>{r.school}</span></div></td>
          <td className="sm-hide">{r.school}</td><td className="sm-hide">{r.regency}</td><td>{sessionLabel(r.session)}</td>
          <td><span className={"maung-att " + (r.present ? "ok" : "no")}><Icon name={r.present ? "checkCircle" : "alert"} size={15} />{r.present ? "Hadir" : "Tidak hadir"}</span></td>
        </tr>
      )}
    </PagedTable>
  );
}

/** api = hasil useApi("/dashboard/peserta/maung"), dimuat halaman Peserta supaya tombol Muat ulang ikut menyegarkannya. */
export function MaungPeserta({ api }) {
  const people = api.data?.data?.teachers;
  const [f, setF] = useState({});
  const rows = useMemo(() => (people || []).filter((r) => Object.entries(f).every(([k, v]) => !v || r[k] === v)), [people, f]);
  const kabs = useMemo(() => count(rows, (r) => r.regency), [rows]);
  const topKabs = useMemo(() => kabs.slice(0, TOP), [kabs]);
  const schools = useMemo(() => count(rows, (r) => r.school), [rows]);
  const topSchools = useMemo(() => schools.slice(0, TOP), [schools]);

  if (!people) {
    return <>
      <ErrorNote error={api.error} onRetry={() => api.reload()} />
      {api.loading && <div className="note"><Spinner />Memuat data peserta MAUNG… pemuatan pertama bisa memakan waktu beberapa detik.</div>}
      {api.loading && <PageSkeleton kpis={6} />}
    </>;
  }
  if (!people.length) {
    return (
      <section className="card">
        <EmptyState icon="users" title="Belum ada data peserta MAUNG">Data tampil otomatis setelah sheet Peserta_Maung di spreadsheet peserta terisi.</EmptyState>
      </section>
    );
  }

  const names = (k) => uniq(people.map((r) => r[k])).sort(byName);
  // pilihan sekolah mengikuti kab./kota dan jenis sekolah yang sedang dipilih
  const schoolNames = uniq(people.filter((r) => (!f.regency || r.regency === f.regency) && (!f.level || r.level === f.level)).map((r) => r.school)).sort(byName);
  const filters = [
    ["session", "Sesi", names("session").sort((a, b) => noSession(a) - noSession(b)).map((s) => [s, sessionLabel(s)])],
    ["level", "Jenis sekolah", names("level")], ["regency", "Kabupaten / kota", names("regency")], ["school", "Sekolah", schoolNames],
  ];
  const pickFilter = (k, v) => setF({ ...f, ...(k === "level" || k === "regency" ? { school: "" } : null), [k]: v === ALL ? "" : v });
  const n = rows.length, here = present(rows);
  const levels = count(rows, (r) => r.level);
  const lab = (t) => <>{t}<span className="kpi-prog">MAUNG</span></>;
  return (
    <>
      <section className="card filter-bar">
        {filters.map(([k, label, list]) => (
          <SelectField key={k} label={label} value={f[k] || ALL} options={[[ALL, "Semua " + label.toLowerCase()], ...list]} onChange={(v) => pickFilter(k, v)} />
        ))}
        {Object.values(f).some(Boolean) && <button type="button" className="btn btn-sm filter-reset" onClick={() => setF({})}>Reset filter</button>}
      </section>
      <ErrorNote error={api.error} onRetry={() => api.reload()} />
      <Pending busy={api.loading}>
        <div className="kpi-row six">
          <Kpi label={lab("Guru terdaftar")} icon="users" value={fmtNum(n)} hint={n < people.length ? `dari ${fmtNum(people.length)} guru` : undefined} />
          <Kpi label={lab("Hadir")} icon="checkCircle" value={fmtNum(here)} hint={`${pct(here, n)} dari yang terdaftar`} />
          <Kpi label={lab("Tidak hadir")} icon="alert" value={fmtNum(n - here)} hint={`${pct(n - here, n)} dari yang terdaftar`} />
          <Kpi label={lab("Sekolah")} icon="building" value={fmtNum(schools.length)} hint="sekolah asal guru" />
          <Kpi label={lab("Kab./Kota")} icon="pin" value={fmtNum(kabs.length)} hint="Jawa Barat" />
          <Kpi label={lab("SMA / SMK")} icon="grad" value={levels.length ? pct(levels.find(([x]) => x === "SMA")?.[1] || 0, n) + " SMA" : "–"} hint={levels.map(([x, c]) => `${fmtNum(c)} guru ${x}`).join(" · ")} />
        </div>
        {!n ? <section className="card"><EmptyState icon="users" title="Tidak ada guru untuk filter ini" /></section> : <>
          <Sessions rows={rows} />
          <div className="grid g-2">
            <ChartCard title={kabs.length > TOP ? `${TOP} kabupaten / kota teratas` : "Kabupaten / kota"} sub={`Guru terdaftar · dari ${fmtNum(kabs.length)} kabupaten / kota`} list={topKabs} />
            <ChartCard title={schools.length > TOP ? `${TOP} sekolah teratas` : "Sekolah"} sub={`Guru terdaftar · dari ${fmtNum(schools.length)} sekolah`} list={topSchools} />
          </div>
          <Schools rows={rows} />
          <Teachers rows={rows} />
        </>}
      </Pending>
    </>
  );
}

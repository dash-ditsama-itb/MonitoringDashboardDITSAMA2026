// Tab WIT di halaman Peserta: sheet Peserta_WIT = isian formulir WIT x ITB: STEMBA Bootcamp (GET /dashboard/peserta/wit).
// d.selected: tiap orang sudah punya kelas = peserta terpilih, lengkap dengan esai dan kuesioner, dan ikut "Semua program".
// Tanpa kolom kelas isinya semua pendaftar. Kontak dan rincian kebutuhan khusus tidak dikirim backend.
import { useMemo, useState } from "react";
import { byLabel, fmtNum } from "../lib/format.js";
import { ChartCanvas } from "./ChartCanvas.jsx";
import { Icon } from "./Icon.jsx";
import { uniq, wrap } from "./SugtPeserta.jsx";
import { Bar, EmptyState, ErrorNote, Kpi, PageSkeleton, Pagination, Pending, SearchInput, SelectField, Sheet, SortTh, Spinner } from "./ui.jsx";

const ALL = "Semua";
const TOP = 10;
const PER_PAGE = 25;
const BLUE = "#3a6db0", LIGHT = "#9EC1E6";
const AGES = ["< 25", "26", "31", "36", "41", "46", "51", "56", "> 60"];
const YEARS = ["< 1", "1", "4", "> 6"];
const LEVELS = ["PAUD/TK", "SD/MI", "SMP/MTs", "SMA/MA", "SMK", "SLB"];
const NO_NAME = "(nama tidak diisi)";
// hanya nama (dan kelas) yang terisi: tidak dihitung di persentase jawaban
const hasForm = (r) => r.topics.length > 0 || !!r.school;
// 2.704 dari 2.705 ditulis 99,9%, bukan dibulatkan jadi 100%
export const pct = (n, total) => total ? Math.min(n / total * 100, n < total ? 99.9 : 100).toLocaleString("id-ID", { maximumFractionDigits: 1 }) + "%" : "–";
// "Belajar Serasa Bermain: Pengantar Gamifikasi Pendidikan" -> bagian depannya cukup untuk kolom sempit
const shortTopic = (t) => String(t || "").split(":")[0];
const order = (list) => (name) => { const i = list.findIndex((x) => name.startsWith(x)); return i < 0 ? list.length : i; };

/** [nama, jumlah orang][]; pick boleh mengembalikan beberapa nilai (mis. dua jenjang) untuk satu orang. */
export function count(rows, pick) {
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
export const bars = (labels, series, total) => ({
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

const pairs = (list) => list.flatMap((_, i) => i % 2 ? [] : [list.slice(i, i + 2)]);

/** Kuesioner formulir: pilih satu soal, lihat sebaran jawabannya. */
function Questionnaire({ rows, questions }) {
  const [at, setAt] = useState(0);
  const q = questions[at] || questions[0], k = questions.indexOf(q);
  const answers = count(rows.filter((r) => r.answers[k] >= 0), (r) => r.answers[k]);
  return (
    <ShareCard title="Jawaban kuesioner" sub={q.text} total={answers.reduce((sum, [, n]) => sum + n, 0)} items={answers.map(([i, n]) => [q.options[i], n])}>
      <label className="field wit-q"><span className="field-lab">Pilih soal ({questions.length} soal)</span>
        <select value={k} onChange={(e) => setAt(Number(e.target.value))}>{questions.map((x, i) => <option key={i} value={i}>{x.text}</option>)}</select>
      </label>
    </ShareCard>
  );
}

/** Semua isian satu orang. */
function PersonSheet({ r, d, onClose }) {
  const facts = r && [
    ["Kelas", r.className], ["Sekolah / instansi", r.school], ["Jenjang", r.levels.join(", ")], ["Mata pelajaran / bidang", r.subjects.join(", ")],
    ["Kabupaten / kota", r.regency], ["Provinsi", r.province], ["Jenis kelamin", { P: "Perempuan", L: "Laki-laki" }[r.gender]], ["Usia", r.age],
    ["Lama mengajar", r.experience], ["Lulus WIT", r.year], ["Total poin", r.points == null ? "" : fmtNum(r.points)],
  ].filter(([label, v]) => v || !["Kelas", "Lulus WIT", "Total poin"].includes(label));
  const essays = r && [["Alasan mengikuti WIT", r.reason], ["Tantangan pembelajaran yang ingin diselesaikan", r.challenge], ["Rencana penerapan di sekolah", r.plan]].filter(([, v]) => v);
  return (
    <Sheet open={!!r} onClose={onClose} wide title={r ? r.name || NO_NAME : ""} sub={r && <span className="detail-sub">{[r.school, r.regency, r.province].filter(Boolean).join(" · ")}</span>}>
      {r && (
        <div className="wit-person">
          <dl className="facts">{facts.map(([label, v]) => <div key={label}><dt>{label}</dt><dd>{v || "–"}</dd></div>)}</dl>
          {!hasForm(r) && <p className="hint">Isian formulir orang ini masih kosong di sheet Peserta_WIT.</p>}
          {r.topics.length > 0 && <section><h3>Pilihan topik (urut prioritas)</h3><ol>{r.topics.map((t) => <li key={t}>{d.topics[t]}</li>)}</ol></section>}
          {r.apps.length > 0 && <section><h3>Aplikasi yang pernah dipakai</h3><p>{r.apps.map((i) => d.apps[i]).join(", ")}</p></section>}
          {hasForm(r) && <section><h3>Kesiapan</h3><ul className="wit-ready">{d.readiness.map((x, i) => {
            const ok = !r.notReady.includes(i);
            return <li key={x} className={ok ? "ok" : "no"}><Icon name={ok ? "checkCircle" : "alert"} size={15} />{x}: {ok ? "Ya" : "Belum / tidak"}</li>;
          })}</ul></section>}
          {essays.map(([label, v]) => <section key={label}><h3>{label}</h3><p>{v}</p></section>)}
          {r.answers.some((a) => a >= 0) && (
            <details><summary>Jawaban kuesioner ({r.answers.filter((a) => a >= 0).length} soal)</summary>
              <dl className="wit-qa">{d.questions.map((q, i) => <div key={i}><dt>{q.text}</dt><dd>{q.options[r.answers[i]] ?? "–"}</dd></div>)}</dl>
            </details>
          )}
        </div>
      )}
    </Sheet>
  );
}

/** api = hasil useApi("/dashboard/peserta/wit"), dimuat halaman Peserta supaya tombol Muat ulang ikut menyegarkannya. */
export function WitPeserta({ api }) {
  const d = api.data?.data;
  const [f, setF] = useState({});
  const people = d?.registrants;
  const rows = useMemo(() => (people || []).filter((r) =>
    (!f.province || r.province === f.province) && (!f.level || r.levels.includes(f.level)) &&
    (!f.topic || d.topics[r.topics[0]] === f.topic) && (!f.year || r.year === f.year) && (!f.className || r.className === f.className)), [people, f]);

  const charts = useMemo(() => {
    if (!d) return [];
    const n = rows.filter(hasForm).length;
    const noun = d.selected ? "Peserta" : "Pendaftar";
    const first = new Map(count(rows, (r) => r.topics[0]));
    const any = count(rows, (r) => r.topics);
    const topics = any.map(([i]) => i).sort((a, b) => (first.get(b) || 0) - (first.get(a) || 0));
    const anyOf = new Map(any);
    const provinces = count(rows, (r) => r.province), subjects = count(rows, (r) => r.subjects);
    const one = (title, sub, list, label = (x) => x) => ({ title, sub, height: list.length * 30 + 50,
      config: bars(list.map(([x]) => label(x)), [[noun, list.map(([, c]) => c), BLUE]], n) });
    return [
      { title: "Topik yang diminati", sub: "Pilihan utama, dan yang memilihnya di prioritas mana pun", height: topics.length * 58 + 70,
        config: bars(topics.map((i) => wrap(d.topics[i], 20)), [["Pilihan utama", topics.map((i) => first.get(i) || 0), BLUE], ["Prioritas mana pun", topics.map((i) => anyOf.get(i)), LIGHT]], n) },
      one("Jenjang tempat mengajar", "Satu guru bisa mengajar di lebih dari satu jenjang", inOrder(count(rows, (r) => r.levels), LEVELS)),
      one(provinces.length > TOP ? `${TOP} provinsi teratas` : "Provinsi", `Dari ${fmtNum(provinces.length)} provinsi`, provinces.slice(0, TOP)),
      one(subjects.length > TOP ? `${TOP} mata pelajaran teratas` : "Mata pelajaran", "Satu guru bisa mengampu beberapa mata pelajaran", subjects.slice(0, TOP), (x) => wrap(x, 24)),
      one("Usia", "Kelompok usia " + noun.toLowerCase(), inOrder(count(rows, (r) => r.age), AGES)),
      one("Lama mengajar", "Pengalaman mengajar " + noun.toLowerCase(), inOrder(count(rows, (r) => r.experience), YEARS)),
      one("Tahun lulus", "Lulus dari program Wardah Inspiring Teacher", count(rows, (r) => r.year).sort((a, b) => b[0].localeCompare(a[0]))),
      one("Aplikasi yang pernah dipakai", "Satu orang bisa memilih beberapa aplikasi", count(rows, (r) => r.apps), (i) => wrap(d.apps[i], 24)),
    ].filter((c) => c.config.data.labels.length);   // kolom yang tidak ada di sheet tidak digambar
  }, [rows, d]);

  if (!d) {
    return <>
      <ErrorNote error={api.error} onRetry={() => api.reload()} />
      {api.loading && <div className="note"><Spinner />Memuat data peserta WIT… pemuatan pertama bisa memakan waktu beberapa detik.</div>}
      {api.loading && <PageSkeleton kpis={6} />}
    </>;
  }
  if (!people.length) {
    return (
      <section className="card">
        <EmptyState icon="users" title="Belum ada data peserta WIT">Data tampil otomatis setelah sheet Peserta_WIT di spreadsheet peserta terisi.</EmptyState>
      </section>
    );
  }

  const n = rows.length;
  const names = (list) => uniq(list).filter(Boolean).sort(byLabel());
  const noun = d.selected ? "peserta" : "pendaftar", Noun = d.selected ? "Peserta" : "Pendaftar";
  const filters = [
    ["className", "Kelas", names(people.map((r) => r.className))],
    ["province", "Provinsi", names(people.map((r) => r.province))],
    ["level", "Jenjang", LEVELS.filter((l) => people.some((r) => r.levels.includes(l)))],
    ["topic", "Pilihan utama", count(people, (r) => r.topics[0]).map(([i]) => d.topics[i])],
    ["year", "Tahun lulus WIT", names(people.map((r) => r.year)).reverse()],
  ].filter(([, , list]) => list.length);
  const forms = rows.filter(hasForm), filled = forms.length;
  const noFormAll = people.filter((r) => !hasForm(r));
  const classes = count(rows, (r) => r.className);
  const women = rows.filter((r) => r.gender === "P").length, men = rows.filter((r) => r.gender === "L").length;
  const ready = forms.filter((r) => !r.notReady.length).length;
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
        {d.selected ? <>Peserta WIT x ITB: STEMBA Bootcamp yang sudah punya kelas, dengan isian formulir pendaftarannya. Email, nomor WhatsApp, dan rincian kebutuhan khusus hanya ada di spreadsheet.</>
          : <><b>Ini data pendaftar, belum tentu peserta terpilih.</b> Sumbernya formulir pendaftaran WIT x ITB: STEMBA Bootcamp, jadi tidak ikut dijumlahkan di tab Semua program.</>}
        {noFormAll.length > 0 && ` ${fmtNum(noFormAll.length)} orang baru ada nama${d.selected ? " dan kelasnya" : "nya"}; isian lainnya masih kosong di sheet, jadi tidak ikut dihitung di persentase (${noFormAll.slice(0, 8).map((r) => r.name).join("; ")}${noFormAll.length > 8 ? "; dan lainnya" : ""}).`}
        {d.submissions > people.length && ` Ada ${fmtNum(d.submissions)} isian dari ${fmtNum(people.length)} orang; isian dengan email atau nomor WhatsApp yang sama dihitung satu orang dan dipakai isian terakhirnya.`}
      </span></div>
      <Pending busy={api.loading}>
        <div className="kpi-row six">
          <Kpi label={lab(Noun)} icon="users" value={fmtNum(n)} hint={n < people.length ? `dari ${fmtNum(people.length)} orang` : `${fmtNum(d.submissions - noFormAll.length)} isian formulir`} />
          <Kpi label={lab("Provinsi")} icon="pin" value={fmtNum(uniq(rows.map((r) => r.province)).filter(Boolean).length)} />
          <Kpi label={lab("Sekolah / instansi")} icon="building" value={fmtNum(schools)} hint="perkiraan, nama ditulis sendiri di formulir" />
          <Kpi label={lab("Perempuan")} icon="user" value={pct(women, women + men)} hint={`${fmtNum(women)} perempuan · ${fmtNum(men)} laki-laki`} />
          <Kpi label={lab("Mengajar > 6 th")} icon="grad" value={pct(veterans, filled)} hint={`${fmtNum(veterans)} orang`} />
          <Kpi label={lab("Siap ikut")} icon="checkCircle" value={pct(ready, filled)} hint={`${fmtNum(ready)} orang memenuhi ${d.readiness.length} syarat`} />
        </div>
        {!n ? <section className="card"><EmptyState icon="users" title={`Tidak ada ${noun} untuk filter ini`} /></section> : <>
          {classes.length > 0 && <ShareCard title="Kelas" sub="Pembagian peserta per kelas" total={n} items={classes} />}
          {pairs(charts).map((pair) => <div key={pair[0].title} className="grid g-2">{pair.map(card)}</div>)}
          <div className={d.questions.length ? "grid g-2" : undefined}>
            <ShareCard title="Kesiapan mengikuti program" sub={`${Noun} yang menjawab Ya atau menyetujui`} total={filled}
              items={d.readiness.map((name, i) => [name, forms.filter((r) => !r.notReady.includes(i)).length])}>
              {d.specialNeeds > 0 && <p className="hint">{fmtNum(d.specialNeeds)} dari {fmtNum(people.length)} {noun} menuliskan disabilitas atau kebutuhan khusus. Rinciannya hanya ada di spreadsheet.</p>}
            </ShareCard>
            {d.questions.length > 0 && <Questionnaire rows={rows} questions={d.questions} />}
          </div>
          <Registrants rows={rows} d={d} noun={noun} />
        </>}
      </Pending>
    </>
  );
}

const SORT_VALUES = { name: (r) => r.name || "~", school: (r) => r.school, level: (r) => LEVELS.indexOf(r.levels[0]) + 1 + " ", topic: (r) => String(r.topics[0] ?? 9), year: (r) => r.year, className: (r) => r.className || "~" };

function Registrants({ rows, d, noun }) {
  const { topics } = d;
  const [open, setOpen] = useState(null);
  const [q, setQ] = useState("");
  const [sort, setSort] = useState("name:asc");
  const [at, setAt] = useState({ page: 1, perPage: PER_PAGE });
  const list = useMemo(() => {
    const ql = q.trim().toLowerCase();
    const [by, dir] = sort.split(":");
    const compare = byLabel(SORT_VALUES[by]), sign = dir === "asc" ? 1 : -1;
    return rows.filter((r) => !ql || `${r.name} ${r.school} ${r.regency} ${r.province} ${r.subjects.join(" ")} ${r.className}`.toLowerCase().includes(ql))
      .sort((a, b) => sign * compare(a, b) || byLabel(SORT_VALUES.name)(a, b));
  }, [rows, q, sort]);
  const totalPages = Math.max(1, Math.ceil(list.length / at.perPage));
  const page = Math.min(at.page, totalPages);   // filter menyusut: kembali ke halaman terakhir yang ada
  const shown = list.slice((page - 1) * at.perPage, page * at.perPage);
  const th = (col, label, className) => <SortTh col={col} sort={sort} onSort={(s) => { setSort(s); setAt({ ...at, page: 1 }); }} className={className} first="asc">{label}</SortTh>;
  return (
    <section className="card">
      <div className="card-head">
        <div><Title>Daftar {noun}</Title><div className="card-sub">{fmtNum(list.length)} {noun} · klik nama untuk isian lengkapnya, klik judul kolom untuk mengurutkan</div></div>
        <SearchInput className="compact" value={q} onChange={(v) => { setQ(v); setAt({ ...at, page: 1 }); }} placeholder="Cari nama, sekolah, atau mapel" delay={200} />
      </div>
      {!list.length ? <div className="empty-inline">Tidak ada {noun} yang cocok.</div> : (
        <div className="tbl-scroll"><table className="tbl compact asm-tbl wit-tbl">
          <thead><tr>{th("name", "Nama")}{th("school", "Sekolah / instansi", "sm-hide")}{th("level", "Jenjang dan mapel", "sm-hide")}{th("topic", "Pilihan utama")}{d.selected ? th("className", "Kelas") : th("year", "Lulus WIT", "num sm-hide")}</tr></thead>
          <tbody>{shown.map((r, i) => (
            <tr key={i}>
              <td><button type="button" className="row-link" onClick={() => setOpen(r)}>{r.name || NO_NAME}</button><div className="row-meta"><span className="sm-only">{r.school}</span><span>{r.regency}</span><span>{r.province}</span></div></td>
              <td className="sm-hide">{r.school || "–"}</td>
              <td className="sm-hide"><div>{r.levels.join(", ")}</div><div className="row-meta"><span>{r.subjects.join(", ")}</span></div></td>
              <td title={topics[r.topics[0]]}>{shortTopic(topics[r.topics[0]]) || "–"}</td>
              {d.selected ? <td>{r.className || "–"}</td> : <td className="num sm-hide">{r.year}</td>}
            </tr>
          ))}</tbody>
        </table></div>
      )}
      <Pagination pagination={{ totalRecords: list.length, currentPage: page, totalPages }} perPage={at.perPage} noun={noun}
        onPage={(p) => setAt({ ...at, page: p })} onPerPage={(p) => setAt({ page: 1, perPage: p })} />
      <PersonSheet r={open} d={d} onClose={() => setOpen(null)} />
    </section>
  );
}

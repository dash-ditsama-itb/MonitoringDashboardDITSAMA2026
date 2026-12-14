// Tab SUGT di halaman Umpan Balik, dikelompokkan Luring (aplikasi SUGT) dan Daring (spreadsheet).
// Daring: GET /dashboard/sugt/online-feedback.
// Sheet-nya berisi rata-rata per sekolah (skala 1–10) dan jumlah penilaian (n), bukan jawaban satu per satu, jadi rata-rata
// gabungan dihitung berbobot n: sekolah dengan penilaian lebih banyak berpengaruh lebih besar.
import { useState } from "react";
import { byLabel, fmtNum } from "../lib/format.js";
import { useApi } from "../stores/data.js";
import { Icon } from "./Icon.jsx";
import { meanOf, ModeTag, participantRatings, SugtFeedbackPanel } from "./Sugt.jsx";
import { clusterText, sum, uniq } from "./SugtPeserta.jsx";
import { Bar, EmptyState, ErrorNote, Kpi, Pending, RefreshButton, SearchInput, Segmented, SelectField, SkeletonCard, SortTh } from "./ui.jsx";

const ALL = "Semua";
const TOP = 10;
const GOOD = 8;   // batas "baik" sama dengan umpan balik dari aplikasi SUGT
const num2 = (v) => (v == null ? "–" : v.toLocaleString("id-ID", { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
const tone = (v) => (v == null ? "" : v >= GOOD ? "ok" : v >= 6 ? "warn" : "crit");

/** Rata-rata berbobot jumlah penilaian; sekolah tanpa nilai dilewati. */
function weighted(list, get) {
  const rated = list.filter((s) => get(s) != null && s.responses > 0);
  const n = sum(rated, (s) => s.responses);
  return n ? sum(rated, (s) => get(s) * s.responses) / n : null;
}
const overall = (list, aspects) => {
  const v = aspects.map((_, i) => weighted(list, (s) => s.scores[i])).filter((x) => x != null);
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
};

/** Filter Pelaksanaan + kelompok Luring dan Daring. */
export function SugtFeedbackGroups() {
  const [mode, setMode] = useState(ALL);
  return (
    <>
      <section className="card filter-bar mode-bar">
        <span className="field-lab">Pelaksanaan</span>
        <Segmented label="Pelaksanaan" value={mode} onChange={setMode} options={[[ALL, "Semua"], ["luring", "Luring"], ["daring", "Daring"]]} />
      </section>
      {mode === ALL && <ModeSummary />}
      {mode !== "daring" && <section className="mode-group luring" aria-label="Umpan balik luring"><SugtFeedbackPanel /></section>}
      {mode !== "luring" && <section className="mode-group daring" aria-label="Umpan balik daring"><SugtOnlineFeedback /></section>}
    </>
  );
}

// rata-rata penilaian peserta luring dan daring berdampingan; evaluasi perjalanan dinas (diisi tim) tidak ikut
function ModeSummary() {
  const offline = useApi("/dashboard/sugt").data?.data?.participantFeedback;
  const online = useApi("/dashboard/sugt/online-feedback").data?.data;
  const num1 = (v) => (v == null ? "–" : v.toLocaleString("id-ID", { minimumFractionDigits: 1, maximumFractionDigits: 1 }));
  const offlineScore = offline ? meanOf(participantRatings(offline).map(([, v]) => v)) : null;
  const onlineScore = online ? overall(online.schools, online.aspects) : null;
  const names = (list) => list.map((x, i) => (i ? x[0].toLowerCase() + x.slice(1) : x)).join(", ");
  const items = [
    ["luring", offlineScore, offline && `${fmtNum(offline.responseCount)} formulir`, offline && names(participantRatings(offline).filter(([, v]) => v != null).map(([t]) => t))],
    ["daring", onlineScore, online && `${fmtNum(sum(online.schools, (s) => s.responses))} penilaian · ${fmtNum(online.schools.length)} sekolah`, online && names(online.aspects)],
  ];
  return (
    <section className="card">
      <div className="card-head"><div><h2 className="card-title">Penilaian peserta: luring dan daring</h2>
        <div className="card-sub">Rata-rata skala 1–10 · aspek yang dinilai berbeda, jadi bandingkan sebagai gambaran umum</div></div></div>
      <ul className="asp">{items.map(([m, score, count, aspects]) => (
        <li key={m}>
          <span className="asp-lab"><span><ModeTag mode={m} />{aspects}</span><small>{count || "belum ada data"}</small></span>
          <Bar value={(score ?? 0) * 10} tone={tone(score)} />
          <b className={score == null ? "muted" : ""}>{num1(score)}</b>
        </li>
      ))}</ul>
    </section>
  );
}

function SugtOnlineFeedback() {
  const { data, error, loading, reload } = useApi("/dashboard/sugt/online-feedback");
  const d = data?.data;
  return (
    <>
      <div className="sugt-head">
        <div>
          <h2 className="sugt-title"><ModeTag mode="daring" />Umpan balik kelas daring</h2>
          <div className="card-sub">Penilaian peserta kelas daring per sekolah · skala 1–10 · dari spreadsheet</div>
        </div>
        <div className="sugt-actions"><RefreshButton reload={reload} className="btn btn-sm" /></div>
      </div>
      <ErrorNote error={error} onRetry={() => reload()} />
      {!d ? (!error && <div className="grid g-2"><SkeletonCard /><SkeletonCard /></div>)
        : !d.schools.length ? (
          <section className="card">
            <EmptyState icon="message" title="Belum ada data umpan balik daring">Data tampil otomatis setelah sheet Peserta_Feedback_Daring_SUGT di spreadsheet terisi.</EmptyState>
          </section>
        ) : <Pending busy={loading}><Feedback {...d} /></Pending>}
    </>
  );
}

function Feedback({ aspects, schools }) {
  const [cluster, setCluster] = useState(ALL);
  const [province, setProvince] = useState(ALL);
  const inCluster = schools.filter((s) => cluster === ALL || s.cluster === cluster);
  const provinces = uniq(inCluster.map((s) => s.province)).sort(byLabel());
  const picked = provinces.includes(province) ? province : ALL;
  const rows = inCluster.filter((s) => picked === ALL || s.province === picked);

  const clusters = uniq(schools.map((s) => s.cluster)).sort(byLabel()).map((c) => [c, clusterText(schools.find((s) => s.cluster === c))]);
  const byAspect = aspects.map((label, i) => [label, weighted(rows, (s) => s.scores[i])]);
  const byCluster = clusters.map(([c, label]) => { const list = rows.filter((s) => s.cluster === c); return { label, list, score: overall(list, aspects) }; }).filter((c) => c.list.length);
  const ranked = rows.filter((s) => s.average != null).sort((a, b) => b.average - a.average);
  const low = byAspect.filter(([, v]) => v != null).sort((a, b) => a[1] - b[1])[0];
  const total = overall(rows, aspects);
  const best = ranked[0], worst = ranked[ranked.length - 1];
  return (
    <>
      <section className="card filter-bar">
        <SelectField label="Kluster" value={cluster} options={[[ALL, "Semua kluster"], ...clusters]} onChange={setCluster} />
        <SelectField label="Provinsi" value={picked} options={[[ALL, "Semua provinsi"], ...provinces]} onChange={setProvince} />
        {(cluster !== ALL || picked !== ALL) && <button type="button" className="btn btn-sm filter-reset" onClick={() => { setCluster(ALL); setProvince(ALL); }}>Reset filter</button>}
      </section>
      <div className="kpi-row six">
        <Kpi label="Rata-rata (1–10)" icon="star" value={num2(total)} tone={tone(total)} hint={`${aspects.length} aspek, berbobot jumlah penilaian`} />
        <Kpi label="Penilaian masuk" icon="clipboard" value={fmtNum(sum(rows, (s) => s.responses))} hint="satu peserta bisa menilai beberapa modul" />
        <Kpi label="Sekolah menilai" icon="building" value={fmtNum(rows.length)} />
        <Kpi label="Aspek terendah" icon="alert" value={num2(low?.[1])} hint={low?.[0]} />
        <Kpi label="Sekolah tertinggi" icon="trophy" value={num2(best?.average)} hint={best?.school} />
        <Kpi label="Sekolah terendah" icon="alert" value={num2(worst?.average)} hint={worst?.school} />
      </div>
      <div className="grid g-2">
        <ScoreCard title="Penilaian per aspek" sub="Rata-rata semua sekolah yang tampil"
          items={byAspect.map(([label, v]) => ({ label, score: v }))} />
        <ScoreCard title="Penilaian per kluster" sub="Rata-rata semua aspek"
          items={byCluster.map((c) => ({ label: c.label, score: c.score, note: `${fmtNum(c.list.length)} sekolah · ${fmtNum(sum(c.list, (s) => s.responses))} penilaian` }))} />
      </div>
      <SchoolScores rows={rows} aspects={aspects} />
    </>
  );
}

function ScoreCard({ title, sub, items }) {
  return (
    <section className="card">
      <div className="card-head"><div><h2 className="card-title">{title} <span className="title-prog">Daring</span></h2><div className="card-sub">{sub}</div></div></div>
      <ul className="asp">{items.map((x) => (
        <li key={x.label}>
          <span className="asp-lab"><span>{x.label}</span>{x.note && <small>{x.note}</small>}</span>
          <Bar value={(x.score ?? 0) * 10} tone={tone(x.score)} />
          <b className={x.score == null ? "muted" : ""}>{num2(x.score)}</b>
        </li>
      ))}</ul>
    </section>
  );
}

function SchoolScores({ rows, aspects }) {
  const [q, setQ] = useState("");
  const [sort, setSort] = useState("average:desc");
  const [all, setAll] = useState(false);
  const [by, dir] = sort.split(":");
  const get = { school: (s) => s.school, cluster: (s) => s.cluster, responses: (s) => s.responses, average: (s) => s.average }[by] || ((s) => s.scores[+by.slice(1)]);
  const sign = dir === "asc" ? 1 : -1;
  const compare = by === "school" || by === "cluster" ? byLabel(get) : (a, b) => (get(a) ?? 0) - (get(b) ?? 0);
  const ql = q.trim().toLowerCase();
  const list = rows.filter((s) => !ql || `${s.school} ${s.regency} ${s.province} ${clusterText(s)}`.toLowerCase().includes(ql))
    .sort((a, b) => sign * compare(a, b) || byLabel((s) => s.school)(a, b));
  const shown = all || ql ? list : list.slice(0, TOP);
  const th = (col, label, className = "num", first) => <SortTh col={col} sort={sort} onSort={setSort} className={className} first={first}>{label}</SortTh>;
  const score = (v) => <span className={v != null && v < GOOD ? "score-low" : ""}>{num2(v)}</span>;
  return (
    <section className="card">
      <div className="card-head">
        <div><h2 className="card-title">Penilaian per sekolah <span className="title-prog">Daring</span></h2>
          <div className="card-sub">{fmtNum(rows.length)} sekolah{ql && ` · ${fmtNum(list.length)} cocok`} · klik judul kolom untuk mengurutkan · nilai di bawah {GOOD} ditandai</div></div>
        <SearchInput className="compact" value={q} onChange={setQ} placeholder="Cari sekolah, kota, atau provinsi" delay={0} />
      </div>
      {!list.length ? <div className="empty-inline">Tidak ada sekolah yang cocok.</div> : (
        <div className="tbl-scroll"><table className="tbl compact asm-tbl sugt-tbl">
          <thead><tr>{th("school", "Sekolah", "", "asc")}{th("cluster", "Kluster", "sm-hide", "asc")}{th("responses", "Penilaian", "num")}
            {aspects.map((a, i) => <SortTh key={a} col={"a" + i} sort={sort} onSort={setSort} className="num sm-hide">{a}</SortTh>)}{th("average", "Rata-rata")}</tr></thead>
          <tbody>{shown.map((s) => (
            <tr key={s.school}>
              <td><div className="cell-strong">{s.school}</div>{s.province && <div className="row-meta"><span>{s.regency}</span><span>{s.province}</span></div>}</td>
              <td className="sm-hide" title={s.clusterName}>{s.cluster}</td>
              <td className="num">{fmtNum(s.responses)}</td>
              {s.scores.map((v, i) => <td key={i} className="num sm-hide">{score(v)}</td>)}
              <td className="num cell-strong">{score(s.average)}</td>
            </tr>
          ))}</tbody>
        </table></div>
      )}
      {!ql && list.length > TOP && <button type="button" className="see-more" onClick={() => setAll(!all)}>{all ? `Tampilkan ${TOP} teratas` : `Lihat semua (${list.length})`}<Icon name={all ? "up" : "down"} size={15} /></button>}
    </section>
  );
}

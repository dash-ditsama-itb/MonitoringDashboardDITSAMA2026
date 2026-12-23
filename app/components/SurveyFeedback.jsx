// Umpan balik satu formulir untuk seluruh program, tanpa nama pengajar dan tanpa hari (MAUNG, tab Dosen_Maung):
// pernyataan bernilai 1–5 yang dikelompokkan per bagian, ditambah pertanyaan terbuka.
// Data dari backend: surveyForms[] di /dashboard/dosen.
import { useState } from "react";
import { AspectRows, num1, num2, toneOf } from "./DailyFormFeedback.jsx";
import { Icon } from "./Icon.jsx";
import { Bar, EmptyState, Kpi, SearchInput, SelectField } from "./ui.jsx";
import { fmtNum } from "../lib/format.js";

const ALL = "Semua";
const EXTREMES = 5;
const PAGE = 30;

const fmtDay = (iso) => (iso ? new Date(iso + "T00:00:00Z").toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }) : "");

export function SurveyFeedback({ form }) {
  const [section, setSection] = useState(ALL);
  const cur = form.sections.find((s) => s.name === section);
  const items = form.sections.flatMap((s) => s.items.map((i) => ({ ...i, section: s.name }))).filter((i) => i.averageScore != null);
  const ranked = [...items].sort((a, b) => b.averageScore - a.averageScore);
  const low = [...form.sections].filter((s) => s.averageScore != null).sort((a, b) => a.averageScore - b.averageScore)[0];
  const rows = (cur ? cur.items : form.sections).map((x) => ({ key: x.label || x.name, question: "", ...x, label: x.label || x.name }));
  const twice = form.submissions - form.respondents;

  return (
    <>
      <div className="kpi-row six">
        <Kpi label="Peserta mengisi" value={fmtNum(form.respondents)} hint={twice > 0 ? `${fmtNum(form.submissions)} formulir, ${fmtNum(twice)} isian ganda` : "satu formulir per peserta"} icon="users" />
        <Kpi label="Asal sekolah" value={`± ${fmtNum(form.schools)}`} hint="dari tulisan peserta" icon="building" />
        <Kpi label="Masa pengisian" value={fmtDay(form.firstDay).replace(/\s\d{4}$/, "")} hint={`sampai ${fmtDay(form.lastDay)}`} icon="calendar" />
        <Kpi label={`Rata-rata (1–${form.scale})`} value={num2(form.averageScore)} tone={toneOf(form.averageScore, form.scale)} hint={`${form.sections.length} bagian`} icon="star" />
        <Kpi label="Skor umpan balik" value={num1(form.feedbackScore)} hint="skala 100" icon="trophy" />
        <Kpi label="Bagian terendah" value={num2(low?.averageScore)} hint={low?.name} icon="alert" />
      </div>

      <section className="card">
        <div className="card-head daily-head">
          <div><h2 className="card-title">{cur ? "Penilaian per pernyataan" : "Penilaian per bagian"}{cur && <span className="title-prog">{cur.name}</span>}</h2>
            <div className="card-sub">Rata-rata 1–{form.scale} · batang warna = sebaran nilai{cur ? "" : " · pilih bagian untuk melihat tiap pernyataannya"}</div></div>
          <SelectField label="Bagian" value={section} onChange={setSection}
            options={[[ALL, "Semua bagian"], ...form.sections.map((s) => [s.name, s.name])]} />
        </div>
        <AspectRows aspects={rows} scale={form.scale} />
        {cur && <div className="asp-total"><span>Rata-rata {cur.name} · {cur.items.length} pernyataan</span><b>{num2(cur.averageScore)}</b></div>}
      </section>

      <div className="grid g-2">
        <Extremes title="Nilai tertinggi" list={ranked.slice(0, EXTREMES)} scale={form.scale} />
        <Extremes title="Perlu perhatian" list={ranked.slice(-EXTREMES).reverse()} scale={form.scale} />
      </div>

      <Answers questions={form.questions} />
    </>
  );
}

function Extremes({ title, list, scale }) {
  return (
    <section className="card">
      <div className="card-head"><div><h2 className="card-title">{title}</h2>
        <div className="card-sub">{list.length} pernyataan · rata-rata 1–{scale} dan bagian peserta yang memberi nilai 4–5</div></div></div>
      <ul className="survey-top">
        {list.map((i) => (
          <li key={i.section + i.label}>
            <div className="daily-asp-top"><span>{i.label}</span><b>{num2(i.averageScore)}</b></div>
            <Bar value={(i.averageScore / scale) * 100} tone={toneOf(i.averageScore, scale)} />
            <small className="muted">{i.section} · {Math.round((i.distribution.slice(3).reduce((s, x) => s + x, 0) / i.responseCount) * 100)}% memberi nilai 4–5</small>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Answers({ questions }) {
  const [pick, setPick] = useState(questions[0]?.label);
  const [q, setQ] = useState("");
  const [shown, setShown] = useState(PAGE);
  const cur = questions.find((x) => x.label === pick) || questions[0];
  if (!cur) return null;
  const needle = q.trim().toLowerCase();
  const list = cur.answers.filter((a) => !needle || [a.text, a.name, a.school].some((t) => t.toLowerCase().includes(needle)));

  return (
    <section className="card">
      <div className="card-head"><div><h2 className="card-title">Jawaban tertulis peserta</h2>
        <div className="card-sub">{cur.question}</div></div></div>
      <div className="daily-chips" role="group" aria-label="Pilih pertanyaan">
        {questions.map((x) => (
          <button key={x.label} type="button" className={"chip" + (x === cur ? " on" : "")} aria-pressed={x === cur}
            onClick={() => { setPick(x.label); setShown(PAGE); }}>{x.label}<span>{fmtNum(x.answered)}</span></button>
        ))}
      </div>
      <div className="tbl-toolbar">
        <SearchInput value={q} onChange={(v) => { setQ(v); setShown(PAGE); }} placeholder="Cari kata, nama, atau sekolah" delay={150} />
        <span className="muted small">{needle ? `${fmtNum(list.length)} jawaban cocok · ` : ""}{fmtNum(cur.empty)} jawaban seperti "-" atau "tidak ada" tidak ditampilkan</span>
      </div>
      {!list.length ? <EmptyState icon="search" title="Tidak ada jawaban yang cocok">Ubah pertanyaan atau kata kunci.</EmptyState> : (
        <div className="daily-cmts">
          {list.slice(0, shown).map((a, i) => (
            <figure className="quote" key={i}>
              <blockquote>{a.text}</blockquote>
              <figcaption>{[a.name, a.school].filter(Boolean).join(" · ")}</figcaption>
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

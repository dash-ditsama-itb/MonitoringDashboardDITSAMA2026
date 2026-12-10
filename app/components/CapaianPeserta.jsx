// Tabel capaian peserta (medali, juara) di bagian bawah halaman Peserta.
// Data dari GET /dashboard/capaian; Administrator (semua program) dan PIC (program perannya) bisa menambah, mengubah, dan menghapus.
import { useEffect, useState } from "react";
import { api, errorText } from "../lib/api.js";
import { canEditActivity, editablePrograms, programLabel } from "../lib/format.js";
import { useAuthStore } from "../stores/auth.js";
import { invalidate, useApi } from "../stores/data.js";
import { confirmAction, toast } from "./feedback.jsx";
import { Icon } from "./Icon.jsx";
import { ErrorNote, SearchInput, Sheet, Spinner, TableSkeleton } from "./ui.jsx";

const RANKS = ["Medali Emas", "Medali Perak", "Medali Perunggu", "Honorable Mention", "Juara 1", "Juara 2", "Juara 3"];
const EMPTY = { program: "", category: "", rank: "", names: "", type: "Individu", period: "", year: String(new Date().getFullYear()) };
// nama peserta di form: satu nama per baris (titik koma juga dipisah)
const splitNames = (text) => String(text || "").split(/\s*;\s*|\n+/).map((x) => x.trim()).filter(Boolean);

/** `program` = kunci API program tab yang sedang dibuka, atau undefined untuk semua program. */
export function CapaianPeserta({ program, scope }) {
  const session = useAuthStore((s) => s.session);
  const res = useApi("/dashboard/capaian", { program: program || "Semua" });
  const cap = res.data?.data;
  const [q, setQ] = useState("");
  const [editing, setEditing] = useState(null);   // null = tertutup, {} = tambah, item = ubah

  const writable = editablePrograms(session);
  const canAdd = writable.length > 0;
  const editable = (x) => canEditActivity(session, x.program);
  const ql = q.trim().toLowerCase();
  const rows = !cap ? [] : ql ? cap.items.filter((x) => [...x.names, x.category].join(" ").toLowerCase().includes(ql)) : cap.items;
  const anyEditable = rows.some(editable);

  return (
    <section className="card">
      <div className="card-head">
        <div><h2 className="card-title">Capaian peserta · {scope}</h2>
          <div className="card-sub">{cap ? `${cap.totalAchievements} capaian · ${cap.totalParticipants} peserta` : "Memuat…"}</div></div>
        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          <SearchInput className="compact" value={q} onChange={setQ} placeholder="Cari nama / kategori" delay={0} />
          {canAdd && <button type="button" className="btn btn-primary btn-sm" onClick={() => setEditing({})}><Icon name="plus" size={15} />Tambah capaian</button>}
        </div>
      </div>
      <ErrorNote error={res.error} onRetry={() => res.reload()} />
      {cap?.summary.some((s) => s.count > 0) && (
        <div className="medals">{cap.summary.filter((s) => s.count > 0).map((s) => <span key={s.cls} className={"medal " + s.cls}>{s.label}<b>{s.count}</b></span>)}</div>
      )}
      {!cap ? (res.loading && <TableSkeleton />) : !rows.length ? (
        <div className="empty-inline">{cap.items.length ? "Tidak ada capaian yang cocok." : "Belum ada data capaian untuk program ini."}</div>
      ) : (
        <div className="tbl-scroll"><table className="tbl compact">
          <thead><tr>
            {!program && <th className="sm-hide">Program</th>}<th>Kategori / lomba</th><th>Peringkat</th><th>Nama peserta</th>
            <th className="sm-hide">Jenis</th><th className="sm-hide">Tahun</th>{anyEditable && <th aria-label="Aksi" />}
          </tr></thead>
          <tbody>{rows.map((x) => (
            <tr key={x.id}>
              {!program && <td className="sm-hide">{x.programLabel}</td>}
              <td><div className="cell-strong">{x.category || "–"}</div>
                <div className="row-meta sm-only">{!program && <span>{x.programLabel}</span>}<span>{x.type}</span>{x.tahun && <span>{x.tahun}</span>}</div></td>
              <td><span className={"medal " + x.rank.cls}>{x.rank.label}</span></td>
              <td className="wrap">{x.names.join(", ")}</td>
              <td className="sm-hide">{x.type}{x.names.length > 1 && <span className="muted"> · {x.names.length} orang</span>}</td>
              <td className="sm-hide">{x.tahun || "–"}</td>
              {anyEditable && <td className="num">{editable(x) && (
                <button type="button" className="btn btn-sm" onClick={() => setEditing(x)} aria-label={`Ubah capaian ${x.category}`}><Icon name="pencil" size={14} />Edit</button>
              )}</td>}
            </tr>
          ))}</tbody>
        </table></div>
      )}
      <CapaianSheet item={editing} programs={writable} defaultProgram={program} onClose={() => setEditing(null)} />
    </section>
  );
}

function CapaianSheet({ item, programs, defaultProgram, onClose }) {
  const isNew = item && !item.id;
  const [f, setF] = useState(EMPTY);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  useEffect(() => {
    if (!item) return;
    setErr("");
    setF(item.id
      ? { program: item.program, category: item.category, rank: item.rankText ?? "", names: item.names.join("\n"), type: item.type, period: item.periode || "", year: item.tahun || "" }
      : { ...EMPTY, program: programs.some((p) => p.api === defaultProgram) ? defaultProgram : programs[0]?.api || "" });
  }, [item]);

  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));
  // program lama yang tidak ada di daftar pilihan (mis. program tambahan yang sudah dihapus) tetap ditampilkan
  const options = [...programs.map((p) => [p.api, p.label]), ...(f.program && !programs.some((p) => p.api === f.program) ? [[f.program, programLabel(f.program)]] : [])];

  // muat ulang tabel ini dan kartu Capaian di Portofolio (GET /dashboard), tanpa memuat ulang data peserta
  const done = (text) => { toast(text); invalidate("/dashboard/capaian", "/dashboard?"); onClose(); };

  async function save() {
    const names = splitNames(f.names);
    if (!f.program) return setErr("Pilih program.");
    if (!f.category.trim()) return setErr("Isi kategori / lomba.");
    if (!names.length) return setErr("Isi minimal satu nama peserta.");
    setBusy(true); setErr("");
    try {
      const body = { program: f.program, category: f.category.trim(), rank: f.rank.trim(), names, type: f.type, period: f.period.trim(), year: f.year.trim() };
      await api(isNew ? "/capaian" : `/capaian/${item.id}`, { method: isNew ? "POST" : "PUT", body });
      done(isNew ? "Capaian ditambahkan." : "Capaian disimpan.");
    } catch (e) {
      setErr(errorText(e));
    } finally { setBusy(false); }
  }

  async function remove() {
    const ok = await confirmAction({ title: "Hapus capaian ini?", danger: true, confirmText: "Hapus", body: `"${item.category}" (${item.names.join(", ")}) akan dihapus.` });
    if (!ok) return;
    setBusy(true); setErr("");
    try {
      await api(`/capaian/${item.id}`, { method: "DELETE" });
      done("Capaian dihapus.");
    } catch (e) {
      setErr(errorText(e));
    } finally { setBusy(false); }
  }

  return (
    <Sheet open={!!item} onClose={onClose} title={isNew ? "Tambah capaian" : "Ubah capaian"}
      footer={(
        <>
          {err && <div className="foot-err" role="alert"><Icon name="alert" size={16} />{err}</div>}
          {!isNew && <button type="button" className="btn btn-danger-ghost" onClick={remove} disabled={busy}>Hapus</button>}
          <span className="grow" />
          <button type="button" className="btn" onClick={onClose} disabled={busy}>Batal</button>
          <button type="button" className="btn btn-primary" onClick={save} disabled={busy}>{busy && <Spinner />}Simpan</button>
        </>
      )}>
      {item && (
        <div className="form">
          <label className="field"><span className="field-lab">Program</span>
            <select value={f.program} onChange={set("program")} disabled={options.length < 2}>
              {!f.program && <option value="">– Pilih program –</option>}
              {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </label>
          <label className="field"><span className="field-lab">Kategori / lomba</span>
            <input type="text" maxLength={255} placeholder="mis. Juara OSN Fisika" value={f.category} onChange={set("category")} />
          </label>
          <label className="field"><span className="field-lab">Peringkat</span>
            <input type="text" list="capaian-ranks" maxLength={100} placeholder="mis. Medali Emas atau Juara 1 (boleh kosong)" value={f.rank} onChange={set("rank")} />
            <datalist id="capaian-ranks">{RANKS.map((r) => <option key={r} value={r} />)}</datalist>
          </label>
          <label className="field"><span className="field-lab">Nama peserta</span>
            <textarea rows={4} placeholder={"Satu nama per baris.\nUntuk kelompok, tulis semua anggotanya."} value={f.names} onChange={set("names")} />
          </label>
          <div className="field-row">
            <label className="field"><span className="field-lab">Jenis</span>
              <select value={f.type} onChange={set("type")}><option>Individu</option><option>Kelompok</option></select>
            </label>
            <label className="field"><span className="field-lab">Periode</span>
              <input type="text" maxLength={50} placeholder="mis. 1" value={f.period} onChange={set("period")} />
            </label>
            <label className="field"><span className="field-lab">Tahun</span>
              <input type="text" inputMode="numeric" maxLength={10} value={f.year} onChange={set("year")} />
            </label>
          </div>
        </div>
      )}
    </Sheet>
  );
}

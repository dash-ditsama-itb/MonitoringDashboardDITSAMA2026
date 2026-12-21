// Daftar nama SDM bersama semua program (GET /human-resources/members):
// pemilih nama di form kegiatan + tabel kelola di halaman SDM.
import { useEffect, useMemo, useRef, useState } from "react";
import { SDM_POSITIONS, SDM_UNITS } from "../config.js";
import { api, errorText, upload } from "../lib/api.js";
import { byLabel, canEditHumanResources, fmtDate, fmtNum, programLabel, PROGRAMS_AZ, splitPeople } from "../lib/format.js";
import { useAuthStore } from "../stores/auth.js";
import { invalidate, useApi } from "../stores/data.js";
import { confirmAction, toast } from "./feedback.jsx";
import { Icon } from "./Icon.jsx";
import { ExportButton } from "./ImportExport.jsx";
import { Bar, CheckGridSkeleton, EmptyState, ErrorNote, SearchInput, Sheet, Spinner, TableSkeleton, usePending } from "./ui.jsx";

const ALL = "Semua";
const LAINNYA = "__LAINNYA__";
const UNUSED = "__BELUM__";   // filter program: nama yang belum terlibat di kegiatan mana pun
const NO_UNIT = "__TANPA_UNIT__";   // filter unit: nama yang unitnya belum diisi
// unit bawaan + unit lain yang sudah tersimpan (mis. diisi lewat versi lama daftar)
const unitsOf = (members) => [...new Set([...SDM_UNITS, ...members.map((m) => m.affiliation).filter(Boolean)])];

// sama dengan pencocokan di backend: huruf besar/kecil, spasi, dan tanda baca diabaikan
export const sdmKey = (v) => String(v || "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

export const refreshMembers = () => invalidate("/human-resources", "/activities", "/dashboard");

export const useMembers = () => useApi("/human-resources/members");

// peran bawaan + peran yang sudah punya nama; "dosen" dan "Dosen" dianggap satu peran
export function positionsOf(members) {
  const out = new Map();
  [...SDM_POSITIONS, ...(members || []).map((m) => m.position)].forEach((p) => {
    if (p && !out.has(sdmKey(p))) out.set(sdmKey(p), p);
  });
  return [...out.values()];
}

// tambah beberapa nama sekaligus (pisahkan dengan Enter atau koma); nama yang sudah ada dipakai ulang
async function addNames(position, text, existing, affiliation) {
  const out = [];
  for (const name of splitPeople(text)) {
    const found = [...existing, ...out].find((m) => sdmKey(m.name) === sdmKey(name));
    if (found) { if (!out.includes(found)) out.push(found); continue; }
    const res = await api("/human-resources/member", { method: "POST", body: { position, name, ...(affiliation ? { affiliation } : {}) } });
    out.push({ ...res.data, activityCount: 0, isNew: true });
  }
  return out;
}

/** Pilih nama SDM untuk satu peran di kegiatan. `value` = id nama terpilih, `known` = nama yang sudah tertaut. */
export function MemberPicker({ position, value, known, onChange }) {
  const { data, error, loading, reload } = useMembers();
  const [q, setQ] = useState("");
  const [draft, setDraft] = useState("");
  const [added, setAdded] = useState([]);
  const [busy, setBusy] = useState(false);

  const list = useMemo(() => {
    const byId = new Map();
    [...(data?.data || []).filter((m) => sdmKey(m.position) === sdmKey(position)), ...added, ...(known || [])]
      .forEach((m) => { if (!byId.has(m.id) && (!m.position || sdmKey(m.position) === sdmKey(position))) byId.set(m.id, m); });
    return [...byId.values()].sort(byLabel((m) => m.name));
  }, [data, added, known, position]);

  const sel = new Set(value);
  const shown = q ? list.filter((m) => sdmKey(m.name).includes(sdmKey(q))) : list;
  const allShownOn = shown.length > 0 && shown.every((m) => sel.has(m.id));
  const toggle = (id) => onChange(sel.has(id) ? value.filter((x) => x !== id) : [...value, id]);
  const toggleShown = () => onChange(allShownOn
    ? value.filter((id) => !shown.some((m) => m.id === id))
    : [...new Set([...value, ...shown.map((m) => m.id)])]);

  async function add() {
    if (!splitPeople(draft).length) return;
    setBusy(true);
    try {
      const out = await addNames(position, draft, list);
      setAdded((cur) => [...cur, ...out.filter((m) => m.isNew).map((m) => ({ ...m, position }))]);
      onChange([...new Set([...value, ...out.map((m) => m.id)])]);
      setDraft("");
      if (out.some((m) => m.isNew)) invalidate("/human-resources");
    } catch (e) {
      toast(errorText(e), "err");
    } finally { setBusy(false); }
  }

  if (!position) return <p className="hint">Ketik nama peran dulu, lalu pilih atau tambahkan namanya.</p>;

  return (
    <div className="member-pick">
      <div className="member-tools" onKeyDown={(e) => { if (e.key === "Enter") e.preventDefault(); }}>
        <SearchInput value={q} onChange={setQ} placeholder={`Cari nama ${position}`} delay={0} />
        {shown.length > 0 && <button type="button" className="link-btn" onClick={toggleShown}>{allShownOn ? "Kosongkan" : "Pilih semua"}</button>}
      </div>
      {error ? <ErrorNote error={error} onRetry={() => reload()} />
        : !data && loading ? <CheckGridSkeleton />
        : shown.length === 0 ? (
          <p className="hint">{q ? `Tidak ada nama ${position} yang cocok dengan "${q}".` : `Belum ada nama untuk peran ${position}. Tambahkan di bawah.`}</p>
        ) : (
          <div className="check-grid member-list">
            {shown.map((m) => (
              <label key={m.id} className={"check" + (sel.has(m.id) ? " on" : "")}>
                <input type="checkbox" checked={sel.has(m.id)} onChange={() => toggle(m.id)} />
                <span>{m.name}</span>
              </label>
            ))}
          </div>
        )}
      <div className="member-add">
        <textarea rows={1} placeholder={"Nama baru (beberapa nama: pisahkan dengan Enter atau koma)"} value={draft}
          aria-label={`Tambah nama ${position}`} onChange={(e) => setDraft(e.target.value)} />
        <button type="button" className="btn btn-sm" onClick={add} disabled={busy || !draft.trim()}>
          {busy ? <Spinner size={14} /> : <Icon name="plus" size={15} />}Tambah &amp; pilih
        </button>
      </div>
    </div>
  );
}

/** Tabel kelola nama SDM: tambah, ubah nama, gabungkan nama ganda, hapus. */
export function HumanResourcesTable() {
  const session = useAuthStore((s) => s.session);
  const canEdit = canEditHumanResources(session);
  const { data, error, loading, reload } = useMembers();
  const busy = usePending(loading && !!data);
  const members = data?.data || [];
  const positions = positionsOf(members);
  const [position, setPosition] = useState(ALL);
  const [program, setProgram] = useState(ALL);
  const [unit, setUnit] = useState(ALL);
  const [q, setQ] = useState("");
  const [usage, setUsage] = useState(null);
  const [editing, setEditing] = useState(null);
  const [merging, setMerging] = useState(null);
  const [adding, setAdding] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [unitTyping, setUnitTyping] = useState(null); // { id, value }: unit diketik manual untuk satu baris
  const [roleTyping, setRoleTyping] = useState(null); // { id, value }: peran diketik manual untuk satu baris

  // pilihan program = program yang sudah memakai nama SDM, lalu "Belum terlibat" untuk nama tanpa kegiatan
  const programs = PROGRAMS_AZ.filter((p) => members.some((m) => m.programs?.includes(p.api)));
  // filter selalu tampil (nonaktif selama memuat) agar toolbar tidak bergeser; backend lama tanpa `programs` tidak menampilkannya
  const byProgram = !data || members.some((m) => m.programs);
  const rows = members.filter((m) => (position === ALL || sdmKey(m.position) === sdmKey(position))
    && (program === ALL || (program === UNUSED ? !m.activityCount : m.programs?.includes(program)))
    && (unit === ALL || (unit === NO_UNIT ? !m.affiliation : m.affiliation === unit))
    && (!q || [m.name, ...(m.aliases || [])].some((n) => sdmKey(n).includes(sdmKey(q)))))
    .sort(byLabel((m) => m.name));   // A-Z menurut nama (backend mengurutkan per peran dulu)
  // kegiatan tempat nama terlibat, ikut filter program
  const usedIn = (m) => (m.activities || []).filter((a) => program === ALL || a.program === program);

  const run = async (id, fn, okText) => {
    setBusyId(id);
    try { await fn(); toast(okText); refreshMembers(); return true; }
    catch (e) { toast(errorText(e), "err"); return false; }
    finally { setBusyId(null); }
  };

  async function rename() {
    const name = editing.name.trim();
    const m = members.find((x) => x.id === editing.id);
    if (!name || name === m.name) return setEditing(null);
    if (await run(m.id, () => api("/human-resources/member/" + m.id, { method: "PATCH", body: { name } }), `Nama diubah menjadi "${name}".`)) setEditing(null);
  }

  const setAffiliation = (m, affiliation) => run(m.id,
    () => api("/human-resources/member/" + m.id, { method: "PATCH", body: { name: m.name, affiliation } }),
    affiliation ? `Unit ${m.name}: ${affiliation}.` : `Unit ${m.name} dikosongkan.`);

  function saveTypedUnit() {
    const t = unitTyping;
    if (!t) return;
    setUnitTyping(null);
    const m = members.find((x) => x.id === t.id);
    const value = t.value.trim();
    if (!m || !value || value === (m.affiliation || "")) return;
    setAffiliation(m, value);
  }

  // pindah peran: di setiap kegiatannya nama ini ikut pindah ke peran baru; nama yang sama di peran baru digabung
  async function changeRole(m, value) {
    const position = positions.find((p) => sdmKey(p) === sdmKey(value)) || value.trim();
    if (!position || sdmKey(position) === sdmKey(m.position)) return;
    const twin = members.find((x) => x.id !== m.id && sdmKey(x.position) === sdmKey(position)
      && [x.name, ...(x.aliases || [])].some((n) => sdmKey(n) === sdmKey(m.name)));
    const ok = await confirmAction({
      title: `Ubah peran jadi ${position}?`, confirmText: twin ? "Ubah & gabungkan" : "Ubah peran",
      body: <>
        "{m.name}" pindah dari <b>{m.position}</b> ke <b>{position}</b>
        {m.activityCount > 0 ? `, termasuk di ${fmtNum(m.activityCount)} kegiatan yang mencatat namanya.` : "."}
        {twin && <> Di {position} sudah ada "{twin.name}", jadi keduanya digabung menjadi satu nama.</>}
      </>,
    });
    if (!ok) return;
    run(m.id, () => api("/human-resources/member/" + m.id, { method: "PATCH", body: { name: m.name, position } }),
      twin ? `${m.name} dipindah ke ${position} dan digabung dengan "${twin.name}".` : `Peran ${m.name} diubah menjadi ${position}.`);
  }

  function saveTypedRole() {
    const t = roleTyping;
    if (!t) return;
    setRoleTyping(null);
    const m = members.find((x) => x.id === t.id);
    if (m && t.value.trim()) changeRole(m, t.value);
  }

  async function remove(m) {
    const ok = await confirmAction({ title: "Hapus nama ini?", danger: true, confirmText: "Hapus", body: `"${m.name}" akan dihapus dari daftar ${m.position}.` });
    if (ok) run(m.id, () => api("/human-resources/member/" + m.id, { method: "DELETE" }), "Nama dihapus.");
  }

  // rekap: orang (nama unik) per unit; satu orang dengan beberapa peran dihitung sekali
  const people = (list) => new Set(list.map((m) => sdmKey(m.name))).size;
  const units = unitsOf(members);
  const recap = [...units.map((u) => [u, u, members.filter((m) => m.affiliation === u)]), [NO_UNIT, "Belum diisi", members.filter((m) => !m.affiliation)]]
    .map(([value, label, list]) => ({ value, label, count: people(list) })).filter((r) => r.count > 0);
  const total = people(members);

  return (
    <>
    {members.length > 0 && (
      <section className="card">
        <div className="card-head"><div><h2 className="card-title">Rekap SDM per unit</h2>
          <div className="card-sub">{fmtNum(total)} orang · fakultas/sekolah, unit kerja ITB lain, dan eksternal · klik unit untuk menyaring daftar di bawah</div></div></div>
        <ul className="recap-list">
          {recap.map((r) => (
            <li key={r.value}>
              <button type="button" className={unit === r.value ? "on" : ""} aria-pressed={unit === r.value} onClick={() => setUnit(unit === r.value ? ALL : r.value)}>
                <span className={"prog-name" + (r.value === NO_UNIT ? " muted" : "")}>{r.label}</span>
                <Bar value={(r.count / total) * 100} tone={r.value === NO_UNIT ? "warn" : ""} />
                <b>{fmtNum(r.count)}</b>
              </button>
            </li>
          ))}
        </ul>
      </section>
    )}
    <section className="card tbl-card">
      <div className="tbl-head">
        <div>
          <h2 className="card-title">Daftar nama SDM</h2>
          <div className="card-sub">{data ? `${fmtNum(members.length)} nama · ${new Set(members.map((m) => sdmKey(m.position))).size} peran` : "Memuat…"}</div>
        </div>
        {canEdit && (
          <div className="tbl-actions">
            <ExportButton path="/human-resources/members/export" filename="data_sdm.xlsx" label="Ekspor Excel"
              title="Unduh semua nama SDM untuk dirapikan di Excel (ubah nama, unit, gabungkan, hapus, ejaan lain)" />
            <SheetImportButton />
            <button type="button" className="btn btn-primary" onClick={() => setAdding(true)}><Icon name="plus" size={16} /><span className="btn-txt">Tambah nama</span></button>
          </div>
        )}
      </div>

      <div className="tbl-toolbar">
        <SearchInput value={q} onChange={setQ} placeholder="Cari nama SDM" delay={150} />
        <select className="tb-select" value={position} onChange={(e) => setPosition(e.target.value)} aria-label="Filter peran">
          <option value={ALL}>Semua peran</option>
          {positions.map((p) => <option key={p} value={p}>{p}</option>)}
        </select>
        {byProgram && (
          <select className="tb-select" value={program} onChange={(e) => setProgram(e.target.value)} aria-label="Filter program" disabled={!data}>
            <option value={ALL}>Semua program</option>
            {programs.map((p) => <option key={p.api} value={p.api}>{p.label}</option>)}
            <option value={UNUSED}>Belum terlibat</option>
          </select>
        )}
        <select className="tb-select" value={unit} onChange={(e) => setUnit(e.target.value)} aria-label="Filter unit">
          <option value={ALL}>Semua unit</option>
          {units.map((u) => <option key={u} value={u}>{u}</option>)}
          <option value={NO_UNIT}>Unit belum diisi</option>
        </select>
      </div>

      <ErrorNote error={error} onRetry={() => reload()} />

      {!data && loading ? <TableSkeleton check={canEdit} /> : rows.length === 0 && !error ? (
        q || program !== ALL || unit !== ALL ? (
          <EmptyState icon="search" title={q ? `Tidak ada nama yang cocok dengan "${q}"` : program === ALL ? "Tidak ada nama SDM untuk unit ini" : program === UNUSED ? "Semua nama SDM sudah terlibat di kegiatan" : `Belum ada nama SDM di ${programLabel(program)}`}>
            {q ? "Coba kata kunci lain." : "Ubah filter peran, program, atau unit."}
          </EmptyState>
        ) : (
          <EmptyState icon="users" title="Belum ada nama SDM">
            Nama yang ditambahkan di sini atau di form kegiatan akan muncul di daftar ini.
          </EmptyState>
        )
      ) : (
        <div className={"tbl-body" + busy} aria-busy={loading}>
          <div className="tbl-scroll">
            <table className="tbl sdm-tbl">
              <thead>
                <tr>
                  <th>Nama</th>
                  <th>Peran</th>
                  <th>Unit</th>
                  <th className="c-used">Terlibat di</th>
                  {canEdit && <th className="c-act"><span className="sr-only">Aksi</span></th>}
                </tr>
              </thead>
              <tbody>
                {rows.map((m) => (
                  <tr key={m.id} className={busyId === m.id ? "busy" : ""}>
                    <td>
                      {editing?.id === m.id ? (
                        <input type="text" aria-label={"Nama baru untuk " + m.name} value={editing.name} autoFocus
                          onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                          onKeyDown={(e) => { if (e.key === "Enter") rename(); if (e.key === "Escape") setEditing(null); }} />
                      ) : m.name}
                      {m.aliases?.length > 0 && editing?.id !== m.id && (
                        <div className="sdm-alias" title="Ejaan lain: impor kegiatan yang memakai ejaan ini otomatis tertaut ke nama ini">
                          Ejaan lain: {m.aliases.join("; ")}
                        </div>
                      )}
                    </td>
                    <td>{canEdit ? (roleTyping?.id === m.id ? (
                      <input type="text" className="tb-select" aria-label={"Ketik peran untuk " + m.name} placeholder="Ketik nama peran, lalu Enter"
                        value={roleTyping.value} autoFocus maxLength={100}
                        onChange={(e) => setRoleTyping({ ...roleTyping, value: e.target.value })}
                        onBlur={saveTypedRole}
                        onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); if (e.key === "Escape") setRoleTyping(null); }} />
                    ) : (
                      <select className="tb-select" value={positions.find((p) => sdmKey(p) === sdmKey(m.position)) ?? m.position} disabled={busyId === m.id} aria-label={"Peran " + m.name}
                        onChange={(e) => e.target.value === LAINNYA ? setRoleTyping({ id: m.id, value: "" }) : changeRole(m, e.target.value)}>
                        {(positions.some((p) => sdmKey(p) === sdmKey(m.position)) ? positions : [m.position, ...positions]).map((p) => <option key={p} value={p}>{p}</option>)}
                        <option value={LAINNYA}>Lainnya (ketik manual)…</option>
                      </select>
                    )
                    ) : m.position}</td>
                    <td>{canEdit ? (unitTyping?.id === m.id ? (
                      <input type="text" className="tb-select" aria-label={"Ketik unit untuk " + m.name} placeholder="Ketik nama unit, lalu Enter"
                        value={unitTyping.value} autoFocus maxLength={100}
                        onChange={(e) => setUnitTyping({ ...unitTyping, value: e.target.value })}
                        onBlur={saveTypedUnit}
                        onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); if (e.key === "Escape") setUnitTyping(null); }} />
                    ) : (
                      <select className="tb-select" value={m.affiliation || ""} disabled={busyId === m.id} aria-label={"Unit " + m.name}
                        onChange={(e) => e.target.value === LAINNYA ? setUnitTyping({ id: m.id, value: "" }) : setAffiliation(m, e.target.value)}>
                        <option value="">– belum diisi –</option>
                        {units.map((u) => <option key={u} value={u}>{u}</option>)}
                        <option value={LAINNYA}>Lainnya (ketik manual)…</option>
                      </select>
                    )
                    ) : m.affiliation || <span className="muted">–</span>}</td>
                    <td className="c-used">{!m.activityCount ? <span className="muted">Belum terlibat</span> : !m.activities ? `${fmtNum(m.activityCount)} kegiatan` : (
                      <>
                        <button type="button" className="row-link" onClick={() => setUsage(m)}>{fmtNum(usedIn(m).length)} kegiatan</button>
                        <div className="row-meta">{(program === ALL ? m.programs : [program]).map(programLabel).sort(byLabel()).map((l) => <span key={l}>{l}</span>)}</div>
                      </>
                    )}</td>
                    {canEdit && (
                      <td className="c-act">
                        {editing?.id === m.id ? (
                          <div className="row-actions">
                            <button type="button" className="icon-btn" title="Simpan" aria-label="Simpan nama" onClick={rename}><Icon name="check" size={16} /></button>
                            <button type="button" className="icon-btn" title="Batal" aria-label="Batal ubah nama" onClick={() => setEditing(null)}><Icon name="x" size={16} /></button>
                          </div>
                        ) : (
                          <div className="row-actions">
                            <button type="button" className="icon-btn" title="Ubah nama" aria-label={"Ubah nama " + m.name} onClick={() => setEditing({ id: m.id, name: m.name })}><Icon name="pencil" size={16} /></button>
                            <button type="button" className="icon-btn" title="Gabungkan ke nama lain" aria-label={"Gabungkan " + m.name} onClick={() => setMerging(m)}><Icon name="layers" size={16} /></button>
                            <button type="button" className="icon-btn danger" disabled={m.activityCount > 0}
                              title={m.activityCount > 0 ? `Masih terlibat di ${m.activityCount} kegiatan. Gabungkan ke nama lain untuk menghapusnya.` : "Hapus"}
                              aria-label={"Hapus " + m.name} onClick={() => remove(m)}><Icon name="trash" size={16} /></button>
                          </div>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <AddMembersSheet open={adding} onClose={() => setAdding(false)} members={members} positions={positions}
        defaultPosition={position === ALL ? positions[0] : position} />
      <MergeSheet member={merging} members={members} onClose={() => setMerging(null)} />
      <Sheet open={!!usage} onClose={() => setUsage(null)} title={usage?.name}
        sub={usage && `${usage.position} · terlibat di ${fmtNum(usedIn(usage).length)} kegiatan${program === ALL ? "" : " " + programLabel(program)}`}>
        {usage && (
          <table className="mini-tbl">
            <thead><tr><th>Kegiatan</th><th>Program</th><th>Tanggal</th></tr></thead>
            <tbody>{usedIn(usage).map((a) => (
              <tr key={a.id}><td>{a.name}</td><td>{programLabel(a.program)}</td><td>{a.date ? fmtDate(a.date) : <span className="muted">–</span>}</td></tr>
            ))}</tbody>
          </table>
        )}
      </Sheet>
    </section>
    </>
  );
}

function AddMembersSheet({ open, onClose, members, positions, defaultPosition }) {
  const [posSel, setPosSel] = useState(defaultPosition);
  const [posCustom, setPosCustom] = useState("");
  const [text, setText] = useState("");
  const [affiliation, setAffiliation] = useState("");
  const [unitCustom, setUnitCustom] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const position = posSel === LAINNYA ? posCustom.trim() : posSel;
  const unit = affiliation === LAINNYA ? unitCustom.trim() : affiliation;
  const count = splitPeople(text).length;

  useEffect(() => {
    if (open) { setPosSel(defaultPosition); setPosCustom(""); setText(""); setAffiliation(""); setUnitCustom(""); setErr(""); }
  }, [open]);

  async function save() {
    if (!position) return setErr("Ketik nama peran.");
    if (!count) return setErr("Isi minimal satu nama.");
    if (affiliation === LAINNYA && !unit) return setErr("Ketik nama unit, atau pilih \"– belum diisi –\".");
    setBusy(true); setErr("");
    try {
      const out = await addNames(position, text, members.filter((m) => sdmKey(m.position) === sdmKey(position)), unit);
      const fresh = out.filter((m) => m.isNew).length;
      toast(fresh === out.length ? `${fresh} nama ditambahkan ke ${position}.` : `${fresh} nama ditambahkan; ${out.length - fresh} sudah ada di ${position}.`);
      refreshMembers();
      onClose();
    } catch (e) {
      setErr(errorText(e));
    } finally { setBusy(false); }
  }

  return (
    <Sheet open={open} onClose={onClose} title="Tambah nama SDM" sub="Nama yang sama (beda huruf besar/kecil, spasi, atau tanda baca) tidak akan dibuat dua kali."
      footer={(
        <>
          {err && <div className="foot-err" role="alert"><Icon name="alert" size={16} />{err}</div>}
          <span className="grow" />
          <button type="button" className="btn" onClick={onClose} disabled={busy}>Batal</button>
          <button type="button" className="btn btn-primary" onClick={save} disabled={busy}>{busy && <Spinner />}Simpan{count > 1 ? ` ${count} nama` : ""}</button>
        </>
      )}>
      <form className="form" onSubmit={(e) => { e.preventDefault(); save(); }}>
        <div className="form-grid">
          <label className="field"><span className="field-lab">Peran</span>
            <select value={posSel} onChange={(e) => setPosSel(e.target.value)}>
              {positions.map((p) => <option key={p} value={p}>{p}</option>)}
              <option value={LAINNYA}>Lainnya…</option>
            </select>
          </label>
          {posSel === LAINNYA && (
            <label className="field"><span className="field-lab">Nama peran</span>
              <input placeholder="mis. Pamong" value={posCustom} onChange={(e) => setPosCustom(e.target.value)} />
            </label>
          )}
          <label className="field"><span className="field-lab">Unit <span className="muted">(untuk semua nama di bawah; boleh dikosongkan)</span></span>
            <select value={affiliation} onChange={(e) => setAffiliation(e.target.value)}>
              <option value="">– belum diisi –</option>
              {unitsOf(members).map((u) => <option key={u} value={u}>{u}</option>)}
              <option value={LAINNYA}>Lainnya (ketik manual)…</option>
            </select>
          </label>
          {affiliation === LAINNYA && (
            <label className="field"><span className="field-lab">Nama unit</span>
              <input placeholder="mis. Direktorat Kemahasiswaan" maxLength={100} value={unitCustom} onChange={(e) => setUnitCustom(e.target.value)} />
            </label>
          )}
        </div>
        <label className="field">
          <span className="field-lab">Nama <span className="muted">({count} nama · pisahkan dengan Enter atau koma)</span></span>
          <textarea rows={6} placeholder={"PT Freeport Indonesia\nPT Wardah"} value={text} onChange={(e) => setText(e.target.value)} />
        </label>
      </form>
    </Sheet>
  );
}

function MergeSheet({ member, members, onClose }) {
  const [target, setTarget] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const options = member ? members.filter((m) => m.id !== member.id && sdmKey(m.position) === sdmKey(member.position)).sort(byLabel((m) => m.name)) : [];
  const targetMember = options.find((m) => m.id === target);

  useEffect(() => { setTarget(""); setErr(""); }, [member]);

  async function save() {
    if (!targetMember) return setErr("Pilih nama tujuan.");
    setBusy(true); setErr("");
    try {
      await api(`/human-resources/member/${member.id}/merge`, { method: "POST", body: { targetMemberId: targetMember.id } });
      toast(`"${member.name}" digabung ke "${targetMember.name}".`);
      refreshMembers();
      onClose();
    } catch (e) {
      setErr(errorText(e));
    } finally { setBusy(false); }
  }

  return (
    <Sheet open={!!member} onClose={onClose} title="Gabungkan nama" sub={member ? `${member.position}: ${member.name}` : ""}
      footer={(
        <>
          {err && <div className="foot-err" role="alert"><Icon name="alert" size={16} />{err}</div>}
          <span className="grow" />
          <button type="button" className="btn" onClick={onClose} disabled={busy}>Batal</button>
          <button type="button" className="btn btn-primary" onClick={save} disabled={busy || !targetMember}>{busy && <Spinner />}Gabungkan</button>
        </>
      )}>
      {member && (
        <div className="form">
          <p className="hint">
            Pakai ini untuk nama ganda atau salah ketik. "{member.name}" akan dihapus, dan
            {member.activityCount ? ` ${member.activityCount} kegiatan yang memakainya` : " kegiatan yang memakainya"} akan beralih ke nama tujuan.
          </p>
          <label className="field"><span className="field-lab">Gabungkan ke</span>
            <select value={target} onChange={(e) => setTarget(e.target.value)}>
              <option value="">– Pilih nama {member.position} –</option>
              {options.map((m) => <option key={m.id} value={m.id}>{m.name}{m.activityCount ? ` (${m.activityCount} kegiatan)` : ""}</option>)}
            </select>
          </label>
        </div>
      )}
    </Sheet>
  );
}

// Impor Excel SDM: file dicek dulu (dryRun) dan perubahannya ditampilkan; baru disimpan setelah "Terapkan".
function SheetImportButton() {
  const ref = useRef(null);
  const [busy, setBusy] = useState(false);
  const [check, setCheck] = useState(null);   // { file, data }
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState("");

  const pick = async (file) => {
    setBusy(true);
    try {
      const out = await upload("/human-resources/members/import", file, "file", { dryRun: "true" });
      setErr("");
      setCheck({ file, data: out.data });
    } catch (e) { toast(errorText(e), "err"); }
    finally { setBusy(false); if (ref.current) ref.current.value = ""; }
  };

  const apply = async () => {
    setSaving(true); setErr("");
    try {
      const out = await upload("/human-resources/members/import", check.file, "file", { dryRun: "false" });
      if (!out.data?.applied) {   // data berubah sejak dicek: tampilkan hasil cek terbaru
        setCheck({ ...check, data: out.data });
        setErr("Data berubah sejak file dicek. Periksa lagi daftar di bawah.");
        return;
      }
      toast(`${fmtNum(out.data.changes.length)} perubahan SDM disimpan.`);
      refreshMembers();
      setCheck(null);
    } catch (e) { setErr(errorText(e)); }
    finally { setSaving(false); }
  };

  return (
    <>
      <button type="button" className="btn" onClick={() => ref.current?.click()} disabled={busy}
        title="Unggah file hasil Ekspor Excel yang sudah dirapikan; perubahan ditampilkan dulu sebelum disimpan">
        {busy ? <Spinner /> : <Icon name="upload" size={16} />}<span className="btn-txt">{busy ? "Memeriksa…" : "Impor Excel"}</span>
      </button>
      <input ref={ref} type="file" accept=".xlsx,.xls,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" hidden
        onChange={(e) => e.target.files[0] && pick(e.target.files[0])} />
      <ImportPreviewSheet check={check} saving={saving} err={err} onApply={apply} onClose={() => !saving && setCheck(null)} />
    </>
  );
}

const CHANGE = {
  add: ["Tambah", "ok"],
  rename: ["Ubah nama", ""],
  unit: ["Unit", ""],
  alias: ["Ejaan lain", "idle"],
  merge: ["Gabung", "warn"],
  role: ["Pindah peran", "warn"],
  delete: ["Hapus", "crit"],
};
const SHOW = 300;

function changeDetail(c) {
  const dash = (v) => v || "–";
  switch (c.type) {
    case "add": return [c.position, c.to].filter(Boolean).join(" · ");
    case "rename": return <>{c.from} <span className="muted">→</span> <b>{c.to}</b></>;
    case "unit": return <>{dash(c.from)} <span className="muted">→</span> <b>{dash(c.to)}</b></>;
    case "alias": return c.to ? c.to : <span className="muted">dikosongkan</span>;
    case "merge": return <>ke <b>{c.to}</b>{c.from && <span className="muted"> · {c.from} pindah</span>}</>;
    case "delete": return <span className="muted">belum dipakai di kegiatan</span>;
    case "role": return <>{c.from} <span className="muted">→</span> <b>{c.to}</b></>;
    default: return "";
  }
}

function ImportPreviewSheet({ check, saving, err, onApply, onClose }) {
  const d = check?.data;
  const changes = d?.changes || [];
  const errors = d?.errors || [];
  const warnings = d?.warnings || [];
  const s = d?.summary || {};
  const counts = [
    [s.added, "nama baru"], [s.renamed, "ganti nama"], [s.unitChanged, "unit diubah"],
    [s.aliasChanged, "ejaan lain diubah"], [s.merged, "digabung"], [s.deleted, "dihapus"],
    [s.roleChanged, "pindah peran"],
  ].filter(([n]) => n > 0);
  const issues = (list, tone) => list.length > 0 && (
    <ul className={"dup-list sdm-issues " + tone}>
      {list.map((x, i) => <li key={i}><b>{x.row ? `Baris ${x.row}` : "File"}</b><small>{x.message}</small></li>)}
    </ul>
  );

  return (
    <Sheet open={!!check} onClose={onClose} wide title="Pratinjau impor SDM"
      sub={check && `${check.file.name} · ${fmtNum(d?.rowCount || 0)} baris dibaca`}
      footer={(
        <>
          {err && <div className="foot-err" role="alert"><Icon name="alert" size={16} />{err}</div>}
          <span className="grow" />
          <button type="button" className="btn" onClick={onClose} disabled={saving}>{changes.length && !errors.length ? "Batal" : "Tutup"}</button>
          {changes.length > 0 && (
            <button type="button" className="btn btn-primary" onClick={onApply} disabled={saving || errors.length > 0}
              title={errors.length ? "Perbaiki dulu baris yang bermasalah di Excel, lalu impor ulang" : undefined}>
              {saving && <Spinner />}Terapkan {fmtNum(changes.length)} perubahan
            </button>
          )}
        </>
      )}>
      {d && (
        <div className="form">
          {errors.length > 0 ? (
            <div className="note err"><Icon name="alert" size={18} />
              {fmtNum(errors.length)} baris perlu diperbaiki di Excel. Belum ada yang disimpan; impor ulang setelah diperbaiki.</div>
          ) : changes.length === 0 ? (
            <div className="note ok"><Icon name="check" size={18} />Tidak ada perubahan: isi file sama dengan data di dashboard.</div>
          ) : (
            <div className="note"><Icon name="info" size={18} />
              Belum ada yang disimpan. Periksa daftar di bawah, lalu klik Terapkan. Nama yang tidak ada di file tidak diubah.</div>
          )}
          {counts.length > 0 && (
            <div className="sdm-counts">{counts.map(([n, t]) => <span key={t} className="pill idle">{fmtNum(n)} {t}</span>)}</div>
          )}
          {errors.length > 0 && <><h4 className="sdm-sec">Perlu diperbaiki</h4>{issues(errors, "err")}</>}
          {warnings.length > 0 && <><h4 className="sdm-sec">Catatan</h4>{issues(warnings, "warn")}</>}
          {changes.length > 0 && (
            <>
              <h4 className="sdm-sec">Perubahan</h4>
              <table className="mini-tbl">
                <thead><tr><th>Baris</th><th>Jenis</th><th>Nama</th><th>Rincian</th></tr></thead>
                <tbody>{changes.slice(0, SHOW).map((c, i) => (
                  <tr key={i}>
                    <td className="muted">{c.row}</td>
                    <td><span className={"pill " + CHANGE[c.type][1]}>{CHANGE[c.type][0]}</span></td>
                    <td>{c.name}<div className="muted small">{c.type !== "add" && c.position}</div></td>
                    <td>{changeDetail(c)}</td>
                  </tr>
                ))}</tbody>
              </table>
              {changes.length > SHOW && <p className="muted small">dan {fmtNum(changes.length - SHOW)} perubahan lainnya.</p>}
            </>
          )}
        </div>
      )}
    </Sheet>
  );
}

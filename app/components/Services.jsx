// Pengaturan Akun > Layanan (khusus Administrator): software yang dipakai dashboard, pemakaian kuotanya, dan jadwal bayarnya.
// Pemakaian Neon, Groq, dan penyimpanan berkas serta keadaan web di Vercel dibaca otomatis; paket, biaya, dan tanggal bayar diisi di sini.
import { useEffect, useState } from "react";
import { api, errorText } from "../lib/api.js";
import { daysFromToday, fmtDate, fmtDateTime, fmtRupiah, toDateInput } from "../lib/format.js";
import { invalidate, useApi } from "../stores/data.js";
import { confirmAction, toast } from "./feedback.jsx";
import { Icon } from "./Icon.jsx";
import { Bar, EmptyState, ErrorNote, Kpi, SelectField, Sheet, SkeletonCard, Spinner, usePending } from "./ui.jsx";

const CYCLES = [["free", "Gratis"], ["monthly", "Per bulan"], ["yearly", "Per tahun"]];
const CURRENCIES = [["USD", "US$ (dolar)"], ["IDR", "Rp (rupiah)"]];
const METRICS = { compute: ["Jam pemakaian", "jam"], storage: ["Penyimpanan", "GB"], transfer: ["Transfer data", "GB"], requests: ["Permintaan AI hari ini", "permintaan"],
  memory: ["Memori server", "GB-jam"], invocations: ["Panggilan server", "kali"], webRequests: ["Permintaan web", "kali"] };
// keadaan bagian Claude menurut status.claude.com
const HEALTH = { operational: "Normal", degraded_performance: "Melambat", partial_outage: "Gangguan sebagian", major_outage: "Gangguan", under_maintenance: "Pemeliharaan" };
const DEPLOYMENTS = { web: "Versi web terakhir", server: "Versi server terakhir" };
const DEPLOY_STATE = { READY: "Berhasil", ERROR: "Gagal", CANCELED: "Dibatalkan", BLOCKED: "Tertahan" };
const WARN_DAYS = 7, WARN_PCT = 80, CRIT_PCT = 95;
const RANK = { crit: 3, warn: 2, idle: 1, ok: 0 };
const EMPTY = { name: "", purpose: "", plan: "", cycle: "monthly", cost: "", currency: "USD", dueDate: "", pic: "", url: "", note: "" };

const num = (n) => Number(n).toLocaleString("id-ID", { maximumFractionDigits: 2 });
// ukuran kecil ditulis dalam MB
const amountText = (n, unit) => (unit === "GB" && n < 0.1 ? `${num(Math.round(n * 1000))} MB` : `${num(n)} ${unit}`);
const money = (amount, currency) => (currency === "IDR" ? fmtRupiah(amount) : "US$ " + num(amount));
const usedPct = (m) => (m.limit ? Math.floor((m.used / m.limit) * 100) : 0);
const pctTone = (p) => (p >= CRIT_PCT ? "crit" : p >= WARN_PCT ? "warn" : "");
const paid = (s) => s.cycle !== "free";
const onUsage = (auto) => auto?.estimatedCost != null;   // paket berbayar sesuai pemakaian
const daysText = (d) => (d < 0 ? `Lewat ${-d} hari` : d === 0 ? "Jatuh tempo hari ini" : `${d} hari lagi`);
const refresh = () => invalidate("/services");

// keadaan satu layanan: [tone, teks]; yang paling gawat ditampilkan
function serviceState(s, monitoring) {
  const states = [];
  const auto = s.provider && monitoring[s.provider];
  if (auto?.status === "off") states.push(["idle", "Belum tersambung"]);
  if (auto?.status === "error") states.push(["warn", "Tidak terbaca"]);
  if (auto?.metrics?.length) {
    const top = Math.max(...auto.metrics.map(usedPct));
    if (top >= 100) states.push(["crit", "Kuota habis"]);
    else if (top >= WARN_PCT) states.push([pctTone(top), "Kuota hampir habis"]);
  }
  if (auto?.components?.some((c) => c.status !== "operational")) states.push(["warn", "Layanan terganggu"]);
  if (auto?.site && !auto.site.ok) states.push(["crit", "Web tidak bisa dibuka"]);
  if (auto?.deployments?.some((d) => d.state === "ERROR")) states.push(["warn", "Versi terakhir gagal"]);
  if (paid(s)) {
    if (!s.dueDate) states.push(["idle", "Tanggal bayar belum diisi"]);
    else {
      const d = daysFromToday(s.dueDate);
      if (d <= WARN_DAYS) states.push([d <= 1 ? "crit" : "warn", daysText(d)]);
    }
  }
  if (!auto && !paid(s)) states.push(["idle", "Tidak dipantau"]);   // gratis dan tanpa data otomatis
  return states.sort((a, b) => RANK[b[0]] - RANK[a[0]])[0] || ["ok", "Aman"];
}

// masa langganan yang sudah berjalan: { left, total } hari; total = panjang satu bulan/tahun sebelum jatuh tempo
function billingPeriod(s) {
  if (!paid(s) || !s.dueDate) return null;
  const left = daysFromToday(s.dueDate);
  const end = new Date(s.dueDate), start = new Date(s.dueDate);
  if (s.cycle === "yearly") start.setUTCFullYear(start.getUTCFullYear() - 1);
  else { start.setUTCDate(1); start.setUTCMonth(start.getUTCMonth() - 1); start.setUTCDate(Math.min(end.getUTCDate(), new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 0)).getUTCDate())); }
  const total = Math.round((end - start) / 864e5);
  return left >= 0 && left <= total ? { left, total } : null;
}

// biaya sebulan per mata uang; langganan tahunan dibagi 12
function monthlyCost(services, monitoring) {
  const sum = {};
  const add = (currency, value) => { sum[currency] = (sum[currency] || 0) + value; };
  for (const s of services) {
    if (onUsage(monitoring[s.provider])) add("USD", monitoring[s.provider].estimatedCost);
    else if (paid(s) && s.cost) add(s.currency, s.cost / (s.cycle === "yearly" ? 12 : 1));
  }
  return Object.entries(sum).map(([c, v]) => money(v, c)).join(" + ");
}

export function ServicesPanel() {
  const { data, error, loading, reload } = useApi("/services");
  const busy = usePending(loading && !!data);
  const [form, setForm] = useState(null);   // { service } | { service: null }
  const [pay, setPay] = useState(null);     // layanan yang sedang dicatat pembayarannya
  const [busyId, setBusyId] = useState(null);
  const d = data?.data;

  async function remove(s) {
    const ok = await confirmAction({ title: "Hapus layanan ini?", danger: true, confirmText: "Hapus",
      body: `"${s.name}" beserta riwayat pembayarannya akan dihapus dari daftar ini. Langganan di situs aslinya tidak ikut berhenti.` });
    if (!ok) return;
    setBusyId(s.id);
    try {
      await api("/services/" + s.id, { method: "DELETE" });
      toast(`"${s.name}" dihapus.`);
      refresh();
    } catch (e) {
      toast(errorText(e), "err");
    } finally { setBusyId(null); }
  }

  if (!d) return loading ? <div className="grid g-2"><SkeletonCard /><SkeletonCard /></div> : <ErrorNote error={error} onRetry={() => reload()} />;

  const states = new Map(d.services.map((s) => [s.id, serviceState(s, d.monitoring)]));
  const alerts = d.services.filter((s) => RANK[states.get(s.id)[0]] >= RANK.warn);
  const next = d.services.filter((s) => paid(s) && s.dueDate).sort((a, b) => a.dueDate.localeCompare(b.dueDate))[0];
  const watched = [d.monitoring.vercel?.usage === "ok" && "kuota Vercel", d.monitoring.neon && !onUsage(d.monitoring.neon) && "kuota Neon", "penyimpanan berkas"].filter(Boolean);
  const usage = d.services.filter((s) => onUsage(d.monitoring[s.provider])).map((s) => s.name);
  const paidCount = d.services.filter((s) => paid(s) || usage.includes(s.name)).length;

  return (
    <>
      <ErrorNote error={error} onRetry={() => reload()} />
      <div className="kpi-row svc-kpis">
        <Kpi label="Perlu perhatian" icon="alert" value={alerts.length ? `${alerts.length} layanan` : "Tidak ada"} tone={alerts.length ? "t-neg" : "t-done"}
          hint={alerts.length ? alerts.map((s) => s.name).join(", ") : "Semua layanan yang terpantau aman"} />
        <Kpi label="Pembayaran terdekat" icon="calendar" value={next ? fmtDate(next.dueDate) : "–"}
          hint={next ? `${next.name}, ${daysText(daysFromToday(next.dueDate)).toLowerCase()}` : "Belum ada tanggal bayar yang diisi"} />
        <Kpi label="Biaya per bulan" icon="wallet" value={monthlyCost(d.services, d.monitoring) || "–"}
          hint={`${paidCount} berbayar, ${d.services.length - paidCount} gratis${usage.length ? `. ${usage.join(", ")} dihitung dari perkiraan pemakaian` : ""}`} />
      </div>

      <section className="card">
        <div className="card-head">
          <div><h2 className="card-title">Layanan yang dipakai dashboard</h2>
            <div className="card-sub">{d.remindersActive
              ? `Administrator menerima email 7 hari dan 1 hari sebelum jatuh tempo, serta saat ${watched.join(", ").replace(/, (?=[^,]*$)/, " atau ")} mencapai 80% dan 95%.`
              : "Pengingat email belum aktif: CRON_SECRET belum diisi di Vercel."}</div></div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button type="button" className="btn btn-sm" onClick={() => reload()} disabled={loading}>{loading ? <Spinner /> : <Icon name="refresh" size={15} />}Muat ulang</button>
            <button type="button" className="btn btn-sm btn-primary" onClick={() => setForm({ service: null })}><Icon name="plus" size={15} />Tambah layanan</button>
          </div>
        </div>
        {d.services.length === 0 ? <EmptyState title="Belum ada layanan">Tambahkan layanan yang dipakai dashboard agar jadwal bayarnya terpantau.</EmptyState> : (
          <div className={"svc-grid" + busy} aria-busy={loading}>
            {d.services.map((s) => (
              <ServiceCard key={s.id} s={s} state={states.get(s.id)} auto={s.provider && d.monitoring[s.provider]} busy={busyId === s.id}
                onEdit={() => setForm({ service: s })} onPay={() => setPay(s)} onRemove={() => remove(s)} />
            ))}
          </div>
        )}
      </section>

      <Payments list={d.payments} />
      <ServiceSheet form={form} onClose={() => setForm(null)} />
      <PaySheet service={pay} onClose={() => setPay(null)} />
    </>
  );
}

function ServiceCard({ s, state: [tone, label], auto, busy, onEdit, onPay, onRemove }) {
  const period = billingPeriod(s);
  const cycle = CYCLES.find(([v]) => v === s.cycle)?.[1].toLowerCase();
  return (
    <article className={"svc" + (busy ? " busy" : "")}>
      <div className="svc-head">
        <div><h3>{s.name}</h3><div className="card-sub">{[s.purpose, (auto?.plan || s.plan) && `paket ${auto?.plan || s.plan}`].filter(Boolean).join(", ") || "–"}</div></div>
        <span className={"pill " + tone}>{label}</span>
      </div>
      {auto?.status === "ok" && auto.metrics?.filter((m) => METRICS[m.key]).map((m) => {
        const [name, unit] = METRICS[m.key];
        return (
          <div className="svc-metric" key={m.key}>
            <div><span>{name}</span><b>{m.limit ? `${amountText(m.used, unit).replace(` ${unit}`, "")} dari ${num(m.limit)} ${unit}` : amountText(m.used, unit)}</b></div>
            {m.limit && <Bar value={usedPct(m)} tone={pctTone(usedPct(m))} />}
          </div>
        );
      })}
      {period && (
        <div className="svc-metric">
          <div><span>Sisa masa langganan</span><b>{period.left} dari {period.total} hari</b></div>
          <Bar value={(period.left / period.total) * 100} tone={period.left <= 1 ? "crit" : period.left <= WARN_DAYS ? "warn" : "ok"} />
        </div>
      )}
      <dl className="svc-facts">
        {auto?.measuredAt && <div><dt>Terakhir terbaca</dt><dd>{fmtDateTime(auto.measuredAt)}</dd></div>}
        {auto?.files != null && <div><dt>Berkas tersimpan</dt><dd>{num(auto.files)} berkas</dd></div>}
        {auto?.host && <div><dt>Tempat penyimpanan</dt><dd>{auto.host}</dd></div>}
        {auto?.components !== undefined && !auto.components?.length && <div><dt>Status layanan</dt><dd>Tidak terbaca</dd></div>}
        {auto?.components?.map((c) => <div key={c.name}><dt>Status {c.name}</dt><dd>{HEALTH[c.status] || c.status}</dd></div>)}
        {auto?.site && <div><dt>Web dashboard</dt><dd>{auto.site.ok ? `Bisa dibuka (${num(auto.site.ms / 1000)} detik)` : "Tidak bisa dibuka"}</dd></div>}
        {auto?.site && <div><dt>Server dashboard</dt><dd>Berjalan</dd></div>}
        {auto?.resetsAt && <div><dt>{onUsage(auto) ? "Periode tagihan berakhir" : "Kuota pulih"}</dt><dd>{fmtDate(auto.resetsAt)}</dd></div>}
        {auto?.deployments?.map((x) => (
          <div key={x.key}><dt>{DEPLOYMENTS[x.key]}</dt><dd>{x.state ? `${DEPLOY_STATE[x.state] || "Sedang diproses"}, ${fmtDateTime(x.createdAt)}` : "–"}</dd></div>
        ))}
        {paid(s) && <div><dt>{s.autoRenewed ? "Diperpanjang otomatis" : "Jatuh tempo"}</dt><dd>{s.dueDate ? `${fmtDate(s.dueDate)} (${daysText(daysFromToday(s.dueDate)).toLowerCase()})` : "Belum diisi"}</dd></div>}
        <div><dt>Biaya</dt><dd>{onUsage(auto) ? `Sesuai pemakaian, sekitar ${money(auto.estimatedCost, "USD")} periode ini` : !paid(s) ? "Gratis" : s.cost ? `${money(s.cost, s.currency)} ${cycle}` : "Belum diisi"}</dd></div>
        <div><dt>Penanggung jawab</dt><dd>{s.pic || "Belum diisi"}</dd></div>
      </dl>
      {s.note && <p className="svc-note">{s.note}</p>}
      {auto?.site && <p className="hint">{auto.usage === "ok" ? "Pemakaian 30 hari terakhir. Waktu CPU (batas 4 jam) tidak bisa dibaca otomatis, cek di situs Vercel, menu Usage." : auto.usage === "error" ? "Pemakaian gagal dibaca. Kunci aksesnya mungkin kedaluwarsa. Cek di situs Vercel, menu Usage." : "Pemakaian belum terbaca karena kunci akses Vercel belum dipasang."}</p>}
      {s.autoRenewed && <p className="hint">{paid(s) && !s.dueDate ? "Isi paket, biaya, dan tanggal perpanjangan sekali saja lewat tombol pensil. " : ""}Tanggalnya maju sendiri setiap {s.cycle === "yearly" ? "tahun" : "bulan"}. Sisa kuota hanya bisa dilihat di Claude, menu Settings, Usage.</p>}
      {!s.provider && <p className="hint">{paid(s) && !s.dueDate ? "Isi paket, biaya, dan jatuh tempo lewat tombol pensil. " : ""}{s.name} tidak terhubung otomatis, jadi datanya diisi manual.</p>}
      {auto?.status === "off" && <p className="hint">Data otomatis belum terbaca karena kunci aksesnya belum dipasang di Vercel.</p>}
      {auto?.status === "error" && <p className="hint err">{s.name} tidak bisa dihubungi atau kunci aksesnya ditolak. Cek langsung di situsnya.</p>}
      <div className="svc-foot">
        {s.url && <a className="btn btn-sm" href={s.url} target="_blank" rel="noreferrer"><Icon name="external" size={15} />Buka situs</a>}
        {paid(s) && s.dueDate && !s.autoRenewed && <button type="button" className="btn btn-sm" onClick={onPay}><Icon name="check" size={15} />Sudah dibayar</button>}
        <span className="grow" />
        <button type="button" className="icon-btn" title="Ubah" aria-label={"Ubah " + s.name} onClick={onEdit}><Icon name="pencil" size={16} /></button>
        {(!s.provider || s.autoRenewed) && <button type="button" className="icon-btn danger" title="Hapus" aria-label={"Hapus " + s.name} onClick={onRemove}><Icon name="trash" size={16} /></button>}
      </div>
    </article>
  );
}

function Payments({ list }) {
  return (
    <section className="card">
      <div className="card-head"><div><h2 className="card-title">Riwayat pembayaran</h2>
        <div className="card-sub">Terisi saat tombol Sudah dibayar dipakai. Menampilkan 20 pembayaran terbaru.</div></div></div>
      {list.length === 0 ? <p className="hint">Belum ada pembayaran yang dicatat.</p> : (
        <div className="tbl-scroll">
          <table className="tbl">
            <thead><tr><th>Tanggal</th><th>Layanan</th><th className="num">Jumlah</th><th>Dicatat oleh</th></tr></thead>
            <tbody>
              {list.map((p) => (
                <tr key={p.id}><td>{fmtDate(p.paidAt)}</td><td><b>{p.serviceName}</b></td><td className="num">{p.amount === null ? "–" : money(p.amount, p.currency)}</td><td>{p.userName}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

const Foot = ({ err, busy, onClose, onSave, label = "Simpan" }) => (
  <>
    {err && <div className="foot-err" role="alert"><Icon name="alert" size={16} />{err}</div>}
    <span className="grow" />
    <button type="button" className="btn" onClick={onClose} disabled={busy}>Batal</button>
    <button type="button" className="btn btn-primary" onClick={onSave} disabled={busy}>{busy && <Spinner />}{label}</button>
  </>
);

function ServiceSheet({ form, onClose }) {
  const service = form?.service;
  const [f, setF] = useState(EMPTY);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  useEffect(() => {
    if (form) { setF(Object.fromEntries(Object.keys(EMPTY).map((k) => [k, service?.[k] ?? EMPTY[k]]))); setErr(""); }
  }, [form]);

  const set = (k) => (v) => { setF((cur) => ({ ...cur, [k]: v })); setErr(""); };
  const input = (k) => ({ value: f[k], onChange: (e) => set(k)(e.target.value) });
  const isPaid = f.cycle !== "free";

  async function save() {
    const url = f.url.trim();
    if (!f.name.trim()) return setErr("Nama layanan wajib diisi.");
    if (isPaid && f.cost !== "" && !(Number(f.cost) >= 0)) return setErr("Biaya harus berupa angka.");
    if (url && !/^https:\/\/[^\s/]+\.[^\s]+$/i.test(url)) return setErr("Alamat situs harus diawali https://");
    setBusy(true); setErr("");
    try {
      const body = { ...f, url: url || null, cost: isPaid && f.cost !== "" ? Number(f.cost) : null, dueDate: isPaid && f.dueDate ? f.dueDate : null };
      if (service) await api("/services/" + service.id, { method: "PUT", body });
      else await api("/services", { method: "POST", body });
      toast(service ? "Perubahan layanan disimpan." : `"${f.name.trim()}" ditambahkan.`);
      refresh();
      onClose();
    } catch (e) {
      setErr(errorText(e));
    } finally { setBusy(false); }
  }

  return (
    <Sheet open={!!form} onClose={onClose} title={service ? "Ubah " + service.name : "Tambah layanan"}
      sub="Jangan tulis password, kunci akses, atau nomor kartu di sini."
      footer={<Foot err={err} busy={busy} onClose={onClose} onSave={save} />}>
      <form className="form" onSubmit={(e) => { e.preventDefault(); save(); }}>
        <label className="field"><span className="field-lab">Nama layanan</span><input type="text" autoFocus maxLength={100} placeholder="mis. Claude" {...input("name")} /></label>
        <label className="field"><span className="field-lab">Dipakai untuk</span><input type="text" maxLength={255} placeholder="mis. Pengembangan dashboard" {...input("purpose")} /></label>
        <div className="form-grid">
          <label className="field"><span className="field-lab">Paket</span><input type="text" maxLength={100} placeholder="mis. Pro" {...input("plan")} /></label>
          <SelectField label="Pembayaran" value={f.cycle} options={CYCLES} onChange={set("cycle")} />
          {isPaid && (
            <>
              <label className="field"><span className="field-lab">Biaya {f.cycle === "yearly" ? "per tahun" : "per bulan"}</span><input type="number" min="0" step="any" inputMode="decimal" placeholder="mis. 20" {...input("cost")} /></label>
              <SelectField label="Mata uang" value={f.currency} options={CURRENCIES} onChange={set("currency")} />
              <label className="field"><span className="field-lab">Jatuh tempo berikutnya</span><input type="date" {...input("dueDate")} /></label>
            </>
          )}
          <label className="field"><span className="field-lab">Penanggung jawab</span><input type="text" maxLength={255} placeholder="Nama yang membayar" {...input("pic")} /></label>
        </div>
        <label className="field"><span className="field-lab">Alamat situs</span><input type="url" maxLength={2000} placeholder="https://" {...input("url")} /></label>
        <label className="field"><span className="field-lab">Catatan</span><textarea rows={3} maxLength={2000} placeholder="mis. cara upgrade atau kontak yang bisa dihubungi" {...input("note")} /></label>
      </form>
    </Sheet>
  );
}

function PaySheet({ service, onClose }) {
  const [paidAt, setPaidAt] = useState("");
  const [amount, setAmount] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  useEffect(() => {
    if (service) { setPaidAt(toDateInput(new Date())); setAmount(service.cost ?? ""); setErr(""); }
  }, [service]);

  async function save() {
    if (!paidAt) return setErr("Tanggal bayar wajib diisi.");
    if (amount !== "" && !(Number(amount) >= 0)) return setErr("Jumlah harus berupa angka.");
    setBusy(true); setErr("");
    try {
      const { data } = await api(`/services/${service.id}/payments`, { method: "POST", body: { paidAt, amount: amount === "" ? null : Number(amount) } });
      toast(`Pembayaran ${service.name} dicatat. Jatuh tempo berikutnya ${fmtDate(data.dueDate)}.`);
      refresh();
      onClose();
    } catch (e) {
      setErr(errorText(e));
      if (e.status === 409) refresh();
    } finally { setBusy(false); }
  }

  return (
    <Sheet open={!!service} onClose={onClose} title={service ? `Catat pembayaran ${service.name}` : ""}
      sub={service && `Ini hanya catatan, bukan pembayaran. Jatuh tempo ${fmtDate(service.dueDate)} akan maju satu ${service.cycle === "yearly" ? "tahun" : "bulan"}.`}
      footer={<Foot err={err} busy={busy} onClose={onClose} onSave={save} label="Catat" />}>
      <form className="form" onSubmit={(e) => { e.preventDefault(); save(); }}>
        <div className="form-grid">
          <label className="field"><span className="field-lab">Tanggal bayar</span><input type="date" value={paidAt} onChange={(e) => { setPaidAt(e.target.value); setErr(""); }} /></label>
          <label className="field"><span className="field-lab">Jumlah ({service?.currency === "IDR" ? "Rp" : "US$"})</span><input type="number" min="0" step="any" inputMode="decimal" value={amount} onChange={(e) => { setAmount(e.target.value); setErr(""); }} /></label>
        </div>
      </form>
    </Sheet>
  );
}

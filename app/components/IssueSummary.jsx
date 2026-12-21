import { useEffect, useMemo, useState } from "react";
import { api, errorText } from "../lib/api.js";
import { fmtDate, fmtNum } from "../lib/format.js";
import { toast } from "./feedback.jsx";
import { Icon } from "./Icon.jsx";
import { LevelBadge, Sheet, Spinner } from "./ui.jsx";

const LEVELS = [["high", "Tinggi"], ["medium", "Sedang"], ["low", "Rendah"]];
// berapa kali bertanya lagi selama ringkasan program lain masih dibuat AI
const MAX_POLLS = 20;

// Ringkasan isu per program untuk isu yang sedang tampil (ikut filter dashboard).
// Angka, pihak, dan isu yang belum ditangani dihitung dari data; hanya kalimat ringkasannya ditulis AI.
// Ringkasan disimpan di server per isi isu, jadi AI hanya dipanggil lagi kalau isunya berubah.
export function IssueSummaries({ items, onOpenIssue }) {
  const ids = useMemo(() => items.map((i) => i.id), [items]);
  const key = ids.join(",");
  const [state, setState] = useState({ key: "", data: null, error: null });
  const [open, setOpen] = useState(null); // program yang dibuka
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!ids.length) return undefined;
    let alive = true;
    let timer;
    let polls = 0;
    const load = async () => {
      try {
        const res = await api("/dashboard/issues/summary", { method: "POST", body: { ids } });
        if (!alive) return;
        setState({ key, data: res.data, error: null });
        if (res.data.pending > 0 && ++polls <= MAX_POLLS) {
          timer = setTimeout(load, Math.max(2, res.data.retryAfter || 0) * 1000);
        }
      } catch (e) {
        if (alive) setState({ key, data: null, error: e });
      }
    };
    load();
    return () => { alive = false; clearTimeout(timer); };
  }, [key]);

  if (!ids.length) return null;
  const data = state.key === key ? state.data : null;
  const programs = data?.programs || [];
  const shown = open && programs.find((p) => p.program === open);
  const issuesOf = (program) => items.filter((i) => i.program === program);

  async function regenerate(program) {
    setBusy(true);
    try {
      const res = await api("/dashboard/issues/summary", { method: "POST", body: { ids: issuesOf(program).map((i) => i.id), refresh: true } });
      const fresh = res.data.programs.find((p) => p.program === program);
      if (fresh) setState((s) => ({ ...s, data: { ...s.data, programs: s.data.programs.map((p) => (p.program === program ? fresh : p)) } }));
      toast(fresh?.ai ? "Ringkasan diperbarui." : "AI sedang sibuk. Coba lagi sebentar lagi.", fresh?.ai ? "ok" : "err");
    } catch (e) {
      toast(errorText(e), "err");
    } finally { setBusy(false); }
  }

  return (
    <div className="isum">
      <div className="isum-head">
        <span>Ringkasan per program</span>
        <span className="ai-tag" title="Kalimat ringkasan ditulis AI dari isu yang tercatat; angka dihitung langsung dari data">AI</span>
      </div>
      {state.error && state.key === key ? (
        <div className="isum-note">Ringkasan belum bisa dimuat. {errorText(state.error)}</div>
      ) : !data ? (
        <div className="isum-note"><Spinner size={14} /> Menyiapkan ringkasan…</div>
      ) : programs.map((p) => {
        const highOpen = p.unhandled.filter((u) => u.level === "high").length;
        return (
          <button type="button" key={p.program} className="isum-row" onClick={() => setOpen(p.program)}>
            <span className="isum-top">
              <b>{p.programLabel}</b>
              <span className="isum-n">{fmtNum(p.total)} isu</span>
              {highOpen > 0 && <span className="isum-alert"><Icon name="alert" size={13} />{highOpen} tinggi belum ditangani</span>}
            </span>
            <span className="isum-line">
              {p.ai ? p.ai.headline : !data.aiAvailable ? null : data.pending > 0 ? <span className="muted"><Spinner size={12} /> Sedang diringkas AI…</span> : <span className="muted">Ringkasan AI belum tersedia</span>}
            </span>
          </button>
        );
      })}

      <Sheet open={!!shown} onClose={() => setOpen(null)} wide
        title={shown ? `Ringkasan isu ${shown.programLabel}` : ""}
        sub={shown && <span className="detail-sub">{fmtNum(shown.total)} isu tercatat{shown.ai && <> · <span className="ai-tag">AI</span> dibuat {fmtDate(shown.ai.generatedAt)}</>}</span>}
        footer={shown && (
          <>
            <span className="isum-disclaimer">Ringkasan dibuat AI dan bisa keliru. Cek isu aslinya di bawah.</span>
            <span className="grow" />
            {data?.aiAvailable && (
              <button type="button" className="btn" onClick={() => regenerate(shown.program)} disabled={busy}>
                {busy ? <Spinner /> : <Icon name="refresh" size={15} />}Perbarui ringkasan
              </button>
            )}
          </>
        )}>
        {shown && <ProgramSummary p={shown} issues={issuesOf(shown.program)} pending={!shown.ai && data.aiAvailable && data.pending > 0}
          onOpenIssue={(id) => { const issue = items.find((i) => i.id === id); if (issue) { setOpen(null); onOpenIssue(issue); } }} />}
      </Sheet>
    </div>
  );
}

function ProgramSummary({ p, issues, pending, onOpenIssue }) {
  const maxParty = Math.max(1, ...p.parties.map((x) => x.count));
  return (
    <div className="isum-detail">
      <div className="isum-tiles">
        <div className="isum-tile"><small>Total isu</small><b>{fmtNum(p.total)}</b></div>
        {LEVELS.map(([l, label]) => <div key={l} className={"isum-tile lv-" + l}><small>{label}</small><b>{fmtNum(p.levels[l])}</b></div>)}
      </div>

      <section>
        <h3 className="isum-h">Ringkasan</h3>
        {p.ai ? <p className="isum-text">{p.ai.summary}</p>
          : <p className="isum-text muted">{pending ? "AI sedang menyusun ringkasan untuk program ini…" : "Ringkasan AI belum tersedia. Angka dan daftar di bawah tetap dari data."}</p>}
      </section>

      <div className="isum-cols">
        <section>
          <h3 className="isum-h">Pihak terkait</h3>
          {!p.parties.length ? <p className="muted">Kolom pihak belum diisi.</p> : p.parties.map((x) => (
            <div key={x.name} className="isum-party">
              <span>{x.name}</span>
              <span className="isum-bar"><span style={{ width: (x.count / maxParty) * 100 + "%" }} /></span>
              <b>{fmtNum(x.count)}</b>
            </div>
          ))}
        </section>
        <section>
          <h3 className="isum-h">Status penanganan</h3>
          <div className="isum-status ok"><Icon name="checkCircle" size={15} />{fmtNum(p.handled)} sudah ada penanganan</div>
          <div className={"isum-status" + (p.unhandled.length ? " crit" : "")}><Icon name="alert" size={15} />{fmtNum(p.unhandled.length)} belum ada penanganan</div>
        </section>
      </div>

      {p.unhandled.length > 0 && (
        <section className="isum-open">
          <h3 className="isum-h"><Icon name="alert" size={15} />Belum ada penanganan</h3>
          {p.unhandled.map((u) => (
            <button type="button" key={u.id} className="isum-open-row" onClick={() => onOpenIssue(u.id)}>
              <span className="issue-txt"><b>{u.name}</b><small>{u.activityName}{u.activityDate ? " · " + fmtDate(u.activityDate) : ""}{u.to ? " · " + u.to : ""}</small></span>
              <LevelBadge level={u.level} />
            </button>
          ))}
        </section>
      )}

      <section>
        <h3 className="isum-h">Semua isu {p.programLabel} ({fmtNum(issues.length)})</h3>
        {issues.map((i) => (
          <button type="button" key={i.id} className={"issue-row lv-" + i.level} onClick={() => onOpenIssue(i.id)}>
            <span className="issue-txt"><b>{i.name}</b><small>{i.activityName}{i.to ? " · " + i.to : ""}</small></span>
            <LevelBadge level={i.level} />
          </button>
        ))}
      </section>
    </div>
  );
}

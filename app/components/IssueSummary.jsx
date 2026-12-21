import { useEffect, useMemo, useState } from "react";
import { api, errorText } from "../lib/api.js";
import { fmtDate, fmtNum } from "../lib/format.js";
import { toast } from "./feedback.jsx";
import { Icon } from "./Icon.jsx";
import { EmptyState, LevelBadge, SeeMore, Sheet, Spinner } from "./ui.jsx";
import { useApi } from "../stores/data.js";
import { InfoTip } from "./InfoTip.jsx";

const LEVELS = [["high", "Tinggi"], ["medium", "Sedang"], ["low", "Rendah"]];
// berapa kali bertanya lagi selama ringkasan program lain masih dibuat AI
const MAX_POLLS = 20;

// Ringkasan AI untuk isu-isu ini, dikelompokkan per program; bertanya lagi selama ringkasan masih dibuat.
// Angka, pihak, dan isu yang belum ditangani dihitung dari data; hanya kalimat ringkasannya ditulis AI.
// Ringkasan disimpan di server per isi isu, jadi AI hanya dipanggil lagi kalau isunya berubah.
function useIssueSummary(items) {
  const ids = useMemo(() => items.map((i) => i.id), [items]);
  const key = ids.join(",");
  const [state, setState] = useState({ key: "", data: null, error: null });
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

  return {
    data: state.key === key ? state.data : null,
    error: state.key === key ? state.error : null,
    busy, regenerate, issuesOf,
  };
}

// kotak "Ringkasan per program" di kartu Isu & peringatan (halaman depan); klik program = rincian
export function IssueSummaries({ items, onOpenIssue }) {
  const { data, error, busy, regenerate, issuesOf } = useIssueSummary(items);
  const [open, setOpen] = useState(null); // program yang dibuka

  if (!items.length) return null;
  const programs = data?.programs || [];
  const shown = open && programs.find((p) => p.program === open);

  return (
    <div className="isum">
      <div className="isum-head">
        <span>Ringkasan per program</span>
        <span className="ai-tag" title="Kalimat ringkasan ditulis AI dari isu yang tercatat; angka dihitung langsung dari data">AI</span>
      </div>
      {error ? (
        <div className="isum-note">Ringkasan belum bisa dimuat. {errorText(error)}</div>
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

function ProgramSummary({ p, issues, pending, onOpenIssue, issueLimit }) {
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
        <SeeMore items={issues} limit={issueLimit ?? issues.length} render={(i) => (
          <button type="button" key={i.id} className={"issue-row lv-" + i.level} onClick={() => onOpenIssue(i.id)}>
            <span className="issue-txt"><b>{i.name}</b><small>{i.activityName}{i.to ? " · " + i.to : ""}</small></span>
            <LevelBadge level={i.level} />
          </button>
        )} />
      </section>
    </div>
  );
}

// kartu ringkasan isu di halaman satu program (sebelum tabel Kegiatan); ikut periode yang dipilih di halaman itu
export function ProgramIssueSummary({ program, period }) {
  const { data: res, error: loadError } = useApi("/dashboard", { program: program.api, period });
  const items = res?.data?.issues || [];
  const { data, error, busy, regenerate } = useIssueSummary(items);
  const [issue, setIssue] = useState(null);
  const p = data?.programs.find((x) => x.program === program.api);
  const highOpen = p ? p.unhandled.filter((u) => u.level === "high").length : 0;

  return (
    <section className="card">
      <div className="card-head">
        <div>
          <h2 className="card-title with-info">Ringkasan isu {program.label} <span className="ai-tag">AI</span><InfoTip k="issues" /></h2>
          <div className="card-sub">
            {!res ? "Memuat isu…" : items.length ? `${fmtNum(items.length)} isu tercatat` : "Tidak ada isu tercatat"}
            {p?.ai && ` · ringkasan dibuat ${fmtDate(p.ai.generatedAt)}`}
          </div>
        </div>
        {highOpen > 0 && <span className="isum-alert"><Icon name="alert" size={13} />{highOpen} tinggi belum ditangani</span>}
      </div>
      {loadError ? <div className="isum-note">Isu belum bisa dimuat. {errorText(loadError)}</div>
        : !res ? <div className="isum-note"><Spinner size={14} /> Memuat isu…</div>
        : !items.length ? <EmptyState icon="checkCircle" title="Belum ada isu tercatat">Isu yang diisi PIC di form kegiatan program ini akan diringkas di sini.</EmptyState>
        : error ? <div className="isum-note">Ringkasan belum bisa dimuat. {errorText(error)}</div>
        : !p ? <div className="isum-note"><Spinner size={14} /> Menyiapkan ringkasan…</div>
        : (
          <>
            <ProgramSummary p={p} issues={items} issueLimit={4} pending={!p.ai && data.aiAvailable && data.pending > 0}
              onOpenIssue={(id) => setIssue(items.find((i) => i.id === id) || null)} />
            <div className="isum-foot">
              <span className="isum-disclaimer">Ringkasan dibuat AI dan bisa keliru. Cek isu aslinya.</span>
              {data.aiAvailable && (
                <button type="button" className="btn" onClick={() => regenerate(program.api)} disabled={busy}>
                  {busy ? <Spinner /> : <Icon name="refresh" size={15} />}Perbarui ringkasan
                </button>
              )}
            </div>
          </>
        )}
      <Sheet open={!!issue} onClose={() => setIssue(null)} title={issue?.name} sub={issue && <span className="detail-sub"><LevelBadge level={issue.level} /></span>}>
        {issue && (
          <dl className="facts">
            <div><dt>Kegiatan</dt><dd>{issue.activityName}</dd></div>
            <div><dt>PIC</dt><dd>{issue.pic || "–"}</dd></div>
            <div><dt>Dengan pihak</dt><dd>{issue.to || "–"}</dd></div>
            <div><dt>Penanganan</dt><dd>{issue.problemSolving || "–"}</dd></div>
          </dl>
        )}
      </Sheet>
    </section>
  );
}

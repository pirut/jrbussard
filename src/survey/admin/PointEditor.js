/* Creates or edits one point. Left: the form (or the raw JSON). Right: the
   map (click to place it) and the site preview. */
import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useMutation, useQuery } from 'convex/react';
import { portalApi, errorText } from '../api';
import WorldMap from './WorldMap';
import SitePreview from './SitePreview';
import StepEditor, { Field, NumberInput, VecInput } from './StepEditor';
import { blankEntry, cleanForSave, lockedStatus, newStep } from './entryForm';

function fromRow(row) {
  const { code: _c, ...entry } = row.entry || {};
  return { meta: { title: row.title, signalDeg: row.signalDeg, notes: row.notes || '' }, entry };
}

export default function PointEditor({ rows, row, anchor }) {
  const isNew = !row;
  const locked = row && row.origin !== 'portal';
  const navigate = useNavigate();
  const [state, setState] = useState(() => {
    if (row) return fromRow(row);
    const b = blankEntry();
    if (anchor) {
      delete b.entry.lat;
      delete b.entry.lon;
      b.entry.anchor = anchor;
      b.entry.anchor_offset = [0, 0, 0];
    }
    return b;
  });
  const [version, setVersion] = useState(0);
  const [tab, setTab] = useState('form');
  const [json, setJson] = useState('');
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [busy, setBusy] = useState(false);
  const [focus, setFocus] = useState(() => {
    const at = row || (anchor && rows.find((r) => r.key === anchor.toLowerCase()));
    return at ? { lat: at.lat, lon: at.lon, zoom: 12 } : null;
  });
  const save = useMutation(portalApi.save);
  const setReleased = useMutation(portalApi.setReleased);
  const remove = useMutation(portalApi.remove);

  const rowKey = row ? `${row.sid}:${row.updatedAt}` : 'new';
  useEffect(() => {
    if (row) {
      setState(fromRow(row));
      setVersion((v) => v + 1);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rowKey]);

  const { entry, meta } = state;
  const anchored = entry.anchor !== undefined;
  const setEntry = (patch) => setState((s) => {
    const next = { ...s.entry, ...patch };
    for (const k of Object.keys(next)) if (next[k] === undefined) delete next[k];
    return { ...s, entry: next };
  });
  const setMeta = (patch) => setState((s) => ({ ...s, meta: { ...s.meta, ...patch } }));
  const steps = (entry.payload && entry.payload.steps) || [];
  const setSteps = (next) => setEntry({ payload: { steps: next } });

  const anchorRow = anchored ? rows.find((r) => r.key === String(entry.anchor).toLowerCase()) : null;
  const where = anchored ? (anchorRow ? { lat: anchorRow.lat, lon: anchorRow.lon } : null) : { lat: entry.lat, lon: entry.lon };
  const others = useMemo(() => rows.filter((r) => !row || r.key !== row.key), [rows, row]);
  const children = row ? rows.filter((r) => r.anchor === row.key) : [];

  const switchTab = (t) => {
    setError(null);
    if (t === 'json') setJson(JSON.stringify(cleanForSave(entry), null, 2));
    if (t === 'form' && tab === 'json') {
      try {
        const parsed = JSON.parse(json);
        setState((s) => ({ ...s, entry: parsed }));
        setVersion((v) => v + 1);
      } catch (e) {
        setError(`The JSON doesn't parse: ${e.message}`);
        return;
      }
    }
    setTab(t);
  };

  async function onSave() {
    setError(null);
    setNotice(null);
    let toSave = entry;
    if (tab === 'json') {
      try {
        toSave = JSON.parse(json);
      } catch (e) {
        setError(`The JSON doesn't parse: ${e.message}`);
        return;
      }
    }
    setBusy(true);
    try {
      const res = await save({
        entry: cleanForSave(toSave),
        title: meta.title,
        signalDeg: Number(meta.signalDeg) || 0,
        notes: meta.notes,
        ...(isNew ? {} : { editing: row.sid }),
      });
      setNotice(row && row.released ? 'Saved. Players get the change within 30 minutes; a point already built in a world stays as it was.' : 'Saved as a draft.');
      if (isNew) navigate(`/survey/admin/points/${encodeURIComponent(res.sid)}`, { replace: true });
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  async function onRelease(released) {
    setError(null);
    setNotice(null);
    if (released && !window.confirm(`Release ${row.sid}? Its whole entry, book text included, becomes public in /survey/list.json, and every server running the pack will build it.`)) return;
    setBusy(true);
    try {
      await setReleased({ sid: row.sid, released });
      setNotice(released ? 'Released. It is in the public list now; servers pick it up within 30 minutes.' : 'Withdrawn from the list. Worlds that already built it keep the blocks.');
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  async function onDelete() {
    if (!window.confirm(`Delete ${row.sid}? This can't be undone.`)) return;
    try {
      await remove({ sid: row.sid });
      navigate('/survey/admin');
    } catch (e) {
      setError(errorText(e));
    }
  }

  return (
    <div className="op-editor">
      <div className="op-editor__head">
        <div>
          <Link to="/survey/admin">All points</Link>
          <h1>{isNew ? 'New point' : `${row.sid} · ${row.title}`}</h1>
          {row ? (
            <p className="op-meta">
              <span className={`op-tag op-tag--${row.origin === 'pack' ? 'pack' : row.released ? 'live' : 'draft'}`}>{lockedStatus(row)}</span>
              {' '}Logged {row.finds} time{row.finds === 1 ? '' : 's'}
              {row.firstBy ? `, first by ${row.firstBy}` : ''}
              {row.updatedBy ? ` · last saved by ${row.updatedBy}` : ''}
            </p>
          ) : null}
        </div>
        {!locked ? (
          <div className="op-actions">
            <button type="button" className="op-btn" onClick={onSave} disabled={busy}>{isNew ? 'Save draft' : 'Save'}</button>
            {!isNew && !row.released ? <button type="button" className="op-btn op-btn--go" onClick={() => onRelease(true)} disabled={busy}>Release</button> : null}
            {!isNew && row.released ? <button type="button" className="op-btn op-btn--quiet" onClick={() => onRelease(false)} disabled={busy}>Withdraw</button> : null}
            {!isNew && !row.released ? <button type="button" className="op-btn op-btn--danger" onClick={onDelete} disabled={busy}>Delete</button> : null}
          </div>
        ) : null}
      </div>
      {locked ? (
        <div className="op-alert op-alert--info">This point comes from the pack. Change it in pirut-pack and run the import; it is read-only here. You can still anchor new points inside it.</div>
      ) : null}
      {error ? <div className="op-alert op-alert--err" role="alert">{error}</div> : null}
      {notice ? <div className="op-alert op-alert--ok" role="status">{notice}</div> : null}

      <div className="op-editor__grid">
        <div>
          <div className="op-tabs" role="tablist">
            <button type="button" role="tab" aria-selected={tab === 'form'} onClick={() => switchTab('form')}>Form</button>
            <button type="button" role="tab" aria-selected={tab === 'json'} onClick={() => switchTab('json')}>JSON</button>
          </div>
          {tab === 'json' ? (
            <Field label="The entry as the mod reads it" hint="Switch back to Form to keep editing with the fields." wide>
              <textarea className="op-json" rows={28} spellCheck={false} value={json} onChange={(e) => setJson(e.target.value)} readOnly={locked} />
            </Field>
          ) : (
            <fieldset className="op-form" disabled={locked} key={version}>
              <section className="op-section">
                <h2>Identity</h2>
                <div className="op-row">
                  <Field label="Id" hint={isNew ? 'Letters, digits, - or _. Can’t change after saving.' : 'Fixed'}>
                    <input value={entry.id || ''} spellCheck={false} maxLength={32} readOnly={!isNew} onChange={(e) => setEntry({ id: e.target.value })} />
                  </Field>
                  <Field label="Season"><NumberInput value={entry.season} onChange={(v) => setEntry({ season: v })} /></Field>
                </div>
                <Field label="Title on the site" hint="Shown in the case register once someone logs it." wide>
                  <input value={meta.title} maxLength={120} onChange={(e) => setMeta({ title: e.target.value })} />
                </Field>
                <Field label="Operator notes" hint="Never published." wide>
                  <textarea rows={2} value={meta.notes} onChange={(e) => setMeta({ notes: e.target.value })} />
                </Field>
              </section>

              <section className="op-section">
                <h2>Location</h2>
                <div className="op-radio">
                  <label>
                    <input type="radio" checked={!anchored} onChange={() => setEntry({ anchor: undefined, anchor_offset: undefined })} /> A place on Earth
                  </label>
                  <label>
                    <input type="radio" checked={anchored} onChange={() => setEntry({ anchor: (others[0] && others[0].sid) || '', anchor_offset: [0, 0, 0], lat: undefined, lon: undefined })} /> Inside another point
                  </label>
                </div>
                {anchored ? (
                  <>
                    <div className="op-row">
                      <Field label="Built inside">
                        <select value={entry.anchor} onChange={(e) => setEntry({ anchor: e.target.value })}>
                          {others.map((r) => (
                            <option key={r.key} value={r.sid}>{r.sid} · {r.title}{r.origin === 'pack' ? ' (pack)' : r.released ? '' : ' (draft)'}</option>
                          ))}
                        </select>
                      </Field>
                      <Field label="Offset from its base [x, y, z]" hint="x east, y up, z south">
                        <VecInput value={entry.anchor_offset} onChange={(v) => setEntry({ anchor_offset: v })} />
                      </Field>
                    </div>
                    <p className="op-hint">Built once {entry.anchor || 'that point'} is built in a world. A released point can only sit inside a released one. Keep the whole build between 112 blocks below and 79 above the first point’s base, or Earth won’t have it loaded.</p>
                  </>
                ) : (
                  <>
                    <div className="op-row">
                      <Field label="Latitude"><NumberInput value={entry.lat} step="any" onChange={(v) => setEntry({ lat: v })} /></Field>
                      <Field label="Longitude"><NumberInput value={entry.lon} step="any" onChange={(v) => setEntry({ lon: v })} /></Field>
                      <Field label="Elevation (m)" hint="Empty: on the ground"><NumberInput value={entry.elevation_m} onChange={(v) => setEntry({ elevation_m: v })} /></Field>
                    </div>
                    <p className="op-hint">Click the map to place it.</p>
                  </>
                )}
                <div className="op-row">
                  <Field label="Map box (degrees)" hint="While unfound, the case register shows a box this wide around it. 0 hides it.">
                    <NumberInput value={meta.signalDeg} step={0.5} onChange={(v) => setMeta({ signalDeg: v ?? 0 })} />
                  </Field>
                  <Field label="Find radius (blocks)" hint="1 to 64"><NumberInput value={entry.find_radius} onChange={(v) => setEntry({ find_radius: v })} /></Field>
                  <Field label="Find spot [x, y, z]" hint="From the base. Empty: the base"><VecInput value={entry.find_offset} onChange={(v) => setEntry({ find_offset: v })} /></Field>
                </div>
              </section>

              <section className="op-section">
                <h2>What gets built</h2>
                <div className="op-radio">
                  <label>
                    <input type="radio" checked={entry.kind === 'sign'} onChange={() => setEntry({ kind: 'sign', payload: { text: ['', '', '', ''] } })} /> A sign
                  </label>
                  <label>
                    <input type="radio" checked={entry.kind === 'site'} onChange={() => setEntry({ kind: 'site', payload: { steps: steps.length ? steps : [newStep('shape')] } })} /> A site (shapes, lecterns, shelves)
                  </label>
                </div>
                {entry.kind === 'sign' ? (
                  <div className="op-sign">
                    {[0, 1, 2, 3].map((i) => (
                      <input
                        key={i}
                        value={(entry.payload && entry.payload.text && entry.payload.text[i]) || ''}
                        placeholder={`Line ${i + 1}`}
                        maxLength={90}
                        onChange={(e) => {
                          const text = [...((entry.payload && entry.payload.text) || ['', '', '', ''])];
                          while (text.length < 4) text.push('');
                          text[i] = e.target.value;
                          setEntry({ payload: { text } });
                        }}
                      />
                    ))}
                  </div>
                ) : (
                  <>
                    <p className="op-hint">Built in order, from the base. {steps.length}/512 steps. Structure templates can only come from the pack.</p>
                    {steps.map((s, i) => (
                      <StepEditor
                        key={`${version}-${i}-${steps.length}`}
                        step={s}
                        index={i}
                        count={steps.length}
                        onChange={(ns) => setSteps(steps.map((x, j) => (j === i ? ns : x)))}
                        onRemove={() => setSteps(steps.filter((_, j) => j !== i))}
                        onDuplicate={() => setSteps([...steps.slice(0, i + 1), JSON.parse(JSON.stringify(s)), ...steps.slice(i + 1)])}
                        onMove={(d) => {
                          const next = [...steps];
                          const [m] = next.splice(i, 1);
                          next.splice(i + d, 0, m);
                          setSteps(next);
                          setVersion((v) => v + 1);
                        }}
                      />
                    ))}
                    <div className="op-actions op-actions--left">
                      <button type="button" className="op-btn op-btn--quiet" onClick={() => setSteps([...steps, newStep('shape')])}>Add a shape</button>
                      <button type="button" className="op-btn op-btn--quiet" onClick={() => setSteps([...steps, newStep('lectern')])}>Add a lectern</button>
                      <button type="button" className="op-btn op-btn--quiet" onClick={() => setSteps([...steps, newStep('shelf')])}>Add a shelf</button>
                    </div>
                  </>
                )}
              </section>
            </fieldset>
          )}
        </div>

        <aside className="op-editor__side">
          <WorldMap
            points={others}
            value={where ? { ...where, label: entry.id || 'This point' } : null}
            onPick={!locked && !anchored ? (lat, lon) => setEntry({ lat, lon }) : null}
            onSelect={(sid) => navigate(`/survey/admin/points/${encodeURIComponent(sid)}`)}
            focus={focus}
            height={360}
          />
          <div className="op-maptools">
            {where && typeof where.lat === 'number' ? (
              <>
                <span>{where.lat.toFixed(5)}, {where.lon.toFixed(5)}{anchored ? ` (from ${entry.anchor})` : ''}</span>
                <button type="button" className="op-linkbtn" onClick={() => setFocus({ lat: where.lat, lon: where.lon, zoom: 13 })}>Zoom here</button>
              </>
            ) : (
              <span>Not placed yet.</span>
            )}
          </div>
          {entry.kind === 'site' ? (
            <section className="op-section">
              <h2>Site preview</h2>
              <SitePreview steps={steps} findOffset={entry.find_offset} findRadius={entry.find_radius} />
            </section>
          ) : null}
          {children.length ? (
            <section className="op-section">
              <h2>Built inside this point</h2>
              <ul className="op-list">
                {children.map((c) => (
                  <li key={c.key}>
                    <Link to={`/survey/admin/points/${encodeURIComponent(c.sid)}`}>{c.sid}</Link> · {c.title} <span className="op-muted">({lockedStatus(c)})</span>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
          {row ? (
            <section className="op-section">
              <h2>Add inside this point</h2>
              <p className="op-hint">Starts a new point anchored here, for rooms or finds that appear on a later visit.</p>
              <Link className="op-btn op-btn--quiet" to={`/survey/admin/new?anchor=${encodeURIComponent(row.sid)}`}>New point inside {row.sid}</Link>
            </section>
          ) : null}
          {row ? <CodeCheck sid={row.sid} /> : null}
        </aside>
      </div>
    </div>
  );
}

function CodeCheck({ sid }) {
  const [player, setPlayer] = useState('');
  const code = useQuery(portalApi.codeFor, player.length >= 3 ? { sid, player } : 'skip');
  return (
    <section className="op-section">
      <h2>A player’s code</h2>
      <Field label="Player name" hint="The code this player sees in game when they log it.">
        <input value={player} maxLength={16} onChange={(e) => setPlayer(e.target.value.trim())} />
      </Field>
      {player.length >= 3 ? <p className="op-code">{code === undefined ? '…' : code || 'No code key is set on the backend.'}</p> : null}
    </section>
  );
}

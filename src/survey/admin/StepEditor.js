/* One step of a site: a shape, a lectern or a shelf (mods/survey "Sites"). */
import React from 'react';
import { blockToText, textToBlock, pagesToText, textToPages, vecText, textVec, SHAPES, stepType } from './entryForm';

function Field({ label, hint, children, wide }) {
  return (
    <label className={`op-field${wide ? ' op-field--wide' : ''}`}>
      <span className="op-field__label">{label}</span>
      {children}
      {hint ? <span className="op-field__hint">{hint}</span> : null}
    </label>
  );
}

function NumberInput({ value, onChange, step = 1, ...rest }) {
  return (
    <input
      type="number"
      step={step}
      value={value === undefined || value === null ? '' : value}
      onChange={(e) => onChange(e.target.value === '' ? undefined : Number(e.target.value))}
      {...rest}
    />
  );
}

/* Keeps what the user typed while it isn't a full [x, y, z] yet. */
function VecInput({ value, onChange, placeholder = '0, 0, 0' }) {
  const [text, setText] = React.useState(vecText(value));
  const last = React.useRef(value);
  React.useEffect(() => {
    if (JSON.stringify(value) !== JSON.stringify(last.current)) setText(vecText(value));
  }, [value]);
  return (
    <input
      value={text}
      placeholder={placeholder}
      onChange={(e) => {
        setText(e.target.value);
        const v = textVec(e.target.value);
        last.current = v;
        onChange(v);
      }}
    />
  );
}

function BlockInput({ value, onChange }) {
  const [text, setText] = React.useState(blockToText(value));
  return (
    <input
      value={text}
      spellCheck={false}
      placeholder="minecraft:sandstone, minecraft:sand*3"
      onChange={(e) => {
        setText(e.target.value);
        onChange(textToBlock(e.target.value));
      }}
    />
  );
}

export function BookEditor({ book, onChange, label = 'Book' }) {
  const ref = typeof book === 'string';
  return (
    <fieldset className="op-book">
      <legend>{label}</legend>
      <div className="op-radio">
        <label>
          <input type="radio" checked={!ref} onChange={() => onChange({ title: '', author: '', pages: [''] })} /> Written here
        </label>
        <label>
          <input type="radio" checked={ref} onChange={() => onChange('pack:')} /> A book from the pack
        </label>
      </div>
      {ref ? (
        <Field label="Datapack book id" hint="data/<ns>/survey/book/<name>.json in the pack, e.g. pack:catalogue">
          <input value={book} spellCheck={false} onChange={(e) => onChange(e.target.value)} />
        </Field>
      ) : (
        <>
          <div className="op-row">
            <Field label="Title" hint={`${(book.title || '').length}/32`}>
              <input value={book.title || ''} maxLength={32} onChange={(e) => onChange({ ...book, title: e.target.value })} />
            </Field>
            <Field label="Author">
              <input value={book.author || ''} maxLength={64} onChange={(e) => onChange({ ...book, author: e.target.value })} />
            </Field>
          </div>
          <Field label="Pages" hint={`${(book.pages || []).length} page(s). A line with only --- starts a new page. Up to 100 pages of 1,024 characters.`} wide>
            <textarea rows={6} value={pagesToText(book.pages)} onChange={(e) => onChange({ ...book, pages: textToPages(e.target.value) })} />
          </Field>
        </>
      )}
    </fieldset>
  );
}

export default function StepEditor({ step, index, count, onChange, onMove, onRemove, onDuplicate }) {
  const type = stepType(step);
  const set = (patch) => {
    const next = { ...step, ...patch };
    for (const k of Object.keys(next)) if (next[k] === undefined) delete next[k];
    onChange(next);
  };
  let title = type === 'lectern' ? 'Lectern' : type === 'shelf' ? 'Shelf' : (SHAPES.find(([v]) => v === step.shape) || ['', 'Shape'])[1];
  if (type === 'shape' && step.mode === 'carve') title += ' (carve)';
  return (
    <div className="op-step">
      <div className="op-step__head">
        <span className="op-step__n">{index + 1}</span>
        <strong>{title}</strong>
        <span className="op-step__tools">
          <button type="button" onClick={() => onMove(-1)} disabled={index === 0} aria-label="Move up">↑</button>
          <button type="button" onClick={() => onMove(1)} disabled={index === count - 1} aria-label="Move down">↓</button>
          <button type="button" onClick={onDuplicate}>Copy</button>
          <button type="button" onClick={onRemove} className="op-danger-link">Remove</button>
        </span>
      </div>
      {type === 'shape' ? (
        <>
          <div className="op-row">
            <Field label="Shape">
              <select value={step.shape} onChange={(e) => {
                const shape = e.target.value;
                const base = { shape, offset: step.offset, block: step.block, mode: step.mode, decay: step.decay, fill_below: step.fill_below };
                if (shape === 'box') base.size = step.size || [5, 3, 5];
                else {
                  base.radius = step.radius || 5;
                  if (shape === 'ring') base.inner = step.inner || Math.max(1, (step.radius || 5) - 1);
                  else if (step.inner) base.inner = step.inner;
                  if (shape === 'cylinder' || shape === 'ring' || shape === 'cone') base.height = step.height || 4;
                }
                for (const k of Object.keys(base)) if (base[k] === undefined) delete base[k];
                onChange(base);
              }}>
                {SHAPES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </Field>
            <Field label="Mode">
              <select value={step.mode || 'fill'} onChange={(e) => set({ mode: e.target.value === 'fill' ? undefined : e.target.value })}>
                <option value="fill">Fill</option>
                <option value="carve">Carve (air)</option>
                <option value="replace_solid">Replace solid only</option>
              </select>
            </Field>
            <Field label={step.shape === 'box' ? 'Lowest corner [x, y, z]' : 'Bottom centre [x, y, z]'}>
              <VecInput value={step.offset} onChange={(v) => set({ offset: v })} />
            </Field>
          </div>
          <div className="op-row">
            {step.shape === 'box' ? (
              <Field label="Size [x, y, z]">
                <VecInput value={step.size} onChange={(v) => set({ size: v })} placeholder="5, 3, 5" />
              </Field>
            ) : (
              <>
                <Field label="Radius"><NumberInput value={step.radius} step={0.5} onChange={(v) => set({ radius: v })} /></Field>
                <Field label={step.shape === 'ring' ? 'Inner radius' : 'Hollow inside'} hint={step.shape === 'ring' ? 'Required' : 'Optional'}>
                  <NumberInput value={step.inner} step={0.5} onChange={(v) => set({ inner: v })} />
                </Field>
              </>
            )}
            {step.shape === 'cylinder' || step.shape === 'ring' || step.shape === 'cone' ? (
              <Field label="Height" hint={step.shape === 'cone' ? 'Negative points down' : null}>
                <NumberInput value={step.height} onChange={(v) => set({ height: v })} />
              </Field>
            ) : null}
          </div>
          <div className="op-row">
            {step.mode !== 'carve' ? (
              <Field label="Block or mix" hint="Block states in [...]. Weights with *n." wide>
                <BlockInput value={step.block} onChange={(v) => set({ block: v })} />
              </Field>
            ) : null}
          </div>
          <div className="op-row">
            <Field label="Decay" hint="Share of blocks left out, 0 to 0.99 (ruins). Not on sand, gravel or other falling blocks.">
              <NumberInput value={step.decay} step={0.05} min={0} max={0.99} onChange={(v) => set({ decay: v })} />
            </Field>
            <label className="op-check">
              <input type="checkbox" checked={!!step.fill_below} onChange={(e) => set({ fill_below: e.target.checked || undefined })} />
              Fill each column down to the ground
            </label>
          </div>
        </>
      ) : (
        <>
          <div className="op-row">
            <Field label="Position [x, y, z]">
              <VecInput value={step.lectern || step.shelf} onChange={(v) => set(type === 'lectern' ? { lectern: v } : { shelf: v })} />
            </Field>
            <Field label="Facing">
              <select value={step.facing || 'north'} onChange={(e) => set({ facing: e.target.value })}>
                {['north', 'south', 'east', 'west'].map((f) => <option key={f}>{f}</option>)}
              </select>
            </Field>
          </div>
          {type === 'lectern' ? (
            <BookEditor book={step.book} onChange={(b) => set({ book: b })} />
          ) : (
            <>
              {(step.books || []).map((b, i) => (
                <div key={i} className="op-book-wrap">
                  <BookEditor book={b} label={`Book ${i + 1}`} onChange={(nb) => set({ books: step.books.map((x, j) => (j === i ? nb : x)) })} />
                  <button type="button" className="op-danger-link" onClick={() => set({ books: step.books.filter((_, j) => j !== i) })}>
                    Remove book {i + 1}
                  </button>
                </div>
              ))}
              {(step.books || []).length < 6 ? (
                <button type="button" className="op-btn op-btn--quiet" onClick={() => set({ books: [...(step.books || []), { title: '', author: '', pages: [''] }] })}>
                  Add a book
                </button>
              ) : null}
            </>
          )}
        </>
      )}
    </div>
  );
}

export { Field, NumberInput, VecInput };

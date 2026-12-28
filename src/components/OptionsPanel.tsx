import { ImagePlus, Plus, X } from 'lucide-react'
import { useId, useRef } from 'react'
import type { Field } from '../data/tools'
import type { Options, OptionValue, Range } from '../types'

export const rangeStocks = ['var(--sky)', 'var(--canary)', 'var(--mint)', 'var(--lilac)', 'var(--tangerine)', 'var(--aqua)', 'var(--pink)', 'var(--buff)']

function Ranges({ value, onChange, max }: { value: Range[]; onChange: (r: Range[]) => void; max: number }) {
  const set = (i: number, patch: Partial<Range>) => onChange(value.map((r, n) => (n === i ? { ...r, ...patch } : r)))
  const input = (i: number, key: 'from' | 'to') => (
    <input
      type="number"
      min={1}
      max={max || undefined}
      value={value[i][key] || ''}
      aria-label={`Range ${i + 1}, ${key} page`}
      onChange={(e) => set(i, { [key]: Number(e.target.value) })}
      onBlur={() => set(i, { [key]: Math.min(max || 1, Math.max(1, value[i][key] || 1)) })}
    />
  )
  return (
    <div className="ranges">
      {value.map((_, i) => (
        <div className="range-row" key={i}>
          <i style={{ background: rangeStocks[i % rangeStocks.length] }}>{i + 1}</i>
          {input(i, 'from')}
          <span>to</span>
          {input(i, 'to')}
          <button className="icon-btn" aria-label={`Remove range ${i + 1}`} disabled={value.length === 1} onClick={() => onChange(value.filter((_, n) => n !== i))}>
            <X size={18} />
          </button>
        </div>
      ))}
      <button
        className="btn btn-quiet"
        onClick={() => {
          const next = Math.min(max || 1, (value.at(-1)?.to ?? 0) + 1)
          onChange([...value, { from: next, to: max || next }])
        }}
      >
        <Plus size={18} /> Add range
      </button>
    </div>
  )
}

function ImagePick({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const input = useRef<HTMLInputElement>(null)
  return (
    <div className="image-pick">
      {value && <img src={value} alt="Chosen stamp" />}
      <button className="btn btn-quiet" onClick={() => input.current?.click()}>
        <ImagePlus size={18} /> {value ? 'Change image' : 'Choose image'}
      </button>
      <input
        ref={input}
        type="file"
        accept="image/*"
        hidden
        onChange={async (e) => {
          const file = e.target.files?.[0]
          e.target.value = ''
          if (!file) return
          const { toCanvas } = await import('../lib/engine/core')
          onChange((await toCanvas(file, 0, 1200)).toDataURL('image/png'))
        }}
      />
    </div>
  )
}

export function OptionsPanel({ fields, options, onChange, pageCount = 0 }: { fields: Field[]; options: Options; onChange: (key: string, value: OptionValue) => void; pageCount?: number }) {
  const base = useId()
  return (
    <>
      {fields
        .filter((f) => !f.when || f.when(options))
        .map((f) => {
          const id = `${base}-${f.key}`
          const value = options[f.key]
          const set = (v: OptionValue) => onChange(f.key, v)
          if (f.type === 'toggle')
            return (
              <label className="toggle" key={f.key}>
                <input type="checkbox" role="switch" checked={Boolean(value)} onChange={(e) => set(e.target.checked)} />
                <span>
                  {f.label}
                  {f.help && <small>{f.help}</small>}
                </span>
              </label>
            )
          if (f.type === 'segmented' || f.type === 'cards' || f.type === 'position')
            return (
              <fieldset key={f.key} className="field">
                <legend>{f.label}</legend>
                {f.type === 'position' ? (
                  <div className="spots">
                    {f.rows.flatMap((row) =>
                      ['left', 'center', 'right'].map((col) => (
                        <label key={row + col} style={{ gridArea: `${row === 'top' ? 1 : row === 'middle' ? 2 : 3} / ${col === 'left' ? 1 : col === 'center' ? 2 : 3}` }}>
                          <input type="radio" name={id} checked={value === `${row}-${col}`} onChange={() => set(`${row}-${col}`)} aria-label={`${row} ${col}`} />
                        </label>
                      )),
                    )}
                  </div>
                ) : (
                  <div className={f.type === 'cards' ? 'choices' : 'segments'}>
                    {f.choices.map((c) => (
                      <label key={c.value}>
                        <input type="radio" name={id} checked={value === c.value} onChange={() => set(c.value)} />
                        <span>
                          {c.label}
                          {c.help && <small>{c.help}</small>}
                        </span>
                      </label>
                    ))}
                  </div>
                )}
              </fieldset>
            )
          return (
            <div className="field" key={f.key}>
              <label htmlFor={id}>
                {f.label}
                {f.type === 'slider' && (
                  <output>
                    {String(value)}
                    {f.unit}
                  </output>
                )}
              </label>
              {f.type === 'select' && (
                <select id={id} className="control" value={String(value)} onChange={(e) => set(e.target.value)}>
                  {f.choices.map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.label}
                    </option>
                  ))}
                </select>
              )}
              {(f.type === 'text' || f.type === 'password' || f.type === 'pages') && (
                <input
                  id={id}
                  className="control"
                  type={f.type === 'password' ? 'password' : 'text'}
                  autoComplete={f.type === 'password' ? 'new-password' : 'off'}
                  placeholder={f.placeholder}
                  value={String(value)}
                  onChange={(e) => set(e.target.value)}
                />
              )}
              {f.type === 'number' && (
                <input
                  id={id}
                  className="control"
                  type="number"
                  min={f.min}
                  max={f.max}
                  value={Number.isNaN(value) ? '' : Number(value)}
                  onChange={(e) => set(e.target.value === '' ? NaN : Number(e.target.value))}
                  onBlur={() => set(Math.min(f.max, Math.max(f.min, Math.round(Number(value) || f.min))))}
                />
              )}
              {f.type === 'slider' && <input id={id} type="range" min={f.min} max={f.max} step={f.step ?? 1} value={Number(value)} onChange={(e) => set(Number(e.target.value))} />}
              {f.type === 'color' && <input id={id} type="color" value={String(value)} onChange={(e) => set(e.target.value)} />}
              {f.type === 'image' && <ImagePick value={String(value)} onChange={set} />}
              {f.type === 'ranges' && <Ranges value={value as Range[]} onChange={set} max={pageCount} />}
              {f.help && <small>{f.help}</small>}
            </div>
          )
        })}
    </>
  )
}

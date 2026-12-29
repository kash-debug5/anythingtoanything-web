import { useEffect, useState, type CSSProperties } from 'react'
import { likely, nameOf, sharedTargets } from '../data/formats'
import { stockFor } from '../data/stocks'
import { kindOf, tools } from '../data/tools'
import { useWindowDrop } from '../lib/drop'
import { navigate } from '../lib/router'
import { giveFiles } from '../lib/store'
import { Dialog } from './Dialog'
import { stockStyle } from './ToolCard'
import { ToolIcon } from './ToolIcon'

/** Files dropped outside a tool: ask what to do with them, listing only what fits. */
export function DropChooser() {
  const [files, setFiles] = useState<File[]>([])
  const over = useWindowDrop(setFiles)

  // Files opened with the installed app arrive here too.
  useEffect(() => {
    const queue = (window as { launchQueue?: { setConsumer: (f: (p: { files?: { getFile: () => Promise<File> }[] }) => void) => void } }).launchQueue
    queue?.setConsumer(async (p) => p.files?.length && setFiles(await Promise.all(p.files.map((h) => h.getFile()))))
  }, [])

  const kinds = [...new Set(files.map(kindOf))]
  const kind = kinds.length === 1 ? kinds[0] : null
  const fits = kind ? tools.filter((t) => t.accept === kind && !t.preview && (files.length === 1 || t.multiple)) : []

  const [froms, setFroms] = useState<(string | null)[]>([])
  useEffect(() => {
    let live = true
    void import('../lib/convert/identify').then(({ identify }) => Promise.all(files.map(identify))).then((all) => live && setFroms(all))
    return () => {
      live = false
    }
  }, [files])
  const targets = sharedTargets(froms)
  const best = [...new Set([likely(froms[0] ?? null), ...targets])].filter((t) => targets.includes(t)).slice(0, 7)
  const convert = (to?: string) => {
    giveFiles(files, { to })
    setFiles([])
    navigate('convert')
  }

  return (
    <>
      {over && (
        <div className="drop-veil" aria-hidden="true">
          <p className="display">Drop it here</p>
        </div>
      )}
      {files.length > 0 && (
        <Dialog title={`What should happen to ${files.length === 1 ? `“${files[0].name}”` : `these ${files.length} files`}?`} onClose={() => setFiles([])} className="chooser">
          {froms.length > 0 && (
            <section>
              <h3>Turn {files.length === 1 ? 'it' : 'them'} into</h3>
              <div className="becomes">
                {best.map((t) => (
                  <button key={t} className="chip" style={{ '--stock': stockFor(t) } as CSSProperties} onClick={() => convert(t)}>
                    {nameOf(t)}
                  </button>
                ))}
                <button className="chip chip-all" onClick={() => convert()}>
                  More formats
                </button>
              </div>
            </section>
          )}
          {fits.length > 0 && (
            <section>
              <h3>Or use a tool</h3>
              <ul className="chooser-list">
                {fits.map((t) => (
                  <li key={t.id}>
                    <button
                      style={stockStyle(t)}
                      onClick={() => {
                        giveFiles(files)
                        setFiles([])
                        navigate(t.id)
                      }}
                    >
                      <ToolIcon tool={t} size={36} />
                      {t.name}
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </Dialog>
      )}
    </>
  )
}

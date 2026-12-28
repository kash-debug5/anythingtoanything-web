import { useEffect, useState } from 'react'
import { kindName, kindOf, tools } from '../data/tools'
import { useWindowDrop } from '../lib/drop'
import { navigate } from '../lib/router'
import { giveFiles } from '../lib/store'
import { Dialog } from './Dialog'
import { stockStyle } from './ToolCard'
import { ToolIcon } from './ToolIcon'

/** Files dropped outside a tool: ask what to do with them, listing only tools that fit. */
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

  return (
    <>
      {over && (
        <div className="drop-veil" aria-hidden="true">
          <p className="display">Drop it here</p>
        </div>
      )}
      {files.length > 0 && (
        <Dialog
          title={kind ? `What should happen to ${files.length === 1 ? `“${files[0].name}”` : `these ${files.length} ${kindName[kind][1]}`}?` : 'These files cannot go together'}
          onClose={() => setFiles([])}
          className="chooser"
        >
          {kind ? (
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
          ) : (
            <p className="muted">
              {kinds.includes(null)
                ? 'ATA works with PDF, DOCX, XLSX, PPTX, HTML and image files. At least one of these is something else.'
                : 'Drop files of one type at a time, for example only PDFs or only images.'}
            </p>
          )}
        </Dialog>
      )}
    </>
  )
}

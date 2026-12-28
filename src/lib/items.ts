import type { FileKind, Item } from '../types'
import { uid } from './format'
import { closeDoc, isPasswordError, openDoc } from './pdfjs'

export const makeItem = (file: File, kind: FileKind): Item => ({ id: uid(), file, name: file.name, kind, rotation: 0, state: 'loading', pageCount: 0 })

/** Opens the file to learn whether it is readable, locked or damaged. */
export async function inspect(item: Item): Promise<Partial<Item>> {
  if (item.kind !== 'pdf') return { state: 'ready', pageCount: 1 }
  closeDoc(item.id)
  try {
    const doc = await openDoc(item)
    return { state: 'ready', pageCount: doc.numPages }
  } catch (e) {
    return { state: isPasswordError(e) ? 'locked' : 'broken' }
  }
}

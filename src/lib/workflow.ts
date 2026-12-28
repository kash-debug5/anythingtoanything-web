import { defaultOptions, toolById, tools, type Tool } from '../data/tools'
import type { FileKind, Item, Job, Options, Progress, Result } from '../types'
import { blankJob, runTool } from './engine'
import type { Step, Workflow } from './store'

const outputs: Record<string, FileKind | null> = { 'pdf-to-jpg': 'image', 'pdf-to-word': 'word', 'pdf-to-excel': 'excel', 'pdf-to-powerpoint': 'powerpoint', 'pdf-to-text': null, 'pdf-to-markdown': null }
export const outputKind = (id: string): FileKind | null => (id in outputs ? outputs[id] : 'pdf')

/** Tools that can follow the given step: they must accept what it makes. */
export const canFollow = (previous?: Step): Tool[] => {
  const kind = previous ? outputKind(previous.tool) : undefined
  return tools.filter((t) => t.chain && (kind === undefined || t.accept === kind))
}

export const stepOptions = (step: Step): Options => ({ ...defaultOptions(toolById.get(step.tool)!), ...step.options })

/** The first reason a workflow cannot run, or null. */
export function problemIn(steps: Step[]): string | null {
  if (!steps.length) return 'Add a first step'
  for (const [i, step] of steps.entries()) {
    const tool = toolById.get(step.tool)!
    if (i && outputKind(steps[i - 1].tool) !== tool.accept) return `Step ${i + 1}, ${tool.name}, cannot use what step ${i} makes`
    const o = stepOptions(step)
    if (step.tool === 'watermark-pdf' && !(o.kind === 'image' ? o.image : String(o.text).trim())) return `Step ${i + 1} needs something to stamp`
  }
  return null
}

export function workflowTool(flow: Workflow): Tool {
  const first = toolById.get(flow.steps[0].tool)!
  const names = flow.steps.map((s) => toolById.get(s.tool)!.name)
  return {
    ...first,
    id: `run-${flow.id}`,
    name: flow.name,
    blurb: names.join(', then '),
    multiple: true,
    min: undefined,
    workspace: 'files',
    rotatable: first.accept === 'image',
    fields: undefined,
    hint: `Runs ${names.join(', then ')}.`,
    check: (j) => (j.items.length ? null : 'Add a file'),
    action: 'Run workflow',
    busy: 'Running your workflow',
    done: 'Your workflow is finished',
    next: [],
  }
}

export const runWorkflow =
  (flow: Workflow) =>
  async (job: Job, progress: Progress): Promise<Result> => {
    // Loaded on use: it brings in the PDF code, which the first page load should not wait for.
    const { makeItem } = await import('./items')
    let items: Item[] = job.items
    let result: Result = { outputs: [] }
    const notes: string[] = []
    for (const [i, step] of flow.steps.entries()) {
      const tool = toolById.get(step.tool)!
      result = await runTool(step.tool, { ...blankJob(), items, options: stepOptions(step) }, (f) => progress((i + f) / flow.steps.length, tool.name))
      if (result.note) notes.push(`${tool.name}: ${result.note}`)
      if (i < flow.steps.length - 1) {
        const kind = outputKind(step.tool)
        if (kind) items = result.outputs.map((o) => ({ ...makeItem(new File([o.blob], o.name, { type: o.blob.type }), kind), state: 'ready' as const }))
      }
    }
    return { outputs: result.outputs, text: result.text, note: notes.join(' ') || undefined }
  }

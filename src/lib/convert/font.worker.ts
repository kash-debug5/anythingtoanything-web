/// <reference lib="webworker" />
import { compress, decompress } from 'woff2-encoder'
import { serve } from './engines'

serve(async ({ font, to }: { font: Uint8Array; to: 'woff2' | 'plain' }) => ({ name: '', data: new Uint8Array(await (to === 'woff2' ? compress : decompress)(font)) }))

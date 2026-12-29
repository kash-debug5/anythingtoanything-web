import type { Cell } from './data'

/* Places and routes: GeoJSON, GPX and KML, all read into GeoJSON features. Order is longitude, latitude, height. */
type Spot = number[]
interface Shape {
  type: string
  coordinates?: unknown
  geometries?: Shape[]
}
export interface Feature {
  type: 'Feature'
  properties: Record<string, unknown>
  geometry: Shape | null
}

const kids = (el: Element, name: string) => [...el.children].filter((c) => c.localName === name)
const say = (el: Element, name: string) => kids(el, name)[0]?.textContent?.trim() || undefined
const all = (el: Element | Document, name: string) => [...el.getElementsByTagName('*')].filter((c) => c.localName === name)
const known = (o: Record<string, unknown>) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== ''))

function xml(text: string, what: string) {
  const doc = new DOMParser().parseFromString(text, 'application/xml')
  if (doc.querySelector('parsererror')) throw new Error(`This is not valid ${what}.`)
  return doc
}

function fromGpx(text: string): Feature[] {
  const doc = xml(text, 'GPX')
  const spot = (p: Element): Spot => {
    const ele = Number(say(p, 'ele'))
    return [Number(p.getAttribute('lon')), Number(p.getAttribute('lat')), ...(say(p, 'ele') && Number.isFinite(ele) ? [ele] : [])]
  }
  const facts = (e: Element) => known({ name: say(e, 'name'), desc: say(e, 'desc'), cmt: say(e, 'cmt'), type: say(e, 'type'), sym: say(e, 'sym') })
  return [
    ...all(doc, 'wpt').map((p): Feature => ({ type: 'Feature', properties: { ...facts(p), ...known({ time: say(p, 'time') }) }, geometry: { type: 'Point', coordinates: spot(p) } })),
    ...all(doc, 'rte').map((r): Feature => ({ type: 'Feature', properties: facts(r), geometry: { type: 'LineString', coordinates: kids(r, 'rtept').map(spot) } })),
    ...all(doc, 'trk').map((t): Feature => {
      const parts = kids(t, 'trkseg').map((s) => kids(s, 'trkpt')).filter((s) => s.length)
      const times = parts.map((s) => s.map((p) => say(p, 'time') ?? null))
      const timed = times.some((s) => s.some(Boolean))
      const one = parts.length === 1
      return {
        type: 'Feature',
        properties: { ...facts(t), ...(timed ? { coordTimes: one ? times[0] : times } : {}) },
        geometry: { type: one ? 'LineString' : 'MultiLineString', coordinates: one ? parts[0].map(spot) : parts.map((s) => s.map(spot)) },
      }
    }),
  ]
}

function fromKml(text: string): Feature[] {
  const doc = xml(text, 'KML')
  const spots = (el?: Element): Spot[] => (el ? say(el, 'coordinates') ?? '' : '').split(/\s+/).filter(Boolean).map((t) => t.split(',').map(Number))
  const shape = (el: Element): Shape[] =>
    [...el.children].flatMap((c): Shape[] => {
      if (c.localName === 'Point') return [{ type: 'Point', coordinates: spots(c)[0] }]
      if (c.localName === 'LineString' || c.localName === 'LinearRing') return [{ type: 'LineString', coordinates: spots(c) }]
      if (c.localName === 'Polygon') return [{ type: 'Polygon', coordinates: [...kids(c, 'outerBoundaryIs'), ...kids(c, 'innerBoundaryIs')].map((b) => spots(kids(b, 'LinearRing')[0])) }]
      if (c.localName === 'Track') return [{ type: 'LineString', coordinates: kids(c, 'coord').map((x) => x.textContent!.trim().split(/\s+/).map(Number)) }]
      return c.localName === 'MultiGeometry' || c.localName === 'MultiTrack' ? shape(c) : []
    })
  return all(doc, 'Placemark').map((p) => {
    const extra = Object.fromEntries([...all(p, 'Data').map((d) => [d.getAttribute('name') ?? '', say(d, 'value')]), ...all(p, 'SimpleData').map((d) => [d.getAttribute('name') ?? '', d.textContent?.trim()])].filter(([k, v]) => k && v))
    const shapes = shape(p)
    return { type: 'Feature', properties: { ...known({ name: say(p, 'name'), description: say(p, 'description'), address: say(p, 'address') }), ...extra }, geometry: shapes.length === 1 ? shapes[0] : shapes.length ? { type: 'GeometryCollection', geometries: shapes } : null }
  })
}

export async function readMap(file: File, from: string): Promise<Feature[]> {
  let text: string
  const head = new Uint8Array(await file.slice(0, 2).arrayBuffer())
  if (head[0] === 0x50 && head[1] === 0x4b) {
    const { unzipSync, strFromU8 } = await import('fflate')
    const parts = unzipSync(new Uint8Array(await file.arrayBuffer()), { filter: (f) => /\.kml$/i.test(f.name) })
    text = strFromU8(Object.values(parts)[0] ?? new Uint8Array())
  } else text = await file.text()
  let found: Feature[]
  if (from === 'gpx') found = fromGpx(text)
  else if (from === 'kml') found = fromKml(text)
  else {
    let value: { type?: string; features?: Feature[] }
    try {
      value = JSON.parse(text)
    } catch {
      throw new Error('This is not valid GeoJSON.')
    }
    found = value.type === 'FeatureCollection' ? (value.features ?? []) : value.type === 'Feature' ? [value as Feature] : value.type ? [{ type: 'Feature', properties: {}, geometry: value as Shape }] : []
  }
  if (!found.some((f) => f.geometry)) throw new Error('There are no places or routes in this file.')
  return found
}

/** A shape as single points, lines and areas. */
function simple(g: Shape | null): { kind: 'Point' | 'LineString' | 'Polygon'; at: Spot[][] }[] {
  if (!g) return []
  const c = g.coordinates as never
  switch (g.type) {
    case 'Point': return [{ kind: 'Point', at: [[c]] }]
    case 'MultiPoint': return (c as Spot[]).map((p) => ({ kind: 'Point', at: [[p]] }))
    case 'LineString': return [{ kind: 'LineString', at: [c] }]
    case 'MultiLineString': return (c as Spot[][]).map((l) => ({ kind: 'LineString', at: [l] }))
    case 'Polygon': return [{ kind: 'Polygon', at: c }]
    case 'MultiPolygon': return (c as Spot[][][]).map((p) => ({ kind: 'Polygon', at: p }))
    default: return (g.geometries ?? []).flatMap(simple)
  }
}
const esc = (v: unknown) => (typeof v === 'object' ? JSON.stringify(v) : String(v)).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const named = (p: Record<string, unknown>) => p.name ?? p.title ?? p.Name ?? p.NAME
const told = (p: Record<string, unknown>) => p.desc ?? p.description

export function writeMap(features: Feature[], to: string): string {
  if (to === 'geojson' || to === 'json') return `${JSON.stringify({ type: 'FeatureCollection', features }, null, 2)}\n`
  if (to === 'gpx') {
    const facts = (p: Record<string, unknown>) => `${named(p) ? `<name>${esc(named(p))}</name>` : ''}${told(p) ? `<desc>${esc(told(p))}</desc>` : ''}`
    const inside = ([, , ele]: Spot, time?: unknown) => `${ele !== undefined ? `<ele>${ele}</ele>` : ''}${time ? `<time>${esc(time)}</time>` : ''}`
    const points: string[] = []
    const tracks: string[] = []
    for (const { properties: p, geometry } of features) {
      const parts = simple(geometry)
      for (const { at } of parts.filter((x) => x.kind === 'Point')) points.push(`<wpt lat="${at[0][0][1]}" lon="${at[0][0][0]}">${inside(at[0][0], p.time)}${facts(p)}</wpt>`)
      const lines = parts.filter((x) => x.kind !== 'Point').flatMap((x) => x.at)
      const times = p.coordTimes as unknown[] | undefined
      if (lines.length) tracks.push(`<trk>${facts(p)}${lines.map((l, i) => `<trkseg>${l.map((s, n) => `<trkpt lat="${s[1]}" lon="${s[0]}">${inside(s, times && (Array.isArray(times[i]) ? (times[i] as unknown[])[n] : lines.length === 1 ? times[n] : undefined))}</trkpt>`).join('')}</trkseg>`).join('')}</trk>`)
    }
    return `<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="ATA" xmlns="http://www.topografix.com/GPX/1/1">\n${[...points, ...tracks].join('\n')}\n</gpx>\n`
  }
  const spots = (l: Spot[]) => `<coordinates>${l.map((s) => s.slice(0, 3).join(',')).join(' ')}</coordinates>`
  const draw = ({ kind, at }: ReturnType<typeof simple>[number]) =>
    kind === 'Point' ? `<Point>${spots(at[0])}</Point>` : kind === 'LineString' ? `<LineString><tessellate>1</tessellate>${spots(at[0])}</LineString>` : `<Polygon>${at.map((r, i) => `<${i ? 'inner' : 'outer'}BoundaryIs><LinearRing>${spots(r)}</LinearRing></${i ? 'inner' : 'outer'}BoundaryIs>`).join('')}</Polygon>`
  return `<?xml version="1.0" encoding="UTF-8"?>\n<kml xmlns="http://www.opengis.net/kml/2.2">\n<Document>\n${features
    .map(({ properties: p, geometry }) => {
      const parts = simple(geometry).map(draw)
      const extra = Object.entries(p ?? {}).filter(([k, v]) => !/^(name|title|desc|description|coordTimes)$/i.test(k) && v != null)
      return `<Placemark>${named(p) ? `<name>${esc(named(p))}</name>` : ''}${told(p) ? `<description>${esc(told(p))}</description>` : ''}${extra.length ? `<ExtendedData>${extra.map(([k, v]) => `<Data name="${esc(k)}"><value>${esc(v)}</value></Data>`).join('')}</ExtendedData>` : ''}${parts.length > 1 ? `<MultiGeometry>${parts.join('')}</MultiGeometry>` : parts.join('')}</Placemark>`
    })
    .join('\n')}\n</Document>\n</kml>\n`
}

/** One row for each place, or for each point of a route. */
export function mapRows(features: Feature[]): Cell[][] {
  const rows: Cell[][] = [['name', 'kind', 'latitude', 'longitude', 'elevation', 'time', 'description']]
  for (const { properties: p, geometry } of features) {
    const times = p.coordTimes as unknown[] | undefined
    simple(geometry).forEach(({ kind, at }, i, parts) =>
      at.flat().forEach((s, n) => {
        const time = kind === 'Point' ? p.time : times && (Array.isArray(times[i]) ? (times[i] as unknown[])[n] : parts.length === 1 ? times[n] : undefined)
        rows.push([(named(p) as Cell) ?? null, kind === 'Point' ? 'place' : kind === 'LineString' ? 'route' : 'area', s[1], s[0], s[2] ?? null, (time as Cell) ?? null, (told(p) as Cell) ?? null])
      }),
    )
  }
  const used = rows[0].map((_, c) => c < 4 || rows.slice(1).some((r) => r[c] != null))
  return rows.map((r) => r.filter((_, c) => used[c]))
}

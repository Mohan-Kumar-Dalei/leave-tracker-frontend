import { useState } from 'react';
import { BarChart3, Download, PieChart, UsersRound, CalendarDays } from 'lucide-react';
import { DEPTH_X, DEPTH_Y, ShapesChart, box, savePng, shade, shapesMarkup } from './Bars3D';
import { Donut3D } from './Donut3D';
import { SelectBox } from '../../components/ui';

// Target and done, by work type: for everyone a team lead set a target for
// (Broken RSS, say), how much they were given, how much they did and the
// percentage, for one day or the month. Person by person it is either a 3D
// ring of who did how much (point at a slice for the name and numbers) or a
// column each, switched by the person looking; day by day, a column each. The
// columns download as a PNG picture.

const kindOf = (entry) => entry.category || entry.task;
const percent = (done, target) => (target > 0 ? Math.round((done / target) * 100) : null);

// The colour of a bar by how much of its target was done.
const BANDS = [
  [100, '#0e9f6e', '100% or more'],
  [75, '#2f5bea', '75 to 99%'],
  [50, '#f2a93b', '50 to 74%'],
  [0, '#e5484d', 'Under 50%'],
];
const colourFor = (pct) => (pct === null ? '#c3c8d2' : BANDS.find(([floor]) => pct >= floor)[1]);

// A colour for each person in the ring chart.
const PALETTE = [
  '#2f5bea',
  '#0e9f6e',
  '#f2a93b',
  '#e5484d',
  '#8b5cf6',
  '#06b6d4',
  '#ec4899',
  '#84cc16',
  '#f97316',
  '#14b8a6',
  '#6366f1',
  '#eab308',
];
const paletteFor = (index) => {
  const colour = PALETTE[index % PALETTE.length];
  const round = Math.floor(index / PALETTE.length);
  return round ? shade(colour, round % 2 ? -0.25 : 0.3) : colour;
};

const LEAN = (40 * Math.PI) / 180;
const shortName = (text) => (text.length > 18 ? `${text.slice(0, 17)}…` : text);

// The shapes of the chart, `width` wide: a standing column (in 3D) for each
// person or day, as tall as what was done, with a dark line at the target and
// the percentage above. The column is coloured by how much of the target was
// done, or, given `colours` (people, matching the ring), the percentage is. Names too long for their column lean over. Each
// column's shapes carry its index, for pointing at it.
function targetShapes({ rows, width, top = 0, colours = null }) {
  const most = Math.max(1, ...rows.map((row) => Math.max(row.target, row.done)));
  const shapes = [];
  const chart = 170;
  const labels = rows.map((row) => shortName(row.label));
  const longest = Math.max(0, ...labels.map((text) => text.length * 6.2));
  const lean = rows.length > 0 && labels.some((text) => text.length * 6.2 > width / rows.length - 6);
  // Room on the left for the first leaning name.
  const pad = lean ? Math.max(0, Math.round(longest * Math.cos(LEAN) - width / rows.length / 2)) : 0;
  const slot = (width - pad) / Math.max(1, rows.length);
  const column = Math.max(6, Math.min(34, slot * 0.55));
  const floor = top + 40 + chart;
  shapes.push({ kind: 'line', x1: pad, y1: floor + 0.5, x2: width, y2: floor + 0.5 });
  rows.forEach((row, index) => {
    const x = pad + index * slot + (slot - column - DEPTH_X) / 2;
    const middle = x + (column + DEPTH_X) / 2;
    const done = row.done > 0 ? Math.max(3, (chart * row.done) / most) : 0;
    const target = (chart * row.target) / most;
    if (done)
      shapes.push(
        ...box(x, floor - done, column, done, colours ? colours[index] : colourFor(row.pct)).map((shape) => ({ ...shape, id: index })),
      );
    if (row.target > 0) {
      shapes.push({
        kind: 'line',
        x1: x - 3,
        y1: floor - target,
        x2: x + column + DEPTH_X + 2,
        y2: floor - target,
        tone: 'ink',
        width: 2,
        id: index,
      });
    }
    if (row.pct !== null && slot >= 20) {
      shapes.push({
        kind: 'text',
        x: middle,
        y: floor - Math.max(done + DEPTH_Y, target) - 8,
        text: `${row.pct}%`,
        tone: 'muted',
        // With a colour for each person, the percentage shows how they did.
        ...(colours ? { color: colourFor(row.pct), weight: 600 } : {}),
        size: slot >= 34 ? 11 : 9,
        anchor: 'middle',
        id: index,
      });
    }
    if (lean)
      shapes.push({
        kind: 'text',
        x: middle + 4,
        y: floor + 14,
        text: labels[index],
        tone: 'ink',
        size: 11,
        anchor: 'end',
        rotate: -40,
        id: index,
      });
    else if (slot >= 14 || index % 2 === 0)
      shapes.push({ kind: 'text', x: middle, y: floor + 16, text: labels[index], tone: 'muted', size: 11, anchor: 'middle', id: index });
    shapes.push({ kind: 'hit', x: pad + index * slot, y: top, w: slot, h: floor - top + 20, id: index });
  });
  return { shapes, height: lean ? Math.ceil(floor + 18 + longest * Math.sin(LEAN)) : floor + 26, floor };
}

// The chart as a PNG: a title, the totals, the key, then the chart.
function download({ title, subtitle, totals, rows, vertical }) {
  const width = 760;
  const inner = width - 64 - DEPTH_X;
  const top = 128;
  const drawn = targetShapes({ rows, width: inner, top: DEPTH_Y, colours: vertical ? null : rows.map((_, index) => paletteFor(index)) });
  const height = top + drawn.height + 28;
  const esc = (text) => String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const key = [...BANDS.map(([, colour, label]) => ({ colour, label })), { colour: null, label: 'Target' }];
  let x = 32;
  const keyMarkup = key
    .map(({ colour, label }) => {
      const mark = colour
        ? `<rect x="${x}" y="98" width="10" height="10" rx="2" fill="${colour}"/>`
        : `<line x1="${x}" y1="103" x2="${x + 12}" y2="103" stroke="#12141a" stroke-width="2"/>`;
      const out = `${mark}<text x="${x + 16}" y="107" font-size="12" fill="#626979">${esc(label)}</text>`;
      x += 26 + label.length * 6.4;
      return out;
    })
    .join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" font-family="Inter, 'Segoe UI', Arial, sans-serif">
<rect width="100%" height="100%" fill="#ffffff"/>
<text x="32" y="46" font-size="22" font-weight="700" fill="#12141a">${esc(title)}</text>
<text x="32" y="72" font-size="14" fill="#626979">${esc(subtitle)} · ${esc(totals)}</text>
${keyMarkup}
<g transform="translate(32 ${top})">${shapesMarkup(drawn.shapes)}</g>
</svg>`;
  return savePng(svg, width, height, `${title} ${subtitle} ${vertical ? 'by day' : 'by person'}`);
}

export function TargetReport({ sheet, period, date, when }) {
  const kinds = [...new Set(sheet.entries.map(kindOf))].sort((a, b) => a.localeCompare(b));
  const [kind, setKind] = useState('all');
  const [view, setView] = useState('people');
  const [active, setActive] = useState(null);
  const [chart, setChart] = useState('circle');
  const shownKind = kind === 'all' || kinds.includes(kind) ? kind : 'all';
  const byDays = period === 'month' && view === 'days';
  const circle = !byDays && chart === 'circle';

  // Work with a target, of this kind, on the day or the month up to today.
  const given = sheet.entries.filter(
    (entry) =>
      (entry.target ?? 0) > 0 &&
      (shownKind === 'all' || kindOf(entry) === shownKind) &&
      (period === 'day' ? entry.date === date : entry.date <= sheet.today),
  );
  const names = new Map(sheet.people.map((person) => [person.id, person.name]));
  const add = (map, key, label, entry) => {
    const row = map.get(key) ?? { label, target: 0, done: 0 };
    row.target += entry.target ?? 0;
    row.done += entry.achieved ?? 0;
    map.set(key, row);
  };
  const people = new Map();
  const days = new Map();
  for (const entry of given) {
    add(people, entry.user, names.get(entry.user) ?? 'Someone', entry);
    add(days, entry.date, String(Number(entry.date.slice(8))), entry);
  }
  const finish = (row) => ({ ...row, pct: percent(row.done, row.target) });
  const rows = byDays
    ? [...days.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([, row]) => finish(row))
    : [...people.values()].map(finish).sort((a, b) => b.target - a.target || a.label.localeCompare(b.label));
  const target = given.reduce((sum, entry) => sum + (entry.target ?? 0), 0);
  const done = given.reduce((sum, entry) => sum + (entry.achieved ?? 0), 0);
  const pct = percent(done, target);
  const title = `${shownKind === 'all' ? 'All work' : shownKind}: target and done`;
  // The person pointed at, in the ring and the columns alike.
  const shown = active !== null && active < rows.length ? active : null;
  const colours = rows.map((_, index) => paletteFor(index));
  const totals = `${people.size} ${people.size === 1 ? 'person' : 'people'} · target ${target} · done ${done}${pct === null ? '' : ` · ${pct}%`}`;

  return (
    <section className="relative overflow-hidden rounded-xl border border-line bg-surface p-4 shadow-card sm:p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-base font-semibold">Target and done</h3>
          <p className="mt-0.5 text-xs text-muted">Everyone given a target, {when}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <SelectBox aria-label="Work type" value={shownKind} onChange={(event) => setKind(event.target.value)}>
            <option value="all">All work</option>
            {kinds.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </SelectBox>
          {!byDays && (
            <div role="group" aria-label="Chart" className="inline-flex rounded-lg border border-line bg-surface p-0.5">
              {[
                ['circle', 'Circle', PieChart],
                ['bars', 'Bars', BarChart3],
              ].map(([key, label, Icon]) => (
                <button
                  key={key}
                  type="button"
                  aria-pressed={chart === key}
                  onClick={() => {
                    setChart(key);
                    setActive(null);
                  }}
                  className={`inline-flex h-7 items-center gap-1 rounded-md px-2.5 text-xs font-medium ${
                    chart === key ? 'bg-accent-soft text-accent' : 'text-muted hover:text-ink'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                  {label}
                </button>
              ))}
            </div>
          )}
          {period === 'month' && (
            <div role="group" aria-label="Show by" className="inline-flex rounded-lg border border-line bg-surface p-0.5">
              {[
                ['people', 'People', UsersRound],
                ['days', 'Days', CalendarDays],
              ].map(([key, label, Icon]) => (
                <button
                  key={key}
                  type="button"
                  aria-pressed={view === key}
                  onClick={() => setView(key)}
                  className={`inline-flex h-7 items-center gap-1 rounded-md px-2.5 text-xs font-medium ${
                    view === key ? 'bg-accent-soft text-accent' : 'text-muted hover:text-ink'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                  {label}
                </button>
              ))}
            </div>
          )}
          {rows.length > 0 && (
            <button
              type="button"
              aria-label="Download the chart"
              title="Download the chart as a picture (PNG)"
              onClick={() => download({ title, subtitle: when, totals, rows, vertical: byDays })}
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-line bg-surface px-2 text-xs font-medium text-muted hover:text-ink"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              PNG
            </button>
          )}
        </div>
      </div>

      <dl className="mb-5 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {[
          ['People given a target', people.size, 'text-ink'],
          ['Target', target, 'text-ink'],
          ['Done', done, 'text-ink'],
          [
            'Done %',
            pct === null ? '—' : `${pct}%`,
            pct === null
              ? 'text-muted'
              : pct >= 100
                ? 'text-approved'
                : pct >= 75
                  ? 'text-accent'
                  : pct >= 50
                    ? 'text-pending'
                    : 'text-rejected',
          ],
        ].map(([label, value, colour]) => (
          <div key={label} className="rounded-lg bg-sunken px-3 py-2.5">
            <dt className="text-xs text-muted">{label}</dt>
            <dd className={`mt-0.5 text-xl font-semibold tabular-nums ${colour}`}>{value}</dd>
          </div>
        ))}
      </dl>

      {rows.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted">No targets set {period === 'day' ? 'for this day' : 'this month'} yet.</p>
      ) : (
        <>
          {circle ? (
            <Donut3D
              key={`${shownKind}|${period}|${date}`}
              label={`${title}: who did how much`}
              active={shown}
              onActive={setActive}
              center={{ value: done || target, caption: done ? 'done' : 'target' }}
              items={rows.map((row, index) => ({
                label: row.label,
                value: done ? row.done : row.target,
                colour: colours[index],
                detail: `${row.done} of ${row.target}${row.pct === null ? '' : ` · ${row.pct}%`}`,
              }))}
            />
          ) : (
            <ShapesChart
              key={`${shownKind}|${byDays ? 'days' : 'people'}|${period}|${date}`}
              vertical
              label={`${title}, ${byDays ? 'by day' : 'by person'}`}
              active={shown}
              onActive={setActive}
              build={(width) => targetShapes({ rows, width, top: DEPTH_Y, colours: byDays ? null : colours })}
            />
          )}
          {!circle && (
            <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted" aria-label="Key">
              {!byDays && <li className="font-medium">Percentage:</li>}
              {BANDS.map(([, colour, label]) => (
                <li key={label} className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-sm" style={{ background: colour }} aria-hidden="true" />
                  {label}
                </li>
              ))}
              <li className="inline-flex items-center gap-1.5">
                <span className="h-0.5 w-3 rounded bg-ink" aria-hidden="true" />
                Target
              </li>
            </ul>
          )}
        </>
      )}
    </section>
  );
}

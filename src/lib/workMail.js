// The table in the "work details" mail, drawn here before the mail goes. The
// server builds the mail itself from what was saved (services/workMail.js
// there); keep the two alike.
const FIRST = [
  ['No. of Fixed', /^fixed$/i],
  ['No. of Integration Fixed', /^integration fixed$/i],
  ['No. of Highlight to tech', /^highlight(ed)? to tech\b/i],
];
const LAST = [
  ['Pending', /^pending\b/i],
  ['Other issue', /^other issues?$/i],
];
const USUAL = [...FIRST, ...LAST];
const rowOf = (label) => USUAL.find(([, words]) => words.test(label.trim()))?.[0] ?? `No. of ${label.trim()}`;

const isDone = (entry) => (entry.achieved ?? null) !== null || (entry.breakdown ?? []).some((line) => line.count > 0);

// The work's name as it was picked, with its piece when it has one.
const nameOf = (entry) =>
  entry.category && entry.category.toLowerCase() !== entry.task.toLowerCase() ? `${entry.category} - ${entry.task}` : entry.task;

export function workTable({ entries, counts = [], notes = [] }) {
  const columns = entries.filter(isDone).map((entry) => ({
    name: nameOf(entry),
    total: entry.achieved ?? entry.breakdown.reduce((sum, line) => sum + line.count, 0),
    lines: entry.breakdown ?? [],
  }));
  // Nothing done on any sheet is nothing to mail, whatever else was counted.
  if (!columns.length) return null;
  if (counts.length) columns.push({ name: 'Other counts', total: null, lines: counts });

  const numbers = columns.map(({ lines }) => {
    const byRow = new Map();
    for (const line of lines) {
      const key = rowOf(line.label).toLowerCase();
      byRow.set(key, (byRow.get(key) ?? 0) + line.count);
    }
    return byRow;
  });
  const extra = new Map();
  for (const line of columns.flatMap((column) => column.lines)) {
    const label = rowOf(line.label);
    if (USUAL.some(([usual]) => usual === label) || extra.has(label.toLowerCase())) continue;
    extra.set(label.toLowerCase(), label);
  }
  const labels = [...FIRST.map(([label]) => label), ...extra.values(), ...LAST.map(([label]) => label)];
  return {
    label: 'Work Name',
    columns: columns.map((column) => column.name),
    rows: [
      { label: 'Total Number', values: columns.map((column) => column.total ?? '-') },
      ...labels.map((label) => ({ label, values: numbers.map((byRow) => byRow.get(label.toLowerCase()) ?? 0) })),
    ],
    note: notes.join(', '),
  };
}

// Counts added to what is already there, label by label, as the server does.
export function addCounts(saved = [], more = []) {
  const totals = new Map(saved.map((line) => [line.label.toLowerCase(), { ...line }]));
  for (const line of more) {
    const key = line.label.trim().toLowerCase();
    const was = totals.get(key);
    totals.set(key, { label: was?.label ?? line.label.trim(), count: (was?.count ?? 0) + line.count });
  }
  return [...totals.values()];
}

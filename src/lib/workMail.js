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

// One piece of work in the table: its name, how many in all, then what came of
// it, the way the day's comment tells it.
function workRows({ name, total, lines }) {
  const numbers = new Map();
  for (const line of lines) {
    const label = rowOf(line.label);
    const key = label.toLowerCase();
    numbers.set(key, { label: numbers.get(key)?.label ?? label, value: (numbers.get(key)?.value ?? 0) + line.count });
  }
  const take = (label) => {
    const found = numbers.get(label.toLowerCase());
    numbers.delete(label.toLowerCase());
    return found;
  };
  const first = FIRST.map(([label]) => take(label)).filter(Boolean);
  const last = LAST.map(([label]) => take(label)).filter(Boolean);
  return {
    label: 'Work Name',
    name,
    rows: [...(total === null ? [] : [{ label: 'Total Number', value: total }]), ...first, ...numbers.values(), ...last],
  };
}

export function workTable({ entries, counts = [], notes = [] }) {
  const works = entries.filter(isDone).map((entry) =>
    workRows({
      name: nameOf(entry),
      total: entry.achieved ?? entry.breakdown.reduce((sum, line) => sum + line.count, 0),
      lines: entry.breakdown ?? [],
    }),
  );
  // Nothing done is nothing to mail, whatever else was counted.
  if (!works.length) return null;
  if (counts.length) works.push(workRows({ name: 'Other counts', total: null, lines: counts }));
  return { works, note: notes.join(', ') };
}

// The same with every value as text, as the mail and the table in boxes hold it.
export const asText = (table) => ({
  ...table,
  works: table.works.map((work) => ({ ...work, rows: work.rows.map((row) => ({ label: row.label, value: String(row.value) })) })),
});

// Mails sent before 21 Dec 2026 had Pending and Other issue under every work,
// at 0. Those rows are left out, so such a mail still matches its day's work.
const isFiller = (row) => row.value === '0' && LAST.some(([label]) => label === row.label);
const unfilled = (table) =>
  table && { ...table, works: table.works.map((work) => ({ ...work, rows: work.rows.filter((row) => !isFiller(row)) })) };
export const sentMail = (mail) =>
  mail?.made?.works.some((work) => work.rows.some(isFiller)) ? { ...mail, made: unfilled(mail.made), sheet: unfilled(mail.sheet) } : mail;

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

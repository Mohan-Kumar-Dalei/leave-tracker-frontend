import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ExternalLink, Plus, Search, Trash2, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Button, Field, FormError, IconButton, SelectBox, TextInput, inputClass } from '../../components/ui';
import { api } from '../../lib/api';
import { useToast } from '../../lib/toast';
import { addCounts, asText, sentMail, workTable } from '../../lib/workMail';

/* One person's day: their pieces of work, each with the target (for a lead),
   what was achieved and what came of it, all saved by the one Save next to
   "Add other work". The Mail tab (WorkMailTab.jsx) works on the same day. */

const signed = (value) => (value > 0 ? `+${value}` : String(value));

// What usually comes of the team's work, offered when counting it.
const OUTCOMES = [
  'Fixed',
  'Unique',
  'Not Unique',
  'Integration Fixed',
  'Highlight to tech team',
  'Working fine',
  'Webpage issue',
  "Can't be fixed",
  'Pending (doubt)',
  'Already existing',
  'Integrated',
  'Other issue',
];

// Where the work is done (a Google Sheet or a Contify admin page), as a link.
function WorkSource({ entry }) {
  if (!entry?.sourceName && !entry?.sourceUrl) return null;
  const name = entry.sourceName || 'Open the sheet';
  return entry.sourceUrl ? (
    <a
      href={entry.sourceUrl}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex items-center gap-1 font-medium text-accent hover:underline"
    >
      {name}
      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
    </a>
  ) : (
    <span>Work in {name}</span>
  );
}

// The kind of work and its piece, as one name: "Sourcing › Sourcing Error Report".
export const workName = (entry) =>
  entry.category && entry.category.toLowerCase() !== entry.task.toLowerCase() ? `${entry.category} › ${entry.task}` : entry.task;

// The choices for what came of a piece of work: the list its work type's
// leads keep (Broken RSS: Fixed, Webpage Issue...), or the usual ones until
// they set one.
const outcomesFor = (entry, types = []) => {
  const kind = (entry?.category || entry?.task || '').toLowerCase();
  const list = types.find((type) => type.name.toLowerCase() === kind)?.outcomes ?? [];
  return list.length ? list : OUTCOMES;
};

// A box to type into that lists the matching choices under it; a choice is
// picked by a click, or with the arrow keys and Enter.
function OutcomePicker({ value, options, onChange, invalid }) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const words = value.trim().toLowerCase();
  const exact = options.some((option) => option.toLowerCase() === words);
  const shown = exact || !words ? options : options.filter((option) => option.toLowerCase().includes(words));
  const choose = (option) => {
    onChange(option);
    setOpen(false);
  };
  return (
    <div>
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-muted" aria-hidden="true" />
        <input
          value={value}
          maxLength={40}
          role="combobox"
          aria-expanded={open}
          aria-autocomplete="list"
          aria-label="What came of it"
          placeholder="Search, e.g. Fixed"
          onFocus={() => {
            setOpen(true);
            setActive(0);
          }}
          onBlur={() => setOpen(false)}
          onChange={(event) => {
            onChange(event.target.value);
            setOpen(true);
            setActive(0);
          }}
          onKeyDown={(event) => {
            if (event.key === 'ArrowDown') {
              event.preventDefault();
              setOpen(true);
              setActive((at) => Math.min(shown.length - 1, at + 1));
            } else if (event.key === 'ArrowUp') {
              event.preventDefault();
              setActive((at) => Math.max(0, at - 1));
            } else if (event.key === 'Enter' && open && shown[active]) {
              event.preventDefault();
              choose(shown[active]);
            } else if (event.key === 'Escape') {
              setOpen(false);
            }
          }}
          className={`${inputClass(invalid)} h-9! pl-8!`}
        />
      </div>
      {open && (
        <ul role="listbox" className="mt-1 max-h-44 overflow-y-auto rounded-lg border border-line bg-surface py-1 shadow-card">
          {shown.length === 0 && <li className="px-3 py-1.5 text-sm text-muted">Not in the list for this work</li>}
          {shown.map((option, index) => (
            <li
              key={option}
              role="option"
              aria-selected={index === active}
              onMouseDown={(event) => {
                event.preventDefault();
                choose(option);
              }}
              onMouseEnter={() => setActive(index)}
              className={`cursor-pointer px-3 py-1.5 text-sm ${index === active ? 'bg-accent-soft text-accent' : ''}`}
            >
              {option}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

const inList = (options, label) => options.find((option) => option.toLowerCase() === label.trim().toLowerCase());
const badCount = (value) => value.trim() === '' || Number.isNaN(Number(value)) || Number(value) < 0 || Number(value) > 100000;

// What came of the work: lines of a name and a count. They add to what is
// saved already, which shows above them as plain text, and go into the day's
// comment. The name is picked from the list for the work's type.
function Counts({ saved = [], options, lines, onChange, error, fromComment = false }) {
  const counted = saved.filter((line) => line.count > 0);
  return (
    <div className="mt-3 rounded-lg border border-line bg-sunken/60 p-3">
      <p className="text-[13px] font-semibold">What came of it</p>
      <p className="mt-0.5 mb-2 text-sm text-muted">
        {counted.length
          ? `Saved: ${counted.map((line) => `${line.label} ${line.count}`).join(', ')}`
          : 'Nothing counted yet, like Fixed 46 or Working fine 22.'}
      </p>
      <ul className="space-y-2">
        {lines.map((line, index) => (
          // eslint-disable-next-line react/no-array-index-key
          <li key={index} className="flex items-start gap-2">
            <div className="min-w-0 flex-1">
              <OutcomePicker
                value={line.label}
                options={options}
                invalid={Boolean(error) && !inList(options, line.label)}
                onChange={(label) => onChange(lines.map((item, i) => (i === index ? { ...item, label } : item)))}
              />
            </div>
            <div className="w-24 shrink-0">
              <input
                value={line.count}
                inputMode="numeric"
                aria-label={`How many ${line.label || ''}`.trim()}
                placeholder="0"
                onChange={(event) => onChange(lines.map((item, i) => (i === index ? { ...item, count: event.target.value } : item)))}
                className={`${inputClass(error && badCount(line.count))} h-9! text-right tabular-nums`}
              />
            </div>
            <IconButton label={`Remove ${line.label || 'this line'}`} onClick={() => onChange(lines.filter((_, i) => i !== index))}>
              <X className="h-4 w-4" />
            </IconButton>
          </li>
        ))}
      </ul>
      {error && <p className="mt-2 text-sm text-rejected">{error}</p>}
      {/* Once the day has a custom comment, its counts come from there. */}
      {fromComment ? (
        <p className="mt-1 text-[13px] text-muted">These counts come from your custom comment for the day. Change them there.</p>
      ) : (
        <button
          type="button"
          onClick={() => onChange([...lines, { label: '', count: '' }])}
          className="mt-2 inline-flex items-center gap-1 text-sm font-medium text-accent hover:underline"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          Add a line
        </button>
      )}
    </div>
  );
}

// What someone may do with a piece of work (a new one has no `entry`). Work
// they added themselves (no lead set its target) is theirs to set and remove;
// work a lead assigned is the lead's.
function rightsTo(entry, person, day, today) {
  const own = person.canFill && !person.canLead && (!entry || !entry.targetBy || entry.targetBy === person.id);
  return { own, mayTarget: person.canLead || own, mayFill: person.canFill && day.date <= today };
}

// One piece of work to fill in. `draft` holds only what was typed and is not
// saved yet; `set` changes it.
function WorkCard({ entry, draft, set, errors = {}, person, day, today, assigners, types, fromComment, onDrop }) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const { own, mayTarget, mayFill } = rightsTo(entry, person, day, today);
  const saved = entry?.achieved ?? null;
  const target = draft.target ?? (entry ? String(entry.target ?? 0) : '');
  const achieved = draft.achieved?.trim() ? Number(draft.achieved) : saved;
  const gap = achieved !== null && target.trim() !== '' ? achieved - Number(target) : NaN;
  const difference = Number.isNaN(gap) ? null : gap;
  // Who set this target, said under it.
  const setBy = !entry?.targetBy
    ? entry && own && entry.target > 0
      ? 'Your own target'
      : null
    : entry.targetBy === person.id
      ? 'Set by you'
      : `Set by ${assigners[entry.targetBy] ?? 'your lead'}`;
  const remove = useMutation({
    mutationFn: () => api.delete(`/work/entries/${entry.id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['work'] });
      toast.success('Removed');
    },
    onError: (issue) => toast.error('Could not remove it', issue.message),
  });
  const piece = entry?.category && entry.category.toLowerCase() !== entry.task.toLowerCase();
  const chip = (
    <span
      className={`min-w-12 rounded-md px-2 py-1 text-center text-sm font-semibold tabular-nums ${
        difference === null ? 'bg-sunken text-muted' : difference < 0 ? 'bg-rejected-soft text-rejected' : 'bg-approved-soft text-approved'
      }`}
      title="Achieved minus target"
    >
      {difference === null ? '—' : signed(difference)}
    </span>
  );

  return (
    <div
      role="group"
      aria-label={entry ? workName(entry) : 'Other work'}
      className="mt-3 rounded-xl border border-line bg-surface p-3 sm:p-4"
    >
      {entry ? (
        <div className="mb-3 flex items-start gap-2">
          <div className="min-w-0 flex-1">
            {piece && <p className="text-[11px] font-medium tracking-wide text-muted uppercase">{entry.category}</p>}
            <p className="leading-snug font-semibold [overflow-wrap:anywhere]">{entry.task}</p>
            <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted">
              {setBy && <span>{setBy}</span>}
              {setBy && (entry.sourceUrl || entry.sourceName) && <span aria-hidden="true">·</span>}
              <WorkSource entry={entry} />
            </p>
          </div>
          {chip}
          {mayTarget && (
            <IconButton label={`Remove ${workName(entry)}`} onClick={() => remove.mutate()} disabled={remove.isPending} className="-my-1">
              <Trash2 className="h-4 w-4" />
            </IconButton>
          )}
        </div>
      ) : (
        <>
          <div className="mb-2 flex items-center gap-2">
            <p className="flex-1 text-sm font-semibold">Other work</p>
            {chip}
            <IconButton label="Leave this out" onClick={onDrop} className="-my-1">
              <X className="h-4 w-4" />
            </IconButton>
          </div>
          <div className="mb-3 grid gap-3 sm:grid-cols-2">
            <Field
              label="Work"
              hint={types.length ? undefined : 'No work types for this department yet. The assistant manager adds them under Work types.'}
              error={errors.category}
            >
              {(id) => (
                <SelectBox
                  id={id}
                  className="w-full"
                  error={errors.category}
                  value={draft.category ?? ''}
                  onChange={(event) => set({ category: event.target.value })}
                >
                  <option value="">Pick the work</option>
                  {types.map((type) => (
                    <option key={type.id} value={type.name}>
                      {type.name}
                    </option>
                  ))}
                </SelectBox>
              )}
            </Field>
            <TextInput
              label="Piece of it (optional)"
              placeholder="Sourcing Error Report"
              maxLength={60}
              error={errors.task}
              value={draft.task ?? ''}
              onChange={(event) => set({ task: event.target.value })}
            />
          </div>
        </>
      )}
      <div className="grid grid-cols-3 gap-3">
        <TextInput
          label="Target"
          inputMode="decimal"
          disabled={!mayTarget}
          error={errors.target}
          value={target}
          onChange={(event) => set({ target: event.target.value })}
        />
        {/* Starts empty: what was saved shows under it, and a new number replaces it. */}
        <TextInput
          label="Achieved"
          inputMode="decimal"
          disabled={!mayFill}
          placeholder={saved !== null ? String(saved) : undefined}
          hint={day.date > today ? 'On the day' : saved !== null ? `Saved: ${saved}` : undefined}
          error={errors.achieved}
          value={draft.achieved ?? ''}
          onChange={(event) => set({ achieved: event.target.value })}
        />
        <TextInput
          label="OT"
          inputMode="decimal"
          disabled={!mayFill}
          error={errors.overtime}
          value={draft.overtime ?? (entry?.overtime ? String(entry.overtime) : '')}
          onChange={(event) => set({ overtime: event.target.value })}
        />
      </div>
      {mayFill && (entry || draft.category) && (
        <Counts
          saved={entry?.breakdown}
          options={outcomesFor(entry ?? { category: draft.category }, types)}
          lines={draft.lines ?? []}
          onChange={(lines) => set({ lines })}
          error={errors.lines}
          fromComment={fromComment}
        />
      )}
    </div>
  );
}

/* What was typed and is not saved yet, kept by person and day while the app
   is open, so looking at another tab or day does not lose it. */
const kept = new Map();
const NOTHING = { changes: {}, extras: [], mail: {} };
let nextKey = 1;

// A row added and left empty; it is not work, so Save passes over it.
const isBlank = (draft) =>
  !draft.category && ![draft.task, draft.target, draft.achieved, draft.overtime].some((value) => value?.trim()) && !draft.lines?.length;

const isCount = (value) => value.trim() === '' || !badCount(value);

// What is wrong with one piece of work, by field; empty when all is well.
function problemsWith(draft, entry, { types, taken }) {
  const found = {};
  for (const [field, label] of [
    ['target', 'The target'],
    ['achieved', 'Achieved'],
    ['overtime', 'OT'],
  ]) {
    if (draft[field] !== undefined && !isCount(draft[field])) found[field] = `${label} must be a number from 0 to 100000.`;
  }
  if (!entry) {
    if (!draft.category) found.category = 'Pick the work from this list.';
    else if (taken.has((draft.task?.trim() || draft.category).toLowerCase())) {
      found.task = 'This work is on the day already. Give this piece a name of its own.';
    }
  }
  const options = outcomesFor(entry ?? { category: draft.category }, types);
  for (const line of draft.lines ?? []) {
    if (!line.label.trim() || badCount(line.count)) found.lines = 'Give every line a name and a count of 0 or more.';
    else if (!inList(options, line.label)) {
      found.lines ??= `Pick "${line.label.trim()}" from the list, or ask your team lead to add it.`;
    }
  }
  return found;
}

// The fields that were typed, as the server takes them; null when none were.
function fieldsOf(draft, entry, rights, types) {
  const fields = {};
  if (rights.mayTarget && draft.target?.trim() && (!entry || Number(draft.target) !== entry.target)) fields.target = Number(draft.target);
  if (rights.mayFill) {
    if (draft.achieved?.trim()) fields.achieved = Number(draft.achieved);
    if (draft.overtime !== undefined && Number(draft.overtime) !== (entry?.overtime ?? 0)) fields.overtime = Number(draft.overtime);
    const options = outcomesFor(entry ?? { category: draft.category }, types);
    const lines = (draft.lines ?? []).filter((line) => line.label.trim() && !badCount(line.count));
    // Written the way the list has it.
    if (lines.length) {
      fields.addBreakdown = lines.map((line) => ({ label: inList(options, line.label) ?? line.label.trim(), count: Number(line.count) }));
    }
  }
  if (!entry) return { category: draft.category, task: draft.task?.trim() || draft.category, ...fields };
  // A line still being written counts too, so Save says what is missing in it.
  return Object.keys(fields).length || draft.lines?.length ? { task: entry.task, ...fields } : null;
}

// The day as it will be once saved, for the mail's preview.
const merged = (entry, fields) =>
  fields
    ? {
        ...entry,
        category: entry?.category ?? fields.category,
        task: entry?.task ?? fields.task ?? 'Other work',
        achieved: fields.achieved ?? entry?.achieved ?? null,
        breakdown: addCounts(entry?.breakdown, fields.addBreakdown),
      }
    : entry;

// One person's day being filled in: what was typed, what is wrong with it and
// the save. `mailing` (the Mail tab) sends the work details with the same save.
export function useDay({ person, day, today, entries, types = [], dayNote = null, mailing = false, savedHint }) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const place = `${person.id}|${day.date}`;
  const [draft, setDraft] = useState(() => kept.get(place) ?? NOTHING);
  const [errors, setErrors] = useState({});
  const [problem, setProblem] = useState('');
  useEffect(() => {
    if (draft === NOTHING) kept.delete(place);
    else kept.set(place, draft);
  }, [draft, place]);

  const { data: info } = useQuery({
    queryKey: ['work-mail', day.date],
    queryFn: () => api.get(`/work/mail?date=${day.date}`),
    enabled: mailing,
  });

  // Typing clears what was wrong with that piece of work.
  const clear = (key) => {
    setErrors((now) => ({ ...now, [key]: undefined }));
    setProblem('');
  };
  const setEntry = (id, change) => {
    clear(id);
    setDraft((now) => ({ ...now, changes: { ...now.changes, [id]: { ...now.changes[id], ...change } } }));
  };
  const setExtra = (key, change) => {
    clear(key);
    setDraft((now) => ({ ...now, extras: now.extras.map((item) => (item.key === key ? { ...item, ...change } : item)) }));
  };
  const setMail = (change) => {
    clear('mail');
    setDraft((now) => ({ ...now, mail: { ...now.mail, ...change } }));
  };

  const rows = [
    ...entries.map((entry) => ({ key: entry.id, entry, draft: draft.changes[entry.id] ?? {} })),
    ...draft.extras.map((extra) => ({ key: extra.key, entry: null, draft: extra })),
  ].map((row) => ({ ...row, fields: fieldsOf(row.draft, row.entry, rightsTo(row.entry, person, day, today), types) }));
  const filled = rows.filter((row) => row.entry || !isBlank(row.draft));
  const changes = filled.map((row) => row.fields).filter(Boolean);

  const table = mailing
    ? workTable({ entries: filled.map((row) => merged(row.entry, row.fields)), counts: dayNote?.counts ?? [], notes: dayNote?.notes ?? [] })
    : null;
  // `sheet` is the mail's table changed by hand: just now, or in the last mail.
  // `from` is the table My work made when the changing began.
  // Work added or changed since the last mail starts the table afresh, so none
  // of it is left out.
  const sent = sentMail(info?.sent);
  const made = table && asText(table);
  const same = (one, two) => JSON.stringify(one) === JSON.stringify(two);
  const renewed = Boolean(sent?.sheet && sent.made && made && !('sheet' in draft.mail) && !same(made, sent.made));
  // The words start from what was mailed last for this day, as the table does.
  const words = sent?.message ?? info?.message ?? '';
  const mail = {
    to: [],
    cc: [],
    subject: '',
    ...info,
    message: words,
    ...(sent?.sheet && !renewed ? { sheet: { now: sent.sheet, from: sent.made ? JSON.stringify(sent.made) : null, mailed: true } } : {}),
    ...draft.mail,
  };

  // A mail that went is sent again only once something in it is different.
  const plain = (subject) => subject.replace(/^(re:\s*)+/i, '').trim();
  const typed = draft.mail;
  const asSent =
    Boolean(sent?.made && made) &&
    sent.status !== 'failed' &&
    !changes.length &&
    same(made, sent.made) &&
    same(mail.sheet?.now ?? made, sent.sheet ?? sent.made) &&
    (!typed.to || same([...typed.to].sort(), [...sent.to].sort())) &&
    (!typed.cc || same([...typed.cc].sort(), [...sent.cc].sort())) &&
    (typed.subject === undefined || [sent.subject, info.subject].some((subject) => plain(subject) === plain(typed.subject))) &&
    (typed.message === undefined || typed.message.trim() === words.trim());

  const save = useMutation({
    mutationFn: () =>
      api.put('/work/day', {
        user: person.id,
        date: day.date,
        entries: changes,
        ...(mailing
          ? { mail: { to: mail.to, cc: mail.cc, subject: mail.subject.trim(), message: mail.message.trim(), sheet: mail.sheet?.now } }
          : {}),
      }),
    onSuccess: ({ entries: saved, mail: sent }) => {
      // Shown at once from the answer; the rest of the sheet follows.
      queryClient.setQueriesData({ queryKey: ['work'] }, (sheet) => {
        if (!Array.isArray(sheet?.entries) || sheet.month !== day.date.slice(0, 7)) return sheet;
        if (!sheet.people?.some((item) => item.id === person.id)) return sheet;
        const byId = new Map(saved.map((entry) => [entry.id, entry]));
        const had = new Set(sheet.entries.map((entry) => entry.id));
        return {
          ...sheet,
          entries: [...sheet.entries.map((entry) => byId.get(entry.id) ?? entry), ...saved.filter((entry) => !had.has(entry.id))],
        };
      });
      if (sent) queryClient.setQueryData(['work-mail', day.date], (now) => now && { ...now, to: sent.to, cc: sent.cc, sent });
      // What was written for the mail waits for the Mail tab.
      setDraft((now) => (sent || !Object.keys(now.mail).length ? NOTHING : { ...NOTHING, mail: now.mail }));
      setErrors({});
      queryClient.invalidateQueries({ queryKey: ['work'] });
      if (sent) toast.success(saved.length ? 'Saved, and the mail is on its way' : 'The mail is on its way', `To ${sent.to.join(', ')}`);
      else toast.success('Saved', savedHint);
    },
    onError: (issue) => setProblem(issue.message),
  });

  const submit = () => {
    if (save.isPending) return false;
    const taken = new Set(entries.map((entry) => entry.task.toLowerCase()));
    const found = {};
    for (const row of filled) {
      const wrong = problemsWith(row.draft, row.entry, { types, taken });
      if (Object.keys(wrong).length) found[row.key] = wrong;
      if (!row.entry && row.draft.category) taken.add((row.draft.task?.trim() || row.draft.category).toLowerCase());
    }
    if (mailing) {
      const wrong = {
        ...(mail.to.length ? {} : { to: 'Add at least one person in To.' }),
        ...(mail.subject.trim().length >= 3 ? {} : { subject: 'Write a subject.' }),
        ...(mail.message.trim().length >= 2 ? {} : { message: 'Write a line for the mail.' }),
        ...(!mail.sheet ||
        mail.sheet.now.works.flatMap((work) => [work.label, work.name, ...work.rows.map((row) => row.label)]).every((name) => name.trim())
          ? {}
          : { sheet: 'Give every work and row of the table a name, or remove it.' }),
      };
      if (Object.keys(wrong).length) found.mail = wrong;
    }
    setErrors(found);
    if (Object.keys(found).length) {
      const unpicked = filled.some((row) => found[row.key]?.category);
      const work = filled.some((row) => found[row.key]);
      setProblem(
        mailing && work
          ? 'Some of the work you typed is not complete. Open My work, finish it and save it there first.'
          : unpicked
            ? 'Pick the work for each piece you added, then save.'
            : 'Some boxes need another look. They are marked in red.',
      );
      return false;
    }
    setProblem('');
    save.mutate();
    return true;
  };

  return {
    rows,
    changes,
    errors,
    problem,
    info,
    mail,
    words,
    made,
    renewed,
    asSent,
    saving: save.isPending,
    setDraft,
    setEntry,
    setExtra,
    setMail,
    clear,
    submit,
  };
}

// `barClass` lifts the Save bar over the phone's bottom tabs on a page.
export function DayEditor({ person, day, today, entries, assigners = {}, types = [], dayNote = null, savedHint, barClass = '', children }) {
  const { rows, changes, errors, problem, saving, setDraft, setEntry, setExtra, clear, submit } = useDay({
    person,
    day,
    today,
    entries,
    types,
    dayNote,
    savedHint,
  });
  const box = useRef(null);
  const mayAdd = day.date <= today || person.canLead;
  const onSave = () => {
    // Straight to the first box that needs another look.
    if (!submit()) {
      requestAnimationFrame(() => box.current?.querySelector('[role="alert"]')?.scrollIntoView({ block: 'center', behavior: 'smooth' }));
    }
  };

  return (
    <div>
      <div ref={box}>
        {rows.map((row) => (
          <WorkCard
            key={row.key}
            entry={row.entry}
            draft={row.draft}
            errors={errors[row.key]}
            set={(change) => (row.entry ? setEntry(row.key, change) : setExtra(row.key, change))}
            onDrop={() => {
              clear(row.key);
              setDraft((now) => ({ ...now, extras: now.extras.filter((item) => item.key !== row.key) }));
            }}
            person={person}
            day={day}
            today={today}
            assigners={assigners}
            types={types}
            fromComment={Boolean(dayNote)}
          />
        ))}
        {/* Stays in view at the foot while the day is filled in. */}
        <div className={`sticky bottom-0 z-10 -mx-4 mt-3 border-t border-line bg-surface px-4 py-3 sm:-mx-5 sm:px-5 ${barClass}`}>
          {problem && (
            <div className="mb-2">
              <FormError>{problem}</FormError>
            </div>
          )}
          <div className="flex items-center justify-between gap-3">
            {mayAdd ? (
              <Button
                variant="ghost"
                className="-ml-2"
                onClick={() => {
                  nextKey += 1;
                  const key = `new-${nextKey}`;
                  setDraft((now) => ({ ...now, extras: [...now.extras, { key }] }));
                  // The bar stays put, so the new piece is brought to it.
                  setTimeout(
                    () =>
                      box.current
                        ?.querySelector(':scope > [role="group"]:nth-last-child(2)')
                        ?.scrollIntoView({ block: 'center', behavior: 'smooth' }),
                    50,
                  );
                }}
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                {rows.length ? 'Add other work' : 'Add work'}
              </Button>
            ) : (
              <span />
            )}
            <div className="flex items-center gap-3">
              <p className="text-[13px] text-muted max-sm:sr-only" aria-live="polite">
                {changes.length ? `${changes.length} not saved yet` : ''}
              </p>
              <Button className="min-w-24" loading={saving} disabled={!changes.length} onClick={onSave}>
                Save
              </Button>
            </div>
          </div>
        </div>
      </div>
      {children}
    </div>
  );
}

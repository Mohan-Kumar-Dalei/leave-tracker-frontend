import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowUpDown,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Download,
  FileText,
  ExternalLink,
  Eye,
  Lock,
  MessageSquare,
  MessageSquarePlus,
  MoreHorizontal,
  Pencil,
  Plus,
  Search,
  Shapes,
  Target,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { z } from 'zod';
import { Tabs } from '../../components/Tabs';
import { SheetGrid } from './SheetGrid';
import { MyDashboard, WorkDashboard, leadsHere } from './WorkDashboard';
import { ChartSwitch, NotesLine, OutcomeChart, WorkReport, outcomesOf, useChartStyle } from './WorkReport';
import {
  Button,
  Dialog,
  Empty,
  FormError,
  IconButton,
  LoadError,
  PageHeading,
  Panel,
  PanelTitle,
  RowsSkeleton,
  SelectBox,
  Spinner,
  TextArea,
  TextInput,
  inputClass,
  Field,
} from '../../components/ui';
import { api, toQuery } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { formError, showServerError, useZodForm } from '../../lib/forms';
import { useToast } from '../../lib/toast';

// The work tracker: the team's daily target sheet, as it was kept in Google
// Sheets, but filled in here. A team lead sets the targets; each person fills
// in what they did; the difference shows plus or minus by itself, and the
// month exports as the same sheet.

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

const shiftMonth = (month, by) => {
  const [year, number] = month.split('-').map(Number);
  const date = new Date(Date.UTC(year, number - 1 + by, 1));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
};
const monthTitle = (month) => {
  const [year, number] = month.split('-').map(Number);
  return `${MONTHS[number - 1]} ${year}`;
};
const dayTitle = (date) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  });

// Plus for more than the target, minus for less.
const signed = (value) => (value > 0 ? `+${value}` : String(value));
const tone = (value) => (value > 0 ? 'text-approved' : value < 0 ? 'text-rejected' : 'text-muted');

// Each person's day: the sum of their pieces of work.
function totalsOf(entries) {
  const totals = {};
  for (const entry of entries) {
    const key = `${entry.user}|${entry.date}`;
    totals[key] ??= {
      target: 0,
      achieved: 0,
      overtime: 0,
      filled: false,
      entries: [],
    };
    const total = totals[key];
    total.target += entry.target ?? 0;
    total.overtime += entry.overtime ?? 0;
    if (entry.achieved !== null && entry.achieved !== undefined) {
      total.achieved += entry.achieved;
      total.filled = true;
    }
    total.entries.push(entry);
  }
  return totals;
}

const countRule = (label) =>
  z
    .string()
    .trim()
    .refine((value) => value === '' || (!Number.isNaN(Number(value)) && Number(value) >= 0), `${label} must be 0 or more.`)
    .refine((value) => value === '' || Number(value) <= 100000, `${label} is too big.`);
const toCount = (value) => (value === '' || value === undefined ? undefined : Number(value));

/* One person's day: their pieces of work, with the target (for a lead) and
   what was achieved (for them, or a lead). */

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

// What came of the work: lines of a name and a count, saved on their own.
// Each save adds to what is there, then the box is empty again; what was
// saved shows above as plain text and goes into the day's comment. The name
// is picked from the list for the work's type.
function Counts({ entry, person, day, types = [], fromComment = false }) {
  const options = outcomesFor(entry, types);
  const queryClient = useQueryClient();
  const toast = useToast();
  const [lines, setLines] = useState([]);
  const [error, setError] = useState('');
  const saved = (entry?.breakdown ?? []).filter((line) => line.count > 0);
  const save = useMutation({
    mutationFn: () =>
      api.put('/work/entries', {
        user: person.id,
        date: day.date,
        task: entry.task,
        addBreakdown: lines.map((line) => ({ label: line.label.trim(), count: Number(line.count) })),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['work'] });
      toast.success('Counts saved', 'Added to your comments for the day.');
      setLines([]);
    },
    onError: (issue) => setError(issue.message),
  });
  const submit = () => {
    if (!lines.length) return setError('Add a line first.');
    const bad = lines.find((line) => !line.label.trim() || line.count === '' || Number.isNaN(Number(line.count)) || Number(line.count) < 0);
    if (bad) return setError('Give every line a name and a count of 0 or more.');
    const unknown = lines.find((line) => !options.some((option) => option.toLowerCase() === line.label.trim().toLowerCase()));
    if (unknown) return setError(`Pick "${unknown.label.trim()}" from the list, or ask your team lead to add it.`);
    // Written the way the list has it.
    setLines(lines.map((line) => ({ ...line, label: options.find((option) => option.toLowerCase() === line.label.trim().toLowerCase()) })));
    setError('');
    return save.mutate();
  };

  return (
    <div className="col-span-full rounded-lg border border-line bg-sunken/60 p-3">
      <p className="text-[13px] font-semibold">What came of it</p>
      <p className="mt-0.5 mb-2 text-sm text-muted">
        {saved.length
          ? `Saved: ${saved.map((line) => `${line.label} ${line.count}`).join(', ')}`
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
                invalid={Boolean(error) && !options.some((option) => option.toLowerCase() === line.label.trim().toLowerCase())}
                onChange={(label) => setLines(lines.map((item, i) => (i === index ? { ...item, label } : item)))}
              />
            </div>
            <div className="w-24 shrink-0">
              <input
                value={line.count}
                inputMode="numeric"
                aria-label={`How many ${line.label || ''}`.trim()}
                placeholder="0"
                onChange={(event) => setLines(lines.map((item, i) => (i === index ? { ...item, count: event.target.value } : item)))}
                className={`${inputClass(error && (line.count === '' || Number.isNaN(Number(line.count))))} h-9! text-right tabular-nums`}
              />
            </div>
            <IconButton label={`Remove ${line.label || 'this line'}`} onClick={() => setLines(lines.filter((_, i) => i !== index))}>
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
        <div className="mt-2 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => {
              setError('');
              setLines([...lines, { label: '', count: '' }]);
            }}
            className="inline-flex items-center gap-1 text-sm font-medium text-accent hover:underline"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Add a line
          </button>
          {lines.length > 0 && (
            <Button variant="secondary" loading={save.isPending} onClick={submit}>
              Save counts
            </Button>
          )}
        </div>
      )}
    </div>
  );
}

function WorkLine({ entry, person, day, today, onDone, wide = false, assigners = {}, types = [], fromComment = false }) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const future = day.date > today;
  // Work the person added for themselves (no lead set its target): they may
  // set its target and remove it. Work a lead assigned is the lead's.
  const self = person.canFill && !person.canLead;
  const own = self && (!entry || !entry.targetBy || entry.targetBy === person.id);
  const mayTarget = person.canLead || own;
  const mayFill = person.canFill && !future;
  // Who set this target, said under it.
  const setBy = !entry?.targetBy
    ? entry && own && entry.target > 0
      ? 'Your own target'
      : null
    : entry.targetBy === person.id
      ? 'Set by you'
      : `Set by ${assigners[entry.targetBy] ?? 'your lead'}`;
  const saved = entry?.achieved ?? null;
  const adding = !entry;
  // The achieved box starts empty: what was saved shows under it, and a new
  // number replaces it.
  const form = useZodForm(
    z.object({
      category: adding ? z.string().min(1, 'Pick the work.') : z.string(),
      task: z.string().trim().max(60, 'Keep it under 60 characters.'),
      target: countRule('The target'),
      achieved: countRule('Achieved'),
      overtime: countRule('OT'),
    }),
    {
      category: entry?.category ?? '',
      task: entry?.task ?? '',
      target: entry ? String(entry.target ?? 0) : '',
      achieved: '',
      overtime: entry?.overtime ? String(entry.overtime) : '',
    },
  );
  const { errors } = form.formState;

  const save = useMutation({
    mutationFn: (fields) =>
      api.put('/work/entries', {
        user: person.id,
        date: day.date,
        ...(adding ? { category: fields.category } : {}),
        task: adding ? fields.task.trim() || fields.category : entry.task,
        ...(mayTarget && fields.target !== '' ? { target: toCount(fields.target) } : {}),
        ...(mayFill
          ? {
              ...(fields.achieved !== '' ? { achieved: toCount(fields.achieved) } : {}),
              overtime: toCount(fields.overtime) ?? 0,
            }
          : {}),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['work'] });
      toast.success('Saved');
      form.setValue('achieved', '');
      onDone?.();
    },
    onError: (issue) => showServerError(form, issue, ['task', 'target', 'achieved', 'overtime']),
  });
  const remove = useMutation({
    mutationFn: () => api.delete(`/work/entries/${entry.id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['work'] });
      toast.success('Removed');
    },
    onError: (issue) => toast.error('Could not remove it', issue.message),
  });

  const typed = form.watch('achieved');
  const target = form.watch('target');
  const achieved = typed !== '' ? Number(typed) : saved;
  const difference = achieved !== null && target !== '' ? achieved - Number(target) : null;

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
    <form
      noValidate
      onSubmit={form.handleSubmit((fields) => save.mutate(fields))}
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
          {(person.canLead || own) && (
            <IconButton label={`Remove ${workName(entry)}`} onClick={() => remove.mutate()} className="-my-1">
              <Trash2 className="h-4 w-4" />
            </IconButton>
          )}
        </div>
      ) : (
        <div className="mb-3 grid gap-3 sm:grid-cols-2">
          <Field
            label="Work"
            hint={types.length ? undefined : 'No work types for this department yet. The assistant manager adds them under Work types.'}
            error={errors.category?.message}
          >
            {(id) => (
              <SelectBox
                id={id}
                className="w-full"
                error={errors.category?.message}
                value={form.watch('category')}
                onChange={(event) => form.setValue('category', event.target.value, { shouldValidate: true })}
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
            error={errors.task?.message}
            {...form.register('task')}
          />
        </div>
      )}
      <div className={`grid grid-cols-3 gap-3 ${wide ? 'sm:grid-cols-[1fr_1fr_1fr_auto] sm:items-start' : ''}`}>
        <TextInput label="Target" inputMode="decimal" disabled={!mayTarget} error={errors.target?.message} {...form.register('target')} />
        <TextInput
          label="Achieved"
          inputMode="decimal"
          disabled={!mayFill}
          placeholder={saved !== null ? String(saved) : undefined}
          hint={future ? 'On the day' : saved !== null ? `Saved: ${saved}` : undefined}
          error={errors.achieved?.message}
          {...form.register('achieved')}
        />
        <TextInput label="OT" inputMode="decimal" disabled={!mayFill} error={errors.overtime?.message} {...form.register('overtime')} />
        <div className={`col-span-3 flex items-center justify-end gap-2 ${wide ? 'sm:col-span-1 sm:mt-[25px]' : ''}`}>
          {!entry && chip}
          <Button type="submit" variant="secondary" loading={save.isPending}>
            Save
          </Button>
        </div>
      </div>
      {entry && mayFill && (
        <div className="mt-3">
          <Counts entry={entry} person={person} day={day} types={types} fromComment={fromComment} />
        </div>
      )}
      {formError(form) && (
        <div className="mt-3">
          <FormError>{formError(form)}</FormError>
        </div>
      )}
    </form>
  );
}

/* Comments on a day, like the comments people put on a cell in the Google
   Sheet with Ctrl+Alt+M: what they did ("Total no. of URLs inspected 120,
   fixed 46..."), and their lead's answer. */

const EXAMPLE =
  'Sourcing Error Report:- 53\n----------------------------\nFixed :- 46\n----------------------------\nHighlight to tech team :- 5\n----------------------------';

// The comments of each day, by person and date.
function commentsOf(comments) {
  const byDay = {};
  for (const comment of comments) (byDay[`${comment.user}|${comment.date}`] ??= []).push(comment);
  return byDay;
}

const postedAt = (value) => new Date(value).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

// A line for a day's comments: one button to read them and another to add
// one, each in its own popup, so reading and writing stay apart.
function Comments({ person, day, comments = [], tasks = [], startAdding = false, dayNote = null, canNote = false }) {
  const [view, setView] = useState(false);
  const [add, setAdd] = useState(startAdding);
  const [noting, setNoting] = useState(false);
  const latest = comments.at(-1);
  return (
    <section aria-label="Comments" className="mt-3 flex flex-wrap items-center gap-2 border-t border-line pt-3">
      <MessageSquare className="h-4 w-4 shrink-0 text-[#a8650b]" aria-hidden="true" />
      <p className="min-w-0 flex-1 truncate text-sm">
        {latest ? (
          <>
            <span className="font-medium">{latest.author.name}:</span>{' '}
            <span className="text-muted">{latest.text.replace(/\s+/g, ' ')}</span>
          </>
        ) : (
          <span className="text-muted">No comments yet.</span>
        )}
      </p>
      <div className="flex shrink-0 items-center gap-2">
        {canNote && (
          <Button variant="secondary" onClick={() => setNoting(true)}>
            <MessageSquarePlus className="h-4 w-4" aria-hidden="true" />
            {dayNote ? 'Edit custom comment' : 'Custom comment'}
          </Button>
        )}
        <Button variant="secondary" disabled={!comments.length} onClick={() => setView(true)}>
          View comments{comments.length ? ` (${comments.length})` : ''}
        </Button>
      </div>
      <Dialog open={view} onClose={() => setView(false)} title={`Comments, ${dayTitle(day.date)}`} kind="modal">
        {view && <CommentList comments={comments} />}
      </Dialog>
      <Dialog open={noting} onClose={() => setNoting(false)} title={`Custom comment, ${dayTitle(day.date)}`} kind="modal">
        {noting && <DayNoteForm person={person} day={day} note={dayNote} tasks={tasks} onDone={() => setNoting(false)} />}
      </Dialog>
      <Dialog open={add} onClose={() => setAdd(false)} title={`Add a comment, ${dayTitle(day.date)}`} kind="modal">
        {add && <CommentForm person={person} day={day} tasks={tasks} onDone={() => setAdd(false)} />}
      </Dialog>
    </section>
  );
}

// A badge for a name and its count.
function CountBadge({ label, count, tone = 'accent' }) {
  return (
    <li className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-line bg-surface py-0.5 pr-1 pl-2.5 text-[13px]">
      <span className="min-w-0 truncate">{label}</span>
      <span
        className={`rounded-full px-1.5 text-[12px] font-semibold tabular-nums ${tone === 'accent' ? 'bg-accent-soft text-accent' : 'bg-sunken text-ink'}`}
      >
        {count}
      </span>
    </li>
  );
}

// What the custom comment will add, as badges: the counts under each piece
// of work, the day's own counts, and notes; or what is wrong with it.
function DayNotePreview({ preview, waiting }) {
  const data = preview.data;
  const nothing = data && !data.pieces.length && !data.counts.length && !data.notes.length;
  return (
    <section aria-label="What will be added" className="mt-3 space-y-2.5 rounded-lg border border-line bg-sunken/50 p-3">
      <p className="flex items-center gap-2 text-[13px] font-semibold">
        What will be added
        {(waiting || preview.isFetching) && <Spinner className="h-3.5 w-3.5 text-muted" />}
      </p>
      {preview.isError ? (
        <p className="text-[13px] text-rejected">{preview.error.message}</p>
      ) : !data ? null : nothing ? (
        <p className="text-[13px] text-muted">Nothing to count yet. Write a name with its count at the end, like Fixed 38.</p>
      ) : (
        <>
          {data.pieces.map((piece) => (
            <div key={piece.task}>
              <p className="text-[12px] font-medium text-muted">
                {piece.heading}
                {piece.achieved !== null ? ` · achieved ${piece.achieved}` : ''}
              </p>
              {piece.lines.length > 0 && (
                <ul className="mt-1 flex flex-wrap gap-1.5">
                  {piece.lines.map((line) => (
                    <CountBadge key={line.label} label={line.label} count={line.count} />
                  ))}
                </ul>
              )}
            </div>
          ))}
          {data.counts.length > 0 && (
            <div>
              <p className="text-[12px] font-medium text-muted">For the day (All work in the report)</p>
              <ul className="mt-1 flex flex-wrap gap-1.5">
                {data.counts.map((line) => (
                  <CountBadge key={line.label} label={line.label} count={line.count} />
                ))}
              </ul>
            </div>
          )}
          {data.notes.length > 0 && (
            <div>
              <p className="text-[12px] font-medium text-muted">Notes</p>
              <ul className="mt-1 flex flex-wrap gap-1.5">
                {data.notes.map((item) => (
                  <li key={item} className="rounded-full border border-line bg-surface px-2.5 py-0.5 text-[13px] text-muted">
                    {item}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}
    </section>
  );
}

// The day's custom comment, for all the work that day, written the way the
// team writes the day's comment: the work and what was done, then each count
// under it. Its counts become the work's counts (and the report's charts);
// other text is kept as a note. Saving it turns Add a line off for the day.
function DayNoteForm({ person, day, note = null, tasks = [], onDone }) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const [text, setText] = useState(note?.text ?? '');
  const [problem, setProblem] = useState('');
  // The team's comma separated way: a name and its count at the end.
  const example = 'Fixed 38, Working fine 12, Highlight to tech team 5';
  // What would be added, read by the server as it would on Save, a moment
  // after typing stops.
  const [settled, setSettled] = useState(text.trim());
  useEffect(() => {
    const handle = setTimeout(() => setSettled(text.trim()), 350);
    return () => clearTimeout(handle);
  }, [text]);
  const preview = useQuery({
    queryKey: ['work', 'day-note-preview', person.id, day.date, settled],
    queryFn: () => api.post('/work/day-note/preview', { user: person.id, date: day.date, text: settled }),
    enabled: Boolean(settled),
    placeholderData: (previous) => previous,
    retry: false,
  });
  const save = useMutation({
    mutationFn: () => api.put('/work/day-note', { user: person.id, date: day.date, text: text.trim() }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['work'] });
      toast.success(
        text.trim() ? 'Custom comment saved' : 'Custom comment removed',
        text.trim() ? 'Its counts are in your work and the report.' : 'Add a line works again.',
      );
      onDone();
    },
    onError: (issue) => setProblem(issue.message),
  });
  return (
    <div>
      <label htmlFor="day-note" className="mb-1.5 block text-[13px] font-medium">
        Comment
      </label>
      <textarea
        id="day-note"
        data-autofocus
        rows={9}
        maxLength={4000}
        value={text}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) save.mutate();
        }}
        placeholder={example}
        className={`${inputClass(Boolean(problem))} h-auto! resize-y py-2 font-mono text-[13px]!`}
      />
      <p className="mt-1.5 text-[13px] text-muted">
        Write each name with its count at the end, comma separated, like Fixed 38, Working fine 12. Naming a piece of your work puts the
        counts after it under that work. The counts show in the report’s charts; other text is kept as a note. Once saved, Add a line is off
        for this day.
      </p>
      {text.trim() && <DayNotePreview preview={preview} waiting={settled !== text.trim()} />}
      {problem && <p className="mt-2 text-sm text-rejected">{problem}</p>}
      <div className="mt-4 flex justify-end gap-2">
        <Button variant="ghost" onClick={onDone}>
          Cancel
        </Button>
        <Button loading={save.isPending} onClick={() => save.mutate()}>
          Save
        </Button>
      </div>
    </div>
  );
}

// Reading: the day's comments, oldest first; whoever wrote one may remove it.
function CommentList({ comments }) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const [editing, setEditing] = useState(null); // { id, text }
  const change = useMutation({
    mutationFn: ({ id, text }) => api.patch(`/work/comments/${id}`, { text }),
    onSuccess: () => {
      setEditing(null);
      queryClient.invalidateQueries({ queryKey: ['work'] });
      toast.success('Comment saved');
    },
    onError: (issue) => toast.error('Could not save it', issue.message),
  });
  const remove = useMutation({
    mutationFn: (id) => api.delete(`/work/comments/${id}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['work'] }),
    onError: (issue) => toast.error('Could not remove it', issue.message),
  });
  if (!comments.length) return <p className="text-sm text-muted">No comments on this day.</p>;
  return (
    <ul className="space-y-2">
      {comments.map((comment) => (
        <li key={comment.id} className="rounded-lg border-l-[3px] border-[#f2a93b] bg-sunken px-3 py-2">
          <div className="flex items-start justify-between gap-2">
            <p className="text-[13px]">
              <span className="font-semibold">{comment.author.name}</span>
              {/* A leave comment is written by the app, at no particular time. */}
              {!comment.fromLeave && (
                <span className="text-muted">
                  {' '}
                  · {postedAt(comment.createdAt)}
                  {comment.editedAt ? ' · edited' : ''}
                </span>
              )}
            </p>
            {comment.mine && editing?.id !== comment.id && (
              <div className="-my-1 -mr-2 flex">
                <IconButton label="Edit this comment" onClick={() => setEditing({ id: comment.id, text: comment.text })}>
                  <Pencil className="h-3.5 w-3.5" />
                </IconButton>
                <IconButton label="Remove this comment" onClick={() => remove.mutate(comment.id)}>
                  <Trash2 className="h-3.5 w-3.5" />
                </IconButton>
              </div>
            )}
          </div>
          {editing?.id === comment.id ? (
            <div className="mt-1.5">
              <textarea
                // eslint-disable-next-line jsx-a11y/no-autofocus
                autoFocus
                rows={5}
                value={editing.text}
                aria-label="Edit the comment"
                onChange={(event) => setEditing({ ...editing, text: event.target.value })}
                className={`${inputClass(!editing.text.trim())} h-auto! resize-y py-2`}
              />
              <div className="mt-2 flex justify-end gap-2">
                <Button variant="ghost" onClick={() => setEditing(null)}>
                  Cancel
                </Button>
                <Button disabled={!editing.text.trim()} loading={change.isPending} onClick={() => change.mutate(editing)}>
                  Save
                </Button>
              </div>
            </div>
          ) : (
            <p className="mt-0.5 whitespace-pre-wrap break-words text-[13px] leading-5">{comment.text}</p>
          )}
        </li>
      ))}
    </ul>
  );
}

// Writing: one new comment for the day.
function CommentForm({ person, day, tasks = [], onDone }) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const form = useZodForm(z.object({ text: z.string().trim().min(1, 'Write the comment.').max(4000, 'Keep it under 4000 characters.') }), {
    text: '',
  });
  const { errors } = form.formState;
  const post = useMutation({
    mutationFn: ({ text }) => api.post('/work/comments', { user: person.id, date: day.date, text }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['work'] });
      toast.success('Comment added');
      onDone?.();
    },
    onError: (issue) => showServerError(form, issue, ['text']),
  });
  // The usual format, filled in with the day and the work.
  const fillFormat = () => {
    const [year, month, date] = day.date.split('-');
    form.setValue('text', `Date ${date}.${month}.${year}\nTask ${tasks[0] ?? ''}\n`, { shouldFocus: true });
  };
  const submit = form.handleSubmit((fields) => post.mutate(fields));
  return (
    <form noValidate onSubmit={submit}>
      <TextArea
        label="Comment"
        rows={5}
        data-autofocus
        placeholder={EXAMPLE}
        error={errors.text?.message}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) submit(event);
        }}
        {...form.register('text')}
      />
      <div className="mt-3 flex items-center justify-between gap-2">
        <button type="button" className="text-sm text-accent hover:underline" onClick={fillFormat} title="Ctrl+Enter posts it">
          Use the usual format
        </button>
        <div className="flex gap-2">
          <Button variant="ghost" onClick={onDone}>
            Cancel
          </Button>
          <Button type="submit" loading={post.isPending}>
            Comment
          </Button>
        </div>
      </div>
      <FormError>{formError(form)}</FormError>
    </form>
  );
}

function DayDialog({ open, person, day, total, today, tasks, comments, focusComment, onClose, assigners, types = [], dayNote = null }) {
  const [adding, setAdding] = useState(false);
  const entries = total?.entries ?? [];
  const mayChange = person?.canLead || person?.canFill;
  // Working from home is one piece of work a day.
  const canAdd = mayChange;
  return (
    <Dialog open={open} onClose={onClose} title={person ? `${person.name}, ${dayTitle(day.date)}` : ''} kind="modal">
      {person && (
        <div>
          {person.away?.[day.date] && (
            <p className="mb-2 rounded-lg bg-pending-soft px-3 py-2 text-sm text-pending">
              {{ full: 'On leave this day.', first: 'First half leave this day.', second: 'Second half leave this day.' }[
                person.away[day.date]
              ] ?? 'On half-day leave this day.'}
            </p>
          )}
          {entries.length === 0 && !adding && <p className="py-3 text-sm text-muted">No work set for this day yet.</p>}
          {mayChange ? (
            entries.map((entry) => (
              <WorkLine
                key={`${entry.id}-${entry.updatedAt}`}
                entry={entry}
                person={person}
                day={day}
                today={today}
                assigners={assigners}
                types={types}
                fromComment={Boolean(dayNote)}
              />
            ))
          ) : (
            <ul className="divide-y divide-line text-sm">
              {entries.map((entry) => (
                <li key={entry.id} className="flex justify-between gap-3 py-2">
                  <span>{workName(entry)}</span>
                  <span className="tabular-nums text-muted">
                    {entry.achieved ?? '—'} of {entry.target}
                  </span>
                </li>
              ))}
            </ul>
          )}
          {adding && <WorkLine person={person} day={day} today={today} onDone={() => setAdding(false)} types={types} />}
          {canAdd && !adding && (
            <Button variant="ghost" className="mt-2" onClick={() => setAdding(true)}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              {entries.length ? 'Add other work' : 'Add work'}
            </Button>
          )}
          <Comments
            person={person}
            day={day}
            comments={comments}
            startAdding={focusComment}
            tasks={entries.map((entry) => entry.task)}
            dayNote={dayNote}
            canNote={Boolean(person.canFill) && day.date <= today}
          />
        </div>
      )}
    </Dialog>
  );
}

// A search box for people's names.
function SearchField({ value, onChange, label, className = '' }) {
  return (
    <label className={`relative block ${className}`}>
      <span className="sr-only">{label}</span>
      <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden="true" />
      <input
        type="search"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={label}
        className="h-10 w-full rounded-lg border border-line bg-surface pr-3 pl-9 text-base placeholder:text-muted focus:border-accent focus:ring-3 focus:ring-accent/20 focus:outline-none sm:text-sm"
      />
    </label>
  );
}

/* The work types (Broken RSS, New Integration, Sourcing...): an assistant
   manager or manager adds and removes them; they and the team leads keep, for
   each, what can come of it (Fixed, Webpage Issue...), which the team picks
   from when they count their day. */

function TypeOutcomes({ type }) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const [list, setList] = useState(type.outcomes ?? []);
  const [name, setName] = useState('');
  const changed = JSON.stringify(list) !== JSON.stringify(type.outcomes ?? []);
  const save = useMutation({
    mutationFn: () => api.patch(`/work/types/${type.id}`, { outcomes: list }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['work'] });
      toast.success(`Saved for ${type.name}`);
    },
    onError: (issue) => toast.error('Could not save it', issue.message),
  });
  const add = () => {
    const clean = name.trim();
    if (!clean || list.some((item) => item.toLowerCase() === clean.toLowerCase())) return setName('');
    setList([...list, clean]);
    return setName('');
  };
  return (
    <div className="mt-2 rounded-lg bg-sunken/60 p-2.5">
      <p className="mb-1.5 text-xs text-muted">What can come of {type.name}</p>
      <ul className="flex flex-wrap gap-1.5">
        {list.map((item) => (
          <li key={item} className="inline-flex items-center gap-1 rounded-md bg-surface py-0.5 pr-1 pl-2 text-xs ring-1 ring-line">
            {item}
            <button
              type="button"
              aria-label={`Remove ${item}`}
              onClick={() => setList(list.filter((other) => other !== item))}
              className="grid h-5 w-5 place-items-center rounded text-muted hover:bg-rejected-soft hover:text-rejected"
            >
              <X className="h-3 w-3" aria-hidden="true" />
            </button>
          </li>
        ))}
        {list.length === 0 && <li className="text-xs text-muted">None yet: the team sees the usual list (Fixed, Working fine...).</li>}
      </ul>
      <div className="mt-2 flex items-center gap-2">
        <input
          value={name}
          maxLength={40}
          aria-label={`Add to what can come of ${type.name}`}
          placeholder="Add, e.g. Webpage Issue"
          onChange={(event) => setName(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault();
              add();
            }
          }}
          className={`${inputClass(false)} h-9!`}
        />
        <Button variant="secondary" onClick={add}>
          Add
        </Button>
        <Button onClick={() => save.mutate()} loading={save.isPending} disabled={!changed}>
          Save
        </Button>
      </div>
    </div>
  );
}

function WorkTypesDialog({ open, types, department, canManage, onClose }) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [openType, setOpenType] = useState(null);
  const add = useMutation({
    mutationFn: () => api.post('/work/types', { name: name.trim(), department }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['work'] });
      toast.success('Work type added');
      setName('');
    },
    onError: (issue) => setError(issue.message),
  });
  const remove = useMutation({
    mutationFn: (id) => api.delete(`/work/types/${id}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['work'] }),
    onError: (issue) => toast.error('Could not remove it', issue.message),
  });
  return (
    <Dialog open={open} onClose={onClose} title={`Work types, ${department}`} kind="modal">
      <p className="mb-3 text-sm text-muted">
        The kinds of work this department does, and what can come of each. The team picks from these when they count their day.
      </p>
      <ul className="divide-y divide-line rounded-lg border border-line">
        {types.map((type) => (
          <li key={type.id} className="px-3 py-2 text-sm">
            <div className="flex items-center justify-between gap-3">
              <button
                type="button"
                aria-expanded={openType === type.id}
                onClick={() => setOpenType(openType === type.id ? null : type.id)}
                className="flex min-w-0 flex-1 items-center gap-2 text-left"
              >
                <ChevronDown
                  className={`h-4 w-4 shrink-0 text-muted transition-transform ${openType === type.id ? '' : '-rotate-90'}`}
                  aria-hidden="true"
                />
                <span className="font-medium">{type.name}</span>
                <span className="text-xs text-muted">{(type.outcomes ?? []).length || 'no'} options</span>
              </button>
              {canManage && (
                <IconButton label={`Remove ${type.name}`} onClick={() => remove.mutate(type.id)}>
                  <Trash2 className="h-4 w-4" />
                </IconButton>
              )}
            </div>
            {openType === type.id && <TypeOutcomes key={`${type.id}-${(type.outcomes ?? []).join('|')}`} type={type} />}
          </li>
        ))}
        {types.length === 0 && (
          <li className="px-3 py-3 text-sm text-muted">No work types yet. Add the kinds of work this department does.</li>
        )}
      </ul>
      {canManage && (
        <form
          noValidate
          className="mt-3 flex items-start gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            if (name.trim().length < 2) return setError('Name the work, like Snapshot.');
            setError('');
            return add.mutate();
          }}
        >
          <div className="min-w-0 flex-1">
            <input
              value={name}
              maxLength={60}
              aria-label="New work type"
              placeholder="New work type"
              onChange={(event) => setName(event.target.value)}
              className={inputClass(Boolean(error))}
            />
            {error && <p className="mt-1.5 text-sm text-rejected">{error}</p>}
          </div>
          <Button type="submit" loading={add.isPending}>
            Add
          </Button>
        </form>
      )}
    </Dialog>
  );
}

/* The order of the people on the team sheet (and the dashboard and the
   export), for the assistant manager or a manager to arrange. */

function RowOrderDialog({ open, people, department, onClose }) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const [order, setOrder] = useState(() => people.map((person) => ({ id: person.id, name: person.name })));
  const move = (from, to) => {
    if (to < 0 || to >= order.length) return;
    const next = [...order];
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item);
    setOrder(next);
  };
  const save = useMutation({
    mutationFn: () => api.put('/work/order', { department, ids: order.map((item) => item.id) }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['work'] });
      toast.success('Row order saved');
      onClose();
    },
    onError: (issue) => toast.error('Could not save it', issue.message),
  });
  return (
    <Dialog open={open} onClose={onClose} title="Row order" kind="modal">
      <p className="mb-3 text-sm text-muted">The order of the people on the team sheet, top to bottom. Move someone with the arrows.</p>
      <ol className="max-h-[52dvh] divide-y divide-line overflow-y-auto rounded-lg border border-line">
        {order.map((item, index) => (
          <li key={item.id} className="flex items-center gap-2 px-3 py-1.5 text-sm">
            <span className="w-6 shrink-0 text-right text-xs text-muted tabular-nums">{index + 1}</span>
            <span className="min-w-0 flex-1 truncate">{item.name}</span>
            <IconButton label={`Move ${item.name} up`} onClick={() => move(index, index - 1)} disabled={index === 0}>
              <ChevronUp className="h-4 w-4" />
            </IconButton>
            <IconButton label={`Move ${item.name} down`} onClick={() => move(index, index + 1)} disabled={index === order.length - 1}>
              <ChevronDown className="h-4 w-4" />
            </IconButton>
          </li>
        ))}
      </ol>
      <div className="mt-4 flex justify-end gap-2">
        <Button variant="ghost" onClick={onClose}>
          Cancel
        </Button>
        <Button onClick={() => save.mutate()} loading={save.isPending}>
          Save order
        </Button>
      </div>
    </Dialog>
  );
}

/* Setting a target for several people on one day. */

function TargetsDialog({ open, sheet, onClose }) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const leadable = sheet.people.filter((person) => person.canLead);
  const [picked, setPicked] = useState(() => new Set());
  const [find, setFind] = useState('');
  const shown = leadable.filter((person) => person.label.toLowerCase().includes(find.trim().toLowerCase()));
  const allShown = shown.length > 0 && shown.every((person) => picked.has(person.id));
  const first = sheet.days[0].date;
  const lastDay = sheet.days[sheet.days.length - 1].date;
  const start = sheet.today >= first && sheet.today <= lastDay ? sheet.today : (sheet.days.find((day) => !day.off)?.date ?? first);
  const form = useZodForm(
    z.object({
      category: z.string().min(1, 'Pick the work.'),
      date: z.string().min(1, 'Pick the day.'),
    }),
    { category: '', date: start },
  );
  const { errors } = form.formState;
  const [pickError, setPickError] = useState('');
  // The pieces of the work, each with its target. A piece without a name is
  // the work itself.
  const [lines, setLines] = useState([{ task: '', target: '', url: '' }]);
  const badLink = (url) => url.trim() !== '' && (!/^https?:\/\/\S+$/i.test(url.trim()) || url.trim().length > 500);
  const [linesError, setLinesError] = useState('');
  const checkLines = () => {
    const bad = lines.find(
      (line) => line.target === '' || Number.isNaN(Number(line.target)) || Number(line.target) < 0 || Number(line.target) > 100000,
    );
    if (bad) {
      setLinesError('Give every piece a daily target from 0 to 100000.');
      return false;
    }
    if (lines.some((line) => badLink(line.url))) {
      setLinesError('Paste a link that starts with https://, or leave it empty.');
      return false;
    }
    const names = lines.map((line) => line.task.trim().toLowerCase());
    if (new Set(names).size !== names.length) {
      setLinesError('Name each piece of work once.');
      return false;
    }
    setLinesError('');
    return true;
  };

  const save = useMutation({
    mutationFn: ({ date, ...fields }) =>
      api.post('/work/targets', {
        ...fields,
        from: date,
        to: date,
        lines: lines.map((line) => ({
          task: line.task.trim(),
          target: Number(line.target),
          ...(line.url.trim() ? { sourceUrl: line.url.trim() } : {}),
        })),
        users: [...picked],
      }),
    onSuccess: ({ set }) => {
      queryClient.invalidateQueries({ queryKey: ['work'] });
      if (set === 0) toast.error('No target set', 'That day is a Sunday or a holiday, or they are on leave.');
      else toast.success('Targets set', `${set} ${set === 1 ? 'person' : 'people'}. Anyone on leave that day was left out.`);
      onClose();
    },
    onError: (issue) => showServerError(form, issue, ['category', 'date']),
  });

  const toggle = (id) =>
    setPicked((now) => {
      const next = new Set(now);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Set daily targets"
      kind="modal"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="targets-form" loading={save.isPending}>
            Set targets
          </Button>
        </>
      }
    >
      <form
        id="targets-form"
        noValidate
        className="space-y-4"
        onSubmit={form.handleSubmit(
          (fields) => {
            const linesOk = checkLines();
            if (picked.size === 0) {
              setPickError('Pick at least one person.');
              return;
            }
            if (linesOk) save.mutate(fields);
          },
          () => {
            checkLines();
            if (picked.size === 0) setPickError('Pick at least one person.');
          },
        )}
      >
        <fieldset>
          <div className="mb-1.5 flex items-center justify-between">
            <legend className="text-sm font-medium">People</legend>
            <span className="flex items-center gap-3 text-sm">
              {picked.size > 0 && <span className="text-muted">{picked.size} picked</span>}
              <button
                type="button"
                className="text-accent hover:underline"
                onClick={() =>
                  setPicked((now) => {
                    const next = new Set(now);
                    for (const person of shown) {
                      if (allShown) next.delete(person.id);
                      else next.add(person.id);
                    }
                    return next;
                  })
                }
              >
                {allShown ? 'Clear these' : find.trim() ? 'Pick these' : 'Everyone'}
              </button>
            </span>
          </div>
          <SearchField value={find} onChange={setFind} label="Search people" className="mb-2" />
          <div className={`max-h-48 overflow-y-auto rounded-lg border ${pickError ? 'border-rejected' : 'border-line'}`}>
            {shown.length === 0 && <p className="px-3 py-3 text-sm text-muted">Nobody by that name.</p>}
            {shown.map((person) => (
              <label key={person.id} className="flex min-h-10 items-center gap-3 border-b border-line px-3 text-sm last:border-b-0">
                <input
                  type="checkbox"
                  className="h-4 w-4 accent-accent"
                  checked={picked.has(person.id)}
                  onChange={() => {
                    toggle(person.id);
                    setPickError('');
                  }}
                />
                <span className="min-w-0 flex-1 truncate">{person.label}</span>
              </label>
            ))}
          </div>
          {pickError && <p className="mt-1.5 text-sm text-rejected">{pickError}</p>}
        </fieldset>
        <div className="grid grid-cols-2 gap-3">
          <div className="col-span-2">
            <Field
              label="Work"
              hint={
                (sheet.types ?? []).length
                  ? undefined
                  : 'No work types for this department yet. The assistant manager adds them under Work types.'
              }
              error={errors.category?.message}
            >
              {(id) => (
                <SelectBox
                  id={id}
                  className="w-full"
                  error={errors.category?.message}
                  value={form.watch('category')}
                  onChange={(event) => form.setValue('category', event.target.value, { shouldValidate: true })}
                >
                  <option value="">Pick the work</option>
                  {(sheet.types ?? []).map((type) => (
                    <option key={type.id} value={type.name}>
                      {type.name}
                    </option>
                  ))}
                </SelectBox>
              )}
            </Field>
          </div>
          <fieldset className="col-span-2">
            <legend className="mb-1.5 text-[13px] font-medium">Pieces of it, each with a daily target and where it is done</legend>
            <ul className="space-y-3">
              {lines.map((line, index) => (
                // eslint-disable-next-line react/no-array-index-key
                <li key={index} className="space-y-2 rounded-lg border border-line p-2">
                  <div className="flex items-center gap-2">
                    <div className="min-w-0 flex-1">
                      <input
                        value={line.task}
                        maxLength={60}
                        aria-label="Piece of the work"
                        placeholder="Work name"
                        onChange={(event) => setLines(lines.map((item, i) => (i === index ? { ...item, task: event.target.value } : item)))}
                        className={`${inputClass(false)} h-10!`}
                      />
                    </div>
                    <div className="w-28 shrink-0">
                      <input
                        value={line.target}
                        inputMode="decimal"
                        aria-label="Daily target"
                        placeholder="Target"
                        onChange={(event) =>
                          setLines(lines.map((item, i) => (i === index ? { ...item, target: event.target.value } : item)))
                        }
                        className={`${inputClass(linesError && (line.target === '' || Number.isNaN(Number(line.target))))} h-10! text-right tabular-nums`}
                      />
                    </div>
                    {lines.length > 1 && (
                      <IconButton label="Remove this piece" onClick={() => setLines(lines.filter((_, i) => i !== index))}>
                        <X className="h-4 w-4" />
                      </IconButton>
                    )}
                  </div>
                  <input
                    value={line.url}
                    type="url"
                    maxLength={500}
                    aria-label="Link of the sheet or page"
                    placeholder="Link of the sheet or page it is done on (optional)"
                    onChange={(event) => setLines(lines.map((item, i) => (i === index ? { ...item, url: event.target.value } : item)))}
                    className={`${inputClass(linesError && badLink(line.url))} h-10!`}
                  />
                </li>
              ))}
            </ul>
            {linesError && <p className="mt-1.5 text-sm text-rejected">{linesError}</p>}
            <button
              type="button"
              onClick={() => setLines([...lines, { task: '', target: '', url: '' }])}
              className="mt-2 inline-flex items-center gap-1 text-sm font-medium text-accent hover:underline"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Add a piece of work
            </button>
          </fieldset>
          <div className="col-span-2">
            <TextInput label="Day" type="date" error={errors.date?.message} {...form.register('date')} />
          </div>
        </div>
        <p className="text-sm text-muted">
          Not on a Sunday or a holiday, or for anyone on leave that day. The link opens from their My work.
        </p>
        <FormError>{formError(form)}</FormError>
      </form>
    </Dialog>
  );
}

/* My work: a day's work for the person signed in, to fill in quickly. It
   opens on today; another day of the month can be picked, to fill in a day
   gone by (work finished the next morning, say) or see what is set ahead. */

const shortDayName = (date) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });

function MyDay({ sheet, me, totals, tasks, notes }) {
  const assigners = sheet.assigners ?? {};
  // The month's working days (Sundays and holidays are off).
  const workingDays = sheet.days.filter((item) => !item.off);
  const inMonth = workingDays.some((item) => item.date === sheet.today);
  const [picked, setPicked] = useState(
    () =>
      (inMonth ? sheet.today : null) ?? workingDays.filter((item) => item.date <= sheet.today).at(-1)?.date ?? workingDays[0]?.date ?? null,
  );
  const [adding, setAdding] = useState(false);
  const day = sheet.days.find((item) => item.date === picked);
  if (!day) return <Empty title="No working days">There is no working day to fill in this month.</Empty>;
  const isToday = day.date === sheet.today;
  const ahead = day.date > sheet.today;
  // My custom comment for the day (its points).
  const myNote = (sheet.dayNotes ?? []).find((item) => item.user === me.id && item.date === day.date) ?? null;
  const total = totals[`${me.id}|${day.date}`];
  const entries = total?.entries ?? [];
  // The day picked only, not the month: its target and what was done.
  const target = total?.target ?? 0;
  const achieved = total?.achieved ?? 0;
  const canAdd = true;

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[2fr_1fr] lg:items-stretch">
      <Panel className="lg:h-full">
        <PanelTitle
          action={
            <SelectBox
              aria-label="Day"
              value={day.date}
              onChange={(event) => {
                setPicked(event.target.value);
                setAdding(false);
              }}
            >
              {workingDays.map((item) => (
                <option key={item.date} value={item.date}>
                  {shortDayName(item.date)}
                  {item.date === sheet.today ? ' (today)' : ''}
                </option>
              ))}
            </SelectBox>
          }
        >
          {isToday ? `Today, ${dayTitle(day.date)}` : dayTitle(day.date)}
        </PanelTitle>
        <div className="px-4 pb-3 sm:px-5">
          {entries.length === 0 && !adding && (
            <p className="py-3 text-sm text-muted">
              {ahead
                ? 'No target set for this day yet.'
                : `No target set for ${isToday ? 'today' : 'this day'} yet. You can still fill in what you did.`}
            </p>
          )}
          {entries.map((entry) => (
            <WorkLine
              key={`${entry.id}-${entry.updatedAt}`}
              entry={entry}
              person={me}
              day={day}
              today={sheet.today}
              assigners={assigners}
              types={sheet.types ?? []}
              fromComment={Boolean(myNote)}
              wide
            />
          ))}
          {adding && <WorkLine person={me} day={day} today={sheet.today} onDone={() => setAdding(false)} types={sheet.types ?? []} wide />}
          {canAdd && !adding && !ahead && (
            <Button variant="ghost" className="mt-2" onClick={() => setAdding(true)}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              {entries.length ? 'Add other work' : 'Add work'}
            </Button>
          )}
          <Comments
            person={me}
            day={day}
            comments={notes[`${me.id}|${day.date}`]}
            tasks={entries.map((entry) => entry.task)}
            dayNote={myNote}
            canNote={!ahead}
          />
        </div>
      </Panel>
      <div className="flex flex-col gap-4">
        <Panel>
          <PanelTitle>{isToday ? 'Today' : shortDayName(day.date)}</PanelTitle>
          <dl className="grid grid-cols-3 gap-2 px-4 py-4 text-center sm:px-5">
            {[
              ['Target', target, 'text-ink'],
              ['Achieved', achieved, 'text-ink'],
              ['Difference', signed(achieved - target), tone(achieved - target)],
            ].map(([label, value, colour]) => (
              <div key={label} className="rounded-lg bg-sunken px-2 py-3">
                <dt className="text-xs text-muted">{label}</dt>
                <dd className={`mt-1 text-lg font-semibold tabular-nums ${colour}`}>{value}</dd>
              </div>
            ))}
          </dl>
        </Panel>
        {/* For the day picked above, and only my own work. */}
        <MyOutcomes
          key={day.date}
          dayNotes={(sheet.dayNotes ?? []).filter((item) => item.user === me.id && item.date === day.date)}
          entries={sheet.entries.filter((entry) => entry.user === me.id && entry.date === day.date)}
          me={me}
          when={dayTitle(day.date)}
        />
      </div>
    </div>
  );
}

// What came of my work on the day picked in My work (Fixed, Working fine...):
// in all, then by each piece of work, and a chart of it, as a circle or bars.
function MyOutcomes({ entries, me, when, dayNotes = [] }) {
  const [style, setStyle] = useChartStyle();
  const title = `${me.name}: what came of it`;
  // Counted out of what was done: my 135 achieved, not the sum of the counts.
  const done = entries.reduce((sum, entry) => sum + (entry.achieved ?? 0), 0);
  // The day's own counts (from the custom comment, naming no piece of work).
  const ownCounts = dayNotes.flatMap((note) => note.counts ?? []);
  const items = outcomesOf([...entries, { breakdown: ownCounts }]);
  const byWork = new Map();
  for (const entry of entries) {
    if (!(entry.breakdown ?? []).some((line) => line.count > 0)) continue;
    const name = workName(entry);
    byWork.set(name, [...(byWork.get(name) ?? []), entry]);
  }
  if (ownCounts.length) byWork.set('Custom comment', [{ breakdown: ownCounts }]);
  return (
    // Fills the rest of its column, so My work's two sides end level.
    <Panel className="lg:flex-1">
      <div className="flex min-h-12 items-center justify-between gap-2 border-b border-line px-4 py-2 sm:px-5">
        <h2 className="text-sm font-semibold">What came of it</h2>
        {items.length > 0 && <ChartSwitch value={style} onChange={setStyle} picture={{ title, subtitle: when, items, done }} compact />}
      </div>
      <div className="flex items-center justify-between gap-2 px-4 pt-3 sm:px-5">
        <p className="text-xs text-muted">{when}</p>
        <p className="text-xs text-muted tabular-nums">
          Done <span className="font-semibold text-ink">{done}</span>
        </p>
      </div>
      {items.length === 0 ? (
        <p className="px-4 py-5 text-sm text-muted sm:px-5">Nothing counted on this day yet. Save counts under your work, like Fixed 46.</p>
      ) : (
        <div className="space-y-4 px-4 py-4 sm:px-5">
          <dl className="grid grid-cols-2 gap-2">
            {items.map((item) => (
              <div key={item.label} className="rounded-lg bg-sunken px-3 py-2">
                <dt className="truncate text-xs text-muted">{item.label}</dt>
                <dd className="mt-0.5 text-lg font-semibold tabular-nums">{item.count}</dd>
              </div>
            ))}
          </dl>
          {byWork.size > 0 && (
            <ul className="space-y-1.5 text-sm">
              {[...byWork].map(([name, list]) => (
                <li key={name}>
                  <p className="font-medium [overflow-wrap:anywhere]">{name}</p>
                  <p className="text-xs text-muted">
                    {outcomesOf(list)
                      .map((item) => `${item.label} ${item.count}`)
                      .join(' · ')}
                  </p>
                </li>
              ))}
            </ul>
          )}
          <div className="border-t border-line pt-4">
            <OutcomeChart items={items} style={style} size={150} stacked done={done} />
          </div>
        </div>
      )}
      <NotesLine items={dayNotes} className="border-t border-line px-4 py-3 sm:px-5" />
    </Panel>
  );
}

/* For an assistant manager over several departments: each one with its
   people and the month so far, to pick one. */

function DepartmentsOverview({ items, current, onPick }) {
  return (
    <Panel>
      <PanelTitle>Departments, this month so far</PanelTitle>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-line text-left text-xs text-muted">
              <th className="px-4 py-2 font-medium sm:px-5">Department</th>
              <th className="px-2 py-2 text-right font-medium">People</th>
              <th className="px-2 py-2 text-right font-medium">Target</th>
              <th className="px-2 py-2 text-right font-medium">Done</th>
              <th className="w-40 px-4 py-2 font-medium sm:px-5">
                <span className="sr-only">How much is done</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {items.map((item) => {
              const share = item.target > 0 ? Math.round((item.achieved / item.target) * 100) : null;
              const picked = item.name === current;
              return (
                <tr
                  key={item.id}
                  onClick={() => onPick(item)}
                  className={`cursor-pointer border-b border-line last:border-b-0 hover:bg-sunken ${picked ? 'bg-accent-soft/60' : ''}`}
                >
                  <td className="px-4 py-2.5 sm:px-5">
                    <button type="button" onClick={() => onPick(item)} className={`text-left font-medium ${picked ? 'text-accent' : ''}`}>
                      {item.name}
                    </button>
                  </td>
                  <td className="px-2 py-2.5 text-right tabular-nums">{item.people}</td>
                  <td className="px-2 py-2.5 text-right tabular-nums">{item.target}</td>
                  <td className="px-2 py-2.5 text-right tabular-nums">{item.achieved}</td>
                  <td className="px-4 py-2.5 sm:px-5">
                    {share === null ? (
                      <span className="text-xs text-muted">No targets yet</span>
                    ) : (
                      <span className="flex items-center gap-2">
                        <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-sunken">
                          <span
                            className={`block h-full rounded-full ${share >= 100 ? 'bg-approved' : 'bg-accent'}`}
                            style={{ width: `${Math.min(100, share)}%` }}
                          />
                        </span>
                        <span className="w-10 text-right text-xs tabular-nums text-muted">{share}%</span>
                      </span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}

// The assistant manager's switch. Public (the default): HR and the managers
// see the department's work too. Private: only the department itself does.
// Other departments never see it either way.
function VisibilitySwitch({ department, visibility }) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const change = useMutation({
    mutationFn: (keep) => api.patch('/work/visibility', { department, private: keep }),
    onSuccess: (_data, keep) => {
      queryClient.invalidateQueries({ queryKey: ['work'] });
      toast.success(
        keep ? 'Work is private' : 'Work is public',
        keep ? 'Only this department sees its work now.' : "HR and the managers can see this department's work again.",
      );
    },
    onError: (error) => toast.error("Couldn't change it", error.message),
  });
  const options = [
    [false, 'Public', Eye, "HR and the managers see this department's work too"],
    [true, 'Private', Lock, 'Only this department sees its work'],
  ];
  return (
    <span
      role="group"
      aria-label="Who sees the work"
      className="inline-flex h-10 overflow-hidden rounded-lg border border-line bg-surface text-sm font-medium"
    >
      {options.map(([value, label, Icon, title], index) => {
        const on = visibility.private === value;
        return (
          <button
            key={label}
            type="button"
            title={title}
            aria-pressed={on}
            disabled={change.isPending || on}
            onClick={() => change.mutate(value)}
            className={`inline-flex items-center gap-1.5 px-3 transition-colors ${index ? 'border-l border-line' : ''} ${
              on ? (value ? 'bg-accent-soft text-accent' : 'bg-approved-soft text-approved') : 'text-muted hover:bg-sunken hover:text-ink'
            } disabled:cursor-default`}
          >
            <Icon className="h-4 w-4" aria-hidden="true" />
            {label}
          </button>
        );
      })}
    </span>
  );
}

// The page's less used actions, behind one button: work types, row order
// and the exports. Closes on a pick, a click outside or Escape.
function MoreMenu({ items }) {
  const [open, setOpen] = useState(false);
  const box = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const away = (event) => !box.current?.contains(event.target) && setOpen(false);
    const key = (event) => event.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', away);
    document.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('mousedown', away);
      document.removeEventListener('keydown', key);
    };
  }, [open]);
  if (!items.length) return null;
  return (
    <div ref={box} className="relative">
      <Button variant="secondary" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((now) => !now)}>
        <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
        More
        <ChevronDown className={`h-3.5 w-3.5 transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
      </Button>
      {open && (
        <div
          role="menu"
          className="absolute right-0 top-full z-30 mt-1.5 w-60 overflow-hidden rounded-lg border border-line bg-surface py-1 shadow-[0_16px_40px_-16px_rgb(0_0_0/0.35)] animate-pop-in"
        >
          {items.map(({ label, hint, icon: Icon, onClick, href, divider }) => {
            const look = `flex w-full items-start gap-2.5 px-3 py-2 text-left text-sm hover:bg-sunken ${divider ? 'border-t border-line' : ''}`;
            const body = (
              <>
                <Icon className="mt-0.5 h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
                <span className="min-w-0">
                  <span className="block font-medium">{label}</span>
                  {hint && <span className="block text-xs text-muted">{hint}</span>}
                </span>
              </>
            );
            return href ? (
              <a key={label} role="menuitem" href={href} download className={look} onClick={() => setOpen(false)}>
                {body}
              </a>
            ) : (
              <button
                key={label}
                type="button"
                role="menuitem"
                className={look}
                onClick={() => {
                  setOpen(false);
                  onClick();
                }}
              >
                {body}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default function WorkTracker() {
  const { user } = useAuth();
  const [month, setMonth] = useState(null);
  const [department, setDepartment] = useState(null);
  // The work tracker opens on the dashboard.
  const [tab, setTab] = useState('dashboard');
  const [opened, setOpened] = useState(null);
  const [setting, setSetting] = useState(false);
  const [typesOpen, setTypesOpen] = useState(false);
  const [ordering, setOrdering] = useState(false);
  const [readingKey, setReading] = useState(null); // { title, user, date }
  const [search, setSearch] = useState('');

  const query = {
    month: month ?? undefined,
    department: department ?? undefined,
  };
  const {
    data: sheet,
    isPending,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ['work', month, department],
    queryFn: () => api.get(`/work/sheet${toQuery(query)}`),
    placeholderData: (previous) => previous,
  });
  // Every department the viewer looks after, with its counts.
  const { data: overview } = useQuery({
    queryKey: ['work', 'departments', month],
    queryFn: () => api.get(`/work/departments${toQuery({ month: month ?? undefined })}`),
    placeholderData: (previous) => previous,
  });
  const totals = useMemo(() => totalsOf(sheet?.entries ?? []), [sheet]);
  const notes = useMemo(() => commentsOf(sheet?.comments ?? []), [sheet]);
  const reading = readingKey ? { title: readingKey.title, list: notes[`${readingKey.user}|${readingKey.date}`] ?? [] } : null;

  if (isPending) return <RowsSkeleton rows={8} />;
  // Nothing to open (every department keeps its work private from HR and
  // the managers): the tab stays, and says so.
  if (isError && error?.status === 403) {
    return (
      <div>
        <PageHeading title="Work tracker">Daily targets and what everyone achieved, department by department.</PageHeading>
        <Panel>
          <Empty title="No work to show">{error.message}</Empty>
        </Panel>
      </div>
    );
  }
  if (isError) return <LoadError error={error} onRetry={refetch} />;

  const me = sheet.people.find((person) => person.id === user.id);
  const departmentList = overview?.items?.length ? overview.items : sheet.departments.map((name) => ({ id: name, name, on: true }));
  const pickDepartment = (item) => item && setDepartment(item.name);
  // Someone not on this sheet (a manager looking at another department) has
  // no day of their own to fill in.
  const shownTab = me || tab !== 'mine' ? tab : 'dashboard';
  // Excel keeps the sheet's colours, formulas and comment notes; CSV is the
  // plain numbers, for anything that reads a spreadsheet.
  const exportQuery = toQuery({ month: sheet.month, department: sheet.department });
  const exportHref = `/api/work/sheet.xlsx${exportQuery}`;
  const csvHref = `/api/work/sheet.csv${exportQuery}`;
  const openedTotal = opened ? totals[`${opened.person.id}|${opened.day.date}`] : null;
  const openedPerson = opened ? sheet.people.find((person) => person.id === opened.person.id) : null;

  // The page fills the screen: its top stays put and only the part below
  // scrolls (the sheet scrolls inside itself, like the Google Sheet).
  return (
    <div className="flex flex-col lg:h-[calc(100dvh-129px)] lg:min-h-[440px]">
      <div className="shrink-0">
        <PageHeading
          title="Work tracker"
          actions={
            <>
              {sheet.visibility?.canChange && <VisibilitySwitch department={sheet.department} visibility={sheet.visibility} />}
              {sheet.canLead && (
                <Button onClick={() => setSetting(true)}>
                  <Target className="h-4 w-4" aria-hidden="true" />
                  Set targets
                </Button>
              )}
              <MoreMenu
                items={[
                  ...(sheet.canLead
                    ? [
                        {
                          label: 'Work types',
                          hint: 'The kinds of work and what comes of them',
                          icon: Shapes,
                          onClick: () => setTypesOpen(true),
                        },
                      ]
                    : []),
                  ...(sheet.canManageTypes
                    ? [
                        {
                          label: 'Row order',
                          hint: 'Who comes first on the team sheet',
                          icon: ArrowUpDown,
                          onClick: () => setOrdering(true),
                        },
                      ]
                    : []),
                  {
                    label: 'Export to Excel',
                    hint: "With the sheet's colours, formulas and comments",
                    icon: Download,
                    href: exportHref,
                    divider: sheet.canLead || sheet.canManageTypes,
                  },
                  { label: 'Export as CSV', hint: 'The plain numbers', icon: FileText, href: csvHref },
                ]}
              />
            </>
          }
        >
          Daily targets and what everyone achieved, like the team sheet. Plus means more than the target, minus means less.
        </PageHeading>

        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <Tabs
            label="Work tracker views"
            tabs={[
              { id: 'dashboard', label: 'Dashboard' },
              ...(me ? [{ id: 'mine', label: 'My work' }] : []),
              { id: 'sheet', label: 'Team sheet' },
              ...(sheet.canLead ? [{ id: 'report', label: 'Report' }] : []),
            ]}
            value={shownTab}
            onChange={setTab}
          />
          <div className="flex flex-wrap items-center gap-2">
            {(shownTab === 'sheet' ||
              (shownTab === 'dashboard' &&
                (!me || me.position !== 'employee' || sheet.people.some((person) => person.reportsTo === me.id)))) && (
              <SearchField value={search} onChange={setSearch} label="Search people" className="w-full sm:w-56" />
            )}
            {departmentList.length > 1 && (
              <SelectBox
                aria-label="Department"
                value={sheet.department}
                onChange={(event) => pickDepartment(departmentList.find((item) => item.name === event.target.value))}
              >
                {departmentList.map((item) => (
                  <option key={item.id} value={item.name}>
                    {`${item.name}${item.people !== undefined ? ` · ${item.people}` : ''}`}
                  </option>
                ))}
              </SelectBox>
            )}
            {shownTab !== 'sheet' && (
              <div className="flex items-center gap-1">
                <IconButton label="Previous month" onClick={() => setMonth(shiftMonth(sheet.month, -1))}>
                  <ChevronLeft className="h-4 w-4" />
                </IconButton>
                <h2 className="min-w-36 text-center text-base font-semibold tabular-nums">{monthTitle(sheet.month)}</h2>
                <IconButton label="Next month" onClick={() => setMonth(shiftMonth(sheet.month, 1))}>
                  <ChevronRight className="h-4 w-4" />
                </IconButton>
              </div>
            )}
          </div>
        </div>
      </div>

      {shownTab === 'sheet' ? (
        <div className="h-[78dvh] min-h-[420px] lg:h-auto lg:min-h-0 lg:flex-1">
          {sheet.people.length === 0 ? (
            <Empty title="Nobody here yet">People in this department appear here.</Empty>
          ) : (
            <SheetGrid
              key={`${sheet.month}|${sheet.department}`}
              sheet={sheet}
              totals={totals}
              notes={notes}
              search={search}
              onOpenDay={(person, day) => setOpened({ person, day })}
              onMonth={setMonth}
            />
          )}
        </div>
      ) : (
        <div className="-mx-1 px-1 pb-2 lg:min-h-0 lg:flex-1 lg:overflow-y-auto">
          {shownTab === 'report' ? (
            <WorkReport key={`${sheet.month}|${sheet.department}`} sheet={sheet} />
          ) : shownTab === 'mine' && me ? (
            // Each tab's pieces have keys of their own: the same key on two
            // pieces mixed them up, and going back to Dashboard showed them twice.
            <div key="mine" className="space-y-4">
              {/* Someone who leads others sees the team on Dashboard, so
                  their own work's dashboard is here, at the top. */}
              {leadsHere(sheet, me) && (
                <MyDashboard
                  key={`my-dashboard|${sheet.month}|${sheet.department}`}
                  sheet={sheet}
                  me={me}
                  notes={notes}
                  onComments={(title, list) => setReading({ title, user: list[0]?.user, date: list[0]?.date })}
                />
              )}
              <MyDay
                key={`my-day|${sheet.month}|${sheet.department}`}
                sheet={sheet}
                me={me}
                totals={totals}
                tasks={sheet.tasks}
                notes={notes}
              />
            </div>
          ) : (
            <div key="dashboard" className="space-y-4">
              {/* A manager over several departments sees them all first. */}
              {(overview?.items?.length ?? 0) > 1 && (
                <DepartmentsOverview items={overview.items} current={sheet.department} onPick={pickDepartment} />
              )}
              <WorkDashboard
                key={`dashboard|${sheet.month}|${sheet.department}`}
                sheet={sheet}
                me={me}
                notes={notes}
                search={search}
                onComments={(title, list) => setReading({ title, user: list[0]?.user, date: list[0]?.date })}
              />
            </div>
          )}
        </div>
      )}

      <DayDialog
        key={opened ? `${opened.person.id}|${opened.day.date}` : 'none'}
        open={Boolean(opened)}
        person={openedPerson}
        day={opened?.day ?? sheet.days[0]}
        total={openedTotal}
        today={sheet.today}
        tasks={sheet.tasks}
        comments={opened ? notes[`${opened.person.id}|${opened.day.date}`] : []}
        focusComment={Boolean(opened?.comment)}
        dayNote={
          opened ? ((sheet.dayNotes ?? []).find((item) => item.user === opened.person.id && item.date === opened.day.date) ?? null) : null
        }
        assigners={sheet.assigners ?? {}}
        types={sheet.types ?? []}
        onClose={() => setOpened(null)}
      />
      {setting && <TargetsDialog open sheet={sheet} onClose={() => setSetting(false)} />}
      {typesOpen && (
        <WorkTypesDialog
          open
          types={sheet.types ?? []}
          department={sheet.department}
          canManage={sheet.canManageTypes}
          onClose={() => setTypesOpen(false)}
        />
      )}
      {ordering && <RowOrderDialog open people={sheet.people} department={sheet.department} onClose={() => setOrdering(false)} />}
      <Dialog
        open={Boolean(reading)}
        onClose={() => setReading(null)}
        title={reading ? `Comments, ${reading.title}` : 'Comments'}
        kind="modal"
      >
        {reading && <CommentList comments={reading.list} />}
      </Dialog>
    </div>
  );
}

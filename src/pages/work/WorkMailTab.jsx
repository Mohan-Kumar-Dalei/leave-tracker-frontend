import { useQuery } from '@tanstack/react-query';
import { Pencil, Plus, RotateCcw, Send, X } from 'lucide-react';
import { useState } from 'react';
import { SendingFrom } from '../../components/GmailConnect';
import { AddressField, SignatureCard } from '../../components/MailParts';
import { Button, Empty, FormError, Panel, PanelTitle, TextArea, TextInput } from '../../components/ui';
import { api } from '../../lib/api';
import { slashDate } from '../../lib/dates';
import { useDay } from './DayEditor';

// The "work details" mail of a day: who it goes to, its words, and the mail
// itself as it will arrive.

const at = (value) =>
  new Date(value).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true });

function SentLine({ sent, names }) {
  const people = sent.to.map((email) => names[email] ?? email).join(', ');
  if (sent.status === 'sending') return <span>Sending to {people}…</span>;
  if (sent.status === 'failed') return <span className="text-rejected">The last mail did not go. Send it again.</span>;
  return (
    <span className="text-approved">
      Mailed to {people}, {at(sent.createdAt)}. An update goes in the same thread.
    </span>
  );
}

// The table as it stands in the mail, on white like the mail itself.
function MailTable({ day, table }) {
  const cell = 'border border-black px-1.5 py-1';
  return (
    <div className="overflow-x-auto">
      <table className="w-full max-w-[38rem] border-collapse font-[Arial,Helvetica,sans-serif] text-[13px] text-black">
        <tbody>
          <tr className="bg-[#1155cc] text-white">
            <th className={`${cell} text-center font-bold`}>Date</th>
            <th colSpan={table.columns.length} className={`${cell} text-center font-bold`}>
              {slashDate(day)}
            </th>
          </tr>
          {[{ label: table.label, values: table.columns }, ...table.rows].map((row, index) => (
            // eslint-disable-next-line react/no-array-index-key
            <tr key={index} className={index % 2 ? 'bg-[#f3f3f3]' : 'bg-white'}>
              <th className={`${cell} text-left font-bold`}>{row.label}</th>
              {row.values.map((value, column) => (
                // eslint-disable-next-line react/no-array-index-key
                <td key={column} className={`${cell} text-center`}>
                  {value}
                </td>
              ))}
            </tr>
          ))}
          {table.note && (
            <tr className="bg-white">
              <th className={`${cell} text-left font-bold`}>Comment</th>
              <td colSpan={table.columns.length} className={`${cell} text-center`}>
                {table.note}
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

// The same table with every name and number in a box of its own, to change by
// hand. It changes the mail only; the work saved in My work stays as it is.
function TableEditor({ day, table, onChange }) {
  const cell = 'border border-black p-0';
  const box =
    'block h-8 w-full min-w-24 bg-transparent px-1.5 text-[13px] text-black focus:bg-[#e8f0fe] focus:outline-2 focus:-outline-offset-2 focus:outline-[#1155cc] max-sm:h-11 max-sm:text-base';
  const small = 'grid h-7 w-7 place-items-center rounded-md text-[#5f6368] hover:bg-[#f1f3f4] hover:text-[#b3261e] max-sm:h-11 max-sm:w-11';
  const at = (list, index, value) => list.map((item, i) => (i === index ? value : item));
  const without = (list, index) => list.filter((_, i) => i !== index);
  const setRow = (index, change) => onChange({ ...table, rows: at(table.rows, index, { ...table.rows[index], ...change }) });
  // Wide enough for what is in it, so no name or number is cut.
  const fit = (text) => ({ minWidth: `${Math.min(30, text.length + 3)}ch` });
  const names = (row) => row.label || 'this row';
  return (
    <div>
      <div className="overflow-x-auto pb-1">
        <table className="w-full border-collapse font-[Arial,Helvetica,sans-serif] text-[13px] text-black">
          <tbody>
            {table.columns.length > 1 && (
              <tr>
                <td />
                {table.columns.map((column, index) => (
                  // eslint-disable-next-line react/no-array-index-key
                  <td key={index}>
                    <button
                      type="button"
                      aria-label={`Remove the column ${column}`}
                      title="Remove this column"
                      className={`${small} mx-auto`}
                      onClick={() =>
                        onChange({
                          ...table,
                          columns: without(table.columns, index),
                          rows: table.rows.map((row) => ({ ...row, values: without(row.values, index) })),
                        })
                      }
                    >
                      <X className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </td>
                ))}
                <td />
              </tr>
            )}
            <tr className="text-white">
              <th className="border border-black bg-[#1155cc] px-1.5 py-1 text-center font-bold">Date</th>
              <th colSpan={table.columns.length} className="bg-[#1155cc] border border-black px-1.5 py-1 text-center font-bold">
                {slashDate(day)}
              </th>
              <td className="w-8" />
            </tr>
            <tr className="bg-white">
              <td className={cell}>
                <input
                  aria-label="Name of the first row"
                  maxLength={80}
                  value={table.label}
                  style={fit(table.label)}
                  onChange={(event) => onChange({ ...table, label: event.target.value })}
                  className={`${box} font-bold`}
                />
              </td>
              {table.columns.map((column, index) => (
                // eslint-disable-next-line react/no-array-index-key
                <td key={index} className={cell}>
                  <input
                    aria-label={`Name of column ${index + 1}`}
                    maxLength={120}
                    value={column}
                    style={fit(column)}
                    onChange={(event) => onChange({ ...table, columns: at(table.columns, index, event.target.value) })}
                    className={`${box} text-center`}
                  />
                </td>
              ))}
              <td />
            </tr>
            {table.rows.map((row, index) => (
              // eslint-disable-next-line react/no-array-index-key
              <tr key={index} className={index % 2 ? 'bg-white' : 'bg-[#f3f3f3]'}>
                <td className={cell}>
                  <input
                    aria-label={`Name of row ${index + 2}`}
                    maxLength={80}
                    placeholder="Row name"
                    value={row.label}
                    style={fit(row.label)}
                    onChange={(event) => setRow(index, { label: event.target.value })}
                    className={`${box} font-bold`}
                  />
                </td>
                {row.values.map((value, column) => (
                  // eslint-disable-next-line react/no-array-index-key
                  <td key={column} className={cell}>
                    <input
                      aria-label={`${names(row)}, ${table.columns[column]}`}
                      maxLength={300}
                      value={value}
                      style={fit(value)}
                      onChange={(event) => setRow(index, { values: at(row.values, column, event.target.value) })}
                      className={`${box} text-center`}
                    />
                  </td>
                ))}
                <td className="sticky right-0 w-8 bg-white pl-1">
                  <button
                    type="button"
                    aria-label={`Remove ${names(row)}`}
                    title="Remove this row"
                    className={small}
                    onClick={() => onChange({ ...table, rows: without(table.rows, index) })}
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </button>
                </td>
              </tr>
            ))}
            {table.note && (
              <tr className="bg-white">
                <th className="border border-black px-1.5 py-1 text-left font-bold">Comment</th>
                <td colSpan={table.columns.length} className={cell}>
                  <input
                    aria-label="Comment"
                    maxLength={2000}
                    value={table.note}
                    onChange={(event) => onChange({ ...table, note: event.target.value })}
                    className={`${box} text-center`}
                  />
                </td>
                <td />
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm font-medium text-[#1155cc]">
        {table.rows.length < 40 && (
          <button
            type="button"
            className="inline-flex items-center gap-1 hover:underline max-sm:min-h-11"
            onClick={() => onChange({ ...table, rows: [...table.rows, { label: '', values: table.columns.map(() => '') }] })}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Add a row
          </button>
        )}
        {table.columns.length < 12 && (
          <button
            type="button"
            className="inline-flex items-center gap-1 hover:underline max-sm:min-h-11"
            onClick={() =>
              onChange({
                ...table,
                columns: [...table.columns, ''],
                rows: table.rows.map((row) => ({ ...row, values: [...row.values, ''] })),
              })
            }
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Add a column
          </button>
        )}
      </div>
    </div>
  );
}

// The table in boxes holds text, whatever it was counted as.
const asText = (table) => ({
  ...table,
  columns: table.columns.map(String),
  rows: table.rows.map((row) => ({ label: row.label, values: row.values.map(String) })),
});

// The tab: the mail on one side, how it will arrive on the other. Work typed in
// My work and not saved yet is saved along with it.
export function WorkMailTab({ person, day, today, entries, types, dayNote, dayPicker, onWork }) {
  const { changes, errors, problem, info, mail, table, saving, setMail, submit } = useDay({
    person,
    day,
    today,
    entries,
    types,
    dayNote,
    mailing: true,
  });
  const [editing, setEditing] = useState(false);
  // `from` is the table My work made when the changing began.
  const made = table && asText(table);
  const shown = mail.table?.now ?? made;
  const before = Boolean(mail.table && !mail.table.from);
  const moved = Boolean(mail.table?.from && made && mail.table.from !== JSON.stringify(made));
  const { data: compose } = useQuery({ queryKey: ['compose'], queryFn: () => api.get('/me/compose') });
  const names = Object.fromEntries((compose?.contacts ?? []).map((contact) => [contact.email, contact.name]));
  const wrong = errors.mail ?? {};
  const sent = info?.sent;
  const again = sent && sent.status !== 'failed';
  const label = changes.length ? 'Save and send mail' : again ? 'Send an update' : 'Send mail';
  return (
    <div className="grid gap-4 *:min-w-0 lg:min-h-full lg:grid-cols-[5fr_6fr]">
      <Panel>
        <PanelTitle action={dayPicker}>Work details mail</PanelTitle>
        <div className="space-y-3 px-4 py-4 sm:px-5">
          {sent && (
            <p className="rounded-lg bg-sunken px-3 py-2 text-[13px]">
              <SentLine sent={sent} names={names} />
            </p>
          )}
          <SendingFrom />
          <div>
            <AddressField label="To" value={mail.to} names={names} error={wrong.to} onChange={(to) => setMail({ to })} />
            <div className="border-t border-line" />
            <AddressField label="CC" value={mail.cc} names={names} onChange={(cc) => setMail({ cc })} />
          </div>
          <TextInput
            label="Subject"
            maxLength={150}
            value={mail.subject}
            error={wrong.subject}
            onChange={(event) => setMail({ subject: event.target.value })}
          />
          <TextArea
            label="Message"
            rows={3}
            maxLength={2000}
            value={mail.message}
            error={wrong.message}
            onChange={(event) => setMail({ message: event.target.value })}
          />
          <FormError>{wrong.table ?? problem}</FormError>
          <div className="flex flex-wrap items-center justify-end gap-3">
            {changes.length > 0 && <p className="text-[13px] text-muted">Your unsaved work is saved with it.</p>}
            <Button
              className="max-sm:w-full"
              loading={saving}
              disabled={!info || !table || sent?.status === 'sending'}
              onClick={() => submit() && setEditing(false)}
            >
              <Send className="h-4 w-4" aria-hidden="true" />
              {label}
            </Button>
          </div>
        </div>
      </Panel>
      <Panel>
        <PanelTitle
          action={
            table && (
              <div className="flex items-center gap-2">
                {mail.table && (
                  <Button variant="ghost" onClick={() => setMail({ table: undefined })}>
                    <RotateCcw className="h-4 w-4" aria-hidden="true" />
                    <span className="max-sm:sr-only">Undo changes</span>
                  </Button>
                )}
                <Button variant="secondary" aria-pressed={editing} onClick={() => setEditing((now) => !now)}>
                  {!editing && <Pencil className="h-4 w-4" aria-hidden="true" />}
                  {editing ? 'Done' : 'Edit table'}
                </Button>
              </div>
            )
          }
        >
          How it will look
        </PanelTitle>
        {table && (editing || moved || before) && (
          <p className={`border-b border-line px-4 py-2 text-[13px] sm:px-5 ${moved ? 'bg-pending-soft text-pending' : 'text-muted'}`}>
            {moved
              ? 'My work has changed since you edited this table. Undo changes to take the new numbers.'
              : before && !editing
                ? 'This is the table as you last mailed it. Undo changes to take the numbers from My work.'
                : 'Change any name or number. It changes this mail only, not your saved work.'}
          </p>
        )}
        {table ? (
          <div className="space-y-4 overflow-hidden rounded-b-xl bg-white p-4 font-[Arial,Helvetica,sans-serif] text-[13px] text-[#202124] sm:p-5">
            <p className="break-words whitespace-pre-wrap">{mail.message}</p>
            {editing ? (
              <TableEditor
                day={day.date}
                table={shown}
                onChange={(now) => setMail({ table: { now, from: mail.table ? mail.table.from : JSON.stringify(made) } })}
              />
            ) : (
              <MailTable day={day.date} table={shown} />
            )}
            <p>
              Thanks &amp; Regards
              <br />
              {person.name}
            </p>
            <SignatureCard signature={compose?.signature} />
          </div>
        ) : (
          <Empty title="Nothing to mail yet">
            Fill in what you achieved on this day first, then the mail shows here.
            <span className="mt-3 block">
              <Button variant="secondary" onClick={onWork}>
                Open My work
              </Button>
            </span>
          </Empty>
        )}
      </Panel>
    </div>
  );
}

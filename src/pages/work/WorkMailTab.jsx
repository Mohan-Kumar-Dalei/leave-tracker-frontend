import { useQuery } from '@tanstack/react-query';
import { Pencil, Plus, RotateCcw, Send, Trash2, X } from 'lucide-react';
import { Fragment, useState } from 'react';
import { SendingFrom, useCanMail } from '../../components/GmailConnect';
import { AddressField, SignatureCard } from '../../components/MailParts';
import { Button, Empty, FormError, Panel, PanelTitle, TextInput } from '../../components/ui';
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

// The table as it stands in the mail, on white like the mail itself: each
// piece of work under the last, its name and then what came of it.
function MailTable({ day, table }) {
  const left = 'w-1/2 border border-black px-1.5 py-1 text-left font-bold whitespace-nowrap';
  const right = 'w-1/2 border border-black px-1.5 py-1 text-center [overflow-wrap:anywhere]';
  const many = table.works.length > 1;
  return (
    <div className="overflow-x-auto">
      <table className="w-full max-w-[38rem] border-collapse font-[Arial,Helvetica,sans-serif] text-[13px] text-black">
        <tbody>
          <tr className="bg-[#1155cc] text-white">
            <th className={`${left} text-center!`}>Date</th>
            <th className={`${right} font-bold`}>{slashDate(day)}</th>
          </tr>
          {table.works.map((work, at) => (
            // eslint-disable-next-line react/no-array-index-key
            <Fragment key={at}>
              {/* With more than one, a tint shows where each begins. */}
              <tr className={many ? 'bg-[#dce6f9] font-bold' : 'bg-white'}>
                <th className={left}>{work.label}</th>
                <td className={right}>{work.name}</td>
              </tr>
              {work.rows.map((row, index) => (
                // eslint-disable-next-line react/no-array-index-key
                <tr key={index} className={index % 2 ? 'bg-white' : 'bg-[#f3f3f3]'}>
                  <th className={left}>{row.label}</th>
                  <td className={right}>{row.value}</td>
                </tr>
              ))}
            </Fragment>
          ))}
          {table.note && (
            <tr className="bg-white">
              <th className={left}>Comment</th>
              <td className={right}>{table.note}</td>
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
    'block h-8 w-full bg-transparent px-1.5 text-[13px] text-black focus:bg-[#e8f0fe] focus:outline-2 focus:-outline-offset-2 focus:outline-[#1155cc] max-sm:h-11 max-sm:text-base';
  const small = 'grid h-7 w-7 place-items-center rounded-md text-[#5f6368] hover:bg-[#f1f3f4] hover:text-[#b3261e] max-sm:h-11 max-sm:w-9';
  const link = 'inline-flex items-center gap-1 font-medium text-[#1155cc] hover:underline max-sm:min-h-11';
  const swap = (list, index, value) => list.map((item, i) => (i === index ? value : item));
  const without = (list, index) => list.filter((_, i) => i !== index);
  // A long name wraps, so the numbers beside it stay in view.
  const name = `${box} field-sizing-content h-auto! min-h-8 resize-none overflow-hidden py-1.5 leading-5 max-sm:min-h-11 max-sm:py-3`;
  const oneLine = (event) => event.target.value.replace(/\s*\n\s*/g, ' ');
  const setWork = (at, change) => onChange({ ...table, works: swap(table.works, at, { ...table.works[at], ...change }) });
  const many = table.works.length > 1;
  return (
    <div>
      <div className="overflow-x-auto pb-1">
        <table className="w-full table-fixed border-collapse font-[Arial,Helvetica,sans-serif] text-[13px] text-black">
          <tbody>
            <tr className="text-white">
              <th className="border border-black bg-[#1155cc] px-1.5 py-1 text-center font-bold">Date</th>
              <th className="border border-black bg-[#1155cc] px-1.5 py-1 text-center font-bold">{slashDate(day)}</th>
              <td className="w-8 max-sm:w-10" />
            </tr>
            {table.works.map((work, at) => {
              const setRow = (index, change) => setWork(at, { rows: swap(work.rows, index, { ...work.rows[index], ...change }) });
              return (
                // eslint-disable-next-line react/no-array-index-key
                <Fragment key={at}>
                  <tr>
                    <td className={`${cell} ${many ? 'bg-[#dce6f9]' : ''}`}>
                      <textarea
                        rows={1}
                        aria-label={`Label of work ${at + 1}`}
                        maxLength={80}
                        value={work.label}
                        onChange={(event) => setWork(at, { label: oneLine(event) })}
                        className={`${name} font-bold`}
                      />
                    </td>
                    <td className={`${cell} ${many ? 'bg-[#dce6f9]' : ''}`}>
                      <textarea
                        rows={1}
                        aria-label={`Name of work ${at + 1}`}
                        maxLength={120}
                        placeholder="Work name"
                        value={work.name}
                        onChange={(event) => setWork(at, { name: oneLine(event) })}
                        className={`${name} text-center ${many ? 'font-bold' : ''}`}
                      />
                    </td>
                    <td className="sticky right-0 w-8 bg-white pl-1">
                      {many && (
                        <button
                          type="button"
                          aria-label={`Remove ${work.name || 'this work'} and its rows`}
                          title="Remove this work"
                          className={small}
                          onClick={() => onChange({ ...table, works: without(table.works, at) })}
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      )}
                    </td>
                  </tr>
                  {work.rows.map((row, index) => (
                    // eslint-disable-next-line react/no-array-index-key
                    <tr key={index} className={index % 2 ? 'bg-white' : 'bg-[#f3f3f3]'}>
                      <td className={cell}>
                        <textarea
                          rows={1}
                          aria-label={`Name of row ${index + 1}, ${work.name}`}
                          maxLength={80}
                          placeholder="Row name"
                          value={row.label}
                          onChange={(event) => setRow(index, { label: oneLine(event) })}
                          className={`${name} font-bold`}
                        />
                      </td>
                      <td className={cell}>
                        <input
                          aria-label={`${row.label || 'Row'}, ${work.name}`}
                          maxLength={300}
                          value={row.value}
                          onChange={(event) => setRow(index, { value: event.target.value })}
                          className={`${box} text-center`}
                        />
                      </td>
                      <td className="sticky right-0 w-8 bg-white pl-1">
                        <button
                          type="button"
                          aria-label={`Remove ${row.label || 'this row'}, ${work.name}`}
                          title="Remove this row"
                          className={small}
                          onClick={() => setWork(at, { rows: without(work.rows, index) })}
                        >
                          <X className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </td>
                    </tr>
                  ))}
                  {work.rows.length < 40 && (
                    <tr>
                      <td colSpan={2} className="border border-black bg-white px-1.5 py-1">
                        <button
                          type="button"
                          className={link}
                          onClick={() => setWork(at, { rows: [...work.rows, { label: '', value: '' }] })}
                        >
                          <Plus className="h-4 w-4" aria-hidden="true" />
                          Add a row
                        </button>
                      </td>
                      <td />
                    </tr>
                  )}
                </Fragment>
              );
            })}
            {table.note && (
              <tr className="bg-white">
                <th className="border border-black px-1.5 py-1 text-left font-bold">Comment</th>
                <td className={cell}>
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
      {table.works.length < 40 && (
        <button
          type="button"
          className={`${link} mt-2 text-sm`}
          onClick={() =>
            onChange({ ...table, works: [...table.works, { label: 'Work Name', name: '', rows: [{ label: 'Total Number', value: '' }] }] })
          }
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          Add another work
        </button>
      )}
    </div>
  );
}

// The mail's words, changed where they stand in the mail.
function MessageEditor({ value, onChange }) {
  return (
    <textarea
      aria-label="Message"
      rows={3}
      maxLength={2000}
      placeholder="Write a line for the mail"
      value={value}
      onChange={(event) => onChange(event.target.value)}
      className="field-sizing-content block min-h-16 w-full resize-none rounded-md border border-[#c4c7cc] bg-white px-2 py-1.5 text-[13px] leading-5 text-black focus:bg-[#e8f0fe] focus:outline-2 focus:-outline-offset-2 focus:outline-[#1155cc] max-sm:text-base max-sm:leading-6"
    />
  );
}

// The tab: the mail on one side, how it will arrive on the other. Work typed in
// My work and not saved yet is saved along with it.
export function WorkMailTab({ person, day, today, entries, types, dayNote, dayPicker, onWork }) {
  const { changes, errors, problem, info, mail, words, made, renewed, asSent, saving, setMail, submit } = useDay({
    person,
    day,
    today,
    entries,
    types,
    dayNote,
    mailing: true,
  });
  const [editing, setEditing] = useState(false);
  const canMail = useCanMail();
  const shown = mail.sheet?.now ?? made;
  const before = Boolean(mail.sheet?.mailed);
  const moved = Boolean(mail.sheet?.from && made && mail.sheet.from !== JSON.stringify(made));
  const reworded = mail.message !== words;
  // New words go back first; a table from the last mail stays until asked again.
  const undo = () => setMail({ message: words, ...(before && reworded ? {} : { sheet: undefined }) });
  const { data: compose } = useQuery({ queryKey: ['compose'], queryFn: () => api.get('/me/compose') });
  const names = Object.fromEntries((compose?.contacts ?? []).map((contact) => [contact.email, contact.name]));
  const wrong = errors.mail ?? {};
  const sent = info?.sent;
  const again = sent && sent.status !== 'failed';
  const label = changes.length ? 'Save and send mail' : asSent ? 'Mail sent' : again ? 'Send an update' : 'Send mail';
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
          <FormError>{wrong.sheet ?? problem}</FormError>
          <div className="flex flex-wrap items-center justify-end gap-3">
            {changes.length > 0 && <p className="text-[13px] text-muted">Your unsaved work is saved with it.</p>}
            {asSent && <p className="text-[13px] text-muted">Edit the mail or add work to send an update.</p>}
            <Button
              className="max-sm:w-full"
              loading={saving}
              disabled={!info || !made || !canMail || asSent || sent?.status === 'sending'}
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
            made && (
              <div className="flex items-center gap-2">
                {(mail.sheet || reworded) && (
                  <Button variant="ghost" onClick={undo}>
                    <RotateCcw className="h-4 w-4" aria-hidden="true" />
                    <span className="max-sm:sr-only">Undo changes</span>
                  </Button>
                )}
                <Button variant="secondary" aria-pressed={editing} onClick={() => setEditing((now) => !now)}>
                  {!editing && <Pencil className="h-4 w-4" aria-hidden="true" />}
                  {editing ? 'Done' : 'Edit mail'}
                </Button>
              </div>
            )
          }
        >
          How it will look
        </PanelTitle>
        {made && (editing || moved || before || renewed) && (
          <p className={`border-b border-line px-4 py-2 text-[13px] sm:px-5 ${moved ? 'bg-pending-soft text-pending' : 'text-muted'}`}>
            {moved
              ? 'My work has changed since you edited this table. Undo changes to take the new numbers.'
              : renewed && !editing
                ? 'My work has changed since the last mail, so the table is made from it again. Anything you had edited needs editing again.'
                : before && !editing
                  ? 'This is the table as you last mailed it. Undo changes to take the numbers from My work.'
                  : 'Change the message, any name or number. It changes this mail only, not your saved work.'}
          </p>
        )}
        {made ? (
          <div className="space-y-4 overflow-hidden rounded-b-xl bg-white p-4 font-[Arial,Helvetica,sans-serif] text-[13px] text-[#202124] sm:p-5">
            <div>
              {editing ? (
                <MessageEditor value={mail.message} onChange={(message) => setMail({ message })} />
              ) : (
                <p className="break-words whitespace-pre-wrap">{mail.message}</p>
              )}
              {wrong.message && <p className="mt-1 text-[#b3261e]">{wrong.message}</p>}
            </div>
            {editing ? (
              <TableEditor
                day={day.date}
                table={shown}
                onChange={(now) => setMail({ sheet: { now, from: mail.sheet ? mail.sheet.from : JSON.stringify(made) } })}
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

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Archive, ArchiveRestore, FolderKanban, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { useState } from 'react';
import {
  Button,
  ConfirmDialog,
  Dialog,
  Empty,
  FormError,
  IconButton,
  LoadError,
  PageHeading,
  Panel,
  RowsSkeleton,
  inputClass,
} from '../../components/ui';
import { api } from '../../lib/api';
import { shortDate } from '../../lib/dates';
import { useToast } from '../../lib/toast';
import { BillableTag, hoursText } from './timeShared';

function Labelled({ id, label, children, hint }) {
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-[13px] font-medium">
        {label}
      </label>
      {children}
      {hint && <p className="mt-1 text-[12px] text-muted">{hint}</p>}
    </div>
  );
}

function useSave(onDone, message) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const [problem, setProblem] = useState('');
  const mutation = useMutation({
    mutationFn: ({ method, path, body }) => api[method](path, body),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['time'] });
      toast.success(message);
      onDone();
    },
    onError: (issue) => setProblem(issue.message),
  });
  return { mutation, problem, setProblem };
}

function ProjectDialog({ project, onClose }) {
  const [name, setName] = useState(project?.name ?? '');
  const [client, setClient] = useState(project?.client ?? '');
  const [description, setDescription] = useState(project?.description ?? '');
  const { mutation, problem, setProblem } = useSave(onClose, project ? 'Project saved' : 'Project added');
  const submit = () => {
    if (!name.trim()) return setProblem('Give the project a name.');
    const body = { name: name.trim(), client: client.trim(), description: description.trim() };
    return mutation.mutate(
      project ? { method: 'patch', path: `/time/projects/${project.id}`, body } : { method: 'post', path: '/time/projects', body },
    );
  };
  return (
    <Dialog
      open
      kind="modal"
      onClose={onClose}
      title={project ? 'Edit project' : 'New project'}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button loading={mutation.isPending} onClick={submit}>
            {project ? 'Save' : 'Add project'}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Labelled id="project-name" label="Project name">
          <input
            id="project-name"
            data-autofocus
            maxLength={80}
            value={name}
            onChange={(event) => setName(event.target.value)}
            className={inputClass(false)}
            placeholder="Like Contify (Internal)"
          />
        </Labelled>
        <Labelled id="project-client" label="Client" hint="Optional.">
          <input
            id="project-client"
            maxLength={80}
            value={client}
            onChange={(event) => setClient(event.target.value)}
            className={inputClass(false)}
          />
        </Labelled>
        <Labelled id="project-description" label="Description" hint="Optional.">
          <textarea
            id="project-description"
            rows={3}
            maxLength={500}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            className={`${inputClass(false)} h-auto! py-2`}
          />
        </Labelled>
        <FormError>{problem}</FormError>
      </div>
    </Dialog>
  );
}

// Who a job is for: everyone, or only the people ticked.
function PeoplePicker({ value, onChange }) {
  const [search, setSearch] = useState('');
  const { data } = useQuery({ queryKey: ['time', 'people'], queryFn: () => api.get('/time/reports/people') });
  const people = (data?.items ?? []).filter((person) =>
    `${person.name} ${person.employeeId} ${person.department}`.toLowerCase().includes(search.trim().toLowerCase()),
  );
  const toggle = (id) => onChange(value.includes(id) ? value.filter((item) => item !== id) : [...value, id]);
  return (
    <div className="rounded-xl border border-line">
      <div className="flex items-center gap-2 border-b border-line px-3">
        <Search className="h-4 w-4 text-muted" aria-hidden="true" />
        <input
          aria-label="Search people"
          placeholder="Search people"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          className="h-10 min-w-0 flex-1 bg-transparent text-sm focus:outline-none"
        />
        {value.length > 0 && (
          <button type="button" className="text-[13px] font-medium text-accent" onClick={() => onChange([])}>
            Clear ({value.length})
          </button>
        )}
      </div>
      <ul className="max-h-52 overflow-y-auto py-1">
        {people.map((person) => (
          <li key={person.id}>
            <label className="flex cursor-pointer items-center gap-2.5 px-3 py-1.5 text-sm hover:bg-sunken">
              <input
                type="checkbox"
                checked={value.includes(person.id)}
                onChange={() => toggle(person.id)}
                className="h-4 w-4 accent-accent"
              />
              <span className="min-w-0 flex-1 truncate">{person.name}</span>
              <span className="text-[12px] text-muted">{person.department}</span>
            </label>
          </li>
        ))}
        {!people.length && <li className="px-3 py-2 text-[13px] text-muted">Nobody matches.</li>}
      </ul>
    </div>
  );
}

function JobDialog({ project, job, onClose }) {
  const [name, setName] = useState(job?.name ?? '');
  const [description, setDescription] = useState(job?.description ?? '');
  const [billable, setBillable] = useState(job?.billable ?? false);
  const [startDate, setStart] = useState(job?.startDate ?? '');
  const [endDate, setEnd] = useState(job?.endDate ?? '');
  const [estimate, setEstimate] = useState(job?.estimatedHours ? String(job.estimatedHours) : '');
  const [assignees, setAssignees] = useState(job?.assignees?.map((person) => person.id) ?? []);
  const [some, setSome] = useState(Boolean(job?.assignees?.length));
  const { mutation, problem, setProblem } = useSave(onClose, job ? 'Job saved' : 'Job added');

  const submit = () => {
    if (!name.trim()) return setProblem('Give the job a name.');
    if (startDate && endDate && startDate > endDate) return setProblem('The end date is before the start date.');
    if (some && !assignees.length) return setProblem('Tick the people this job is for, or make it for everyone.');
    const hours = estimate.trim() ? Number(estimate) : 0;
    if (!Number.isFinite(hours) || hours < 0) return setProblem('Write the estimated hours as a number.');
    const body = {
      name: name.trim(),
      description: description.trim(),
      billable,
      startDate: startDate || null,
      endDate: endDate || null,
      estimatedHours: hours,
      assignees: some ? assignees : [],
    };
    return mutation.mutate(
      job
        ? { method: 'patch', path: `/time/jobs/${job.id}`, body }
        : { method: 'post', path: '/time/jobs', body: { ...body, project: project.id } },
    );
  };

  return (
    <Dialog
      open
      onClose={onClose}
      title={job ? 'Edit job' : `New job in ${project.name}`}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button loading={mutation.isPending} onClick={submit}>
            {job ? 'Save' : 'Add job'}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Labelled id="job-name" label="Job name">
          <input
            id="job-name"
            data-autofocus
            maxLength={80}
            value={name}
            onChange={(event) => setName(event.target.value)}
            className={inputClass(false)}
            placeholder="Like Sourcing Rule"
          />
        </Labelled>
        <Labelled id="job-description" label="Description" hint="Optional.">
          <textarea
            id="job-description"
            rows={2}
            maxLength={500}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            className={`${inputClass(false)} h-auto! py-2`}
          />
        </Labelled>
        <label className="flex items-start gap-2.5 text-sm">
          <input
            type="checkbox"
            checked={billable}
            onChange={(event) => setBillable(event.target.checked)}
            className="mt-0.5 h-4 w-4 accent-accent"
          />
          <span>
            Billable
            <span className="block text-[13px] text-muted">New logs for this job start as billable. People can still change it.</span>
          </span>
        </label>
        <div className="grid grid-cols-2 gap-3">
          <Labelled id="job-start" label="Start date">
            <input
              id="job-start"
              type="date"
              value={startDate}
              onChange={(event) => setStart(event.target.value)}
              className={inputClass(false)}
            />
          </Labelled>
          <Labelled id="job-end" label="End date">
            <input
              id="job-end"
              type="date"
              value={endDate}
              onChange={(event) => setEnd(event.target.value)}
              className={inputClass(false)}
            />
          </Labelled>
        </div>
        <Labelled id="job-estimate" label="Estimated hours" hint="Optional, for the report.">
          <input
            id="job-estimate"
            inputMode="decimal"
            value={estimate}
            onChange={(event) => setEstimate(event.target.value)}
            className={`${inputClass(false)} w-40!`}
          />
        </Labelled>
        <fieldset className="space-y-2">
          <legend className="mb-1.5 text-[13px] font-medium">Who logs time to it</legend>
          <label className="flex items-center gap-2.5 text-sm">
            <input type="radio" name="job-people" checked={!some} onChange={() => setSome(false)} className="h-4 w-4 accent-accent" />
            Everyone
          </label>
          <label className="flex items-center gap-2.5 text-sm">
            <input type="radio" name="job-people" checked={some} onChange={() => setSome(true)} className="h-4 w-4 accent-accent" />
            Only some people
          </label>
          {some && <PeoplePicker value={assignees} onChange={setAssignees} />}
        </fieldset>
        <FormError>{problem}</FormError>
      </div>
    </Dialog>
  );
}

function ProjectCard({ project, onEdit, onAddJob, onEditJob, onArchive, onArchiveJob, onDelete, onDeleteJob }) {
  const [showArchived, setShowArchived] = useState(false);
  const jobs = project.jobs.filter((job) => showArchived || job.active);
  const archived = project.jobs.length - project.jobs.filter((job) => job.active).length;
  return (
    <Panel className={project.active ? '' : 'opacity-70'}>
      <div className="flex flex-wrap items-center gap-3 border-b border-line px-4 py-3 sm:px-5">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-accent-soft text-accent">
          <FolderKanban className="h-[18px] w-[18px]" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-[15px] font-semibold">
            {project.name}
            {!project.active && (
              <span className="ml-2 rounded-full bg-sunken px-2 py-0.5 text-[11px] font-medium text-muted">Archived</span>
            )}
          </h2>
          <p className="truncate text-[13px] text-muted">
            {[project.client, `${project.jobs.filter((job) => job.active).length} jobs`, `${hoursText(project.minutes)} logged`]
              .filter(Boolean)
              .join(' · ')}
          </p>
        </div>
        <div className="flex items-center gap-1">
          {project.active && (
            <Button variant="secondary" onClick={onAddJob}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              Job
            </Button>
          )}
          <IconButton label="Edit the project" onClick={onEdit}>
            <Pencil className="h-4 w-4" />
          </IconButton>
          <IconButton label={project.active ? 'Archive the project' : 'Bring the project back'} onClick={onArchive}>
            {project.active ? <Archive className="h-4 w-4" /> : <ArchiveRestore className="h-4 w-4" />}
          </IconButton>
          <IconButton label="Delete the project" className="hover:text-rejected!" onClick={onDelete}>
            <Trash2 className="h-4 w-4" />
          </IconButton>
        </div>
      </div>
      {jobs.length ? (
        <ul className="divide-y divide-line">
          {jobs.map((job) => {
            const used = job.estimatedHours ? Math.min(100, Math.round((job.minutes / 60 / job.estimatedHours) * 100)) : null;
            return (
              <li
                key={job.id}
                className={`flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5 sm:px-5 ${job.active ? '' : 'opacity-60'}`}
              >
                <div className="min-w-0 flex-[1_1_220px]">
                  <p className="flex flex-wrap items-center gap-2 text-sm font-medium">
                    {job.name}
                    <BillableTag billable={job.billable} />
                    {!job.active && <span className="text-[11px] font-normal text-muted">Archived</span>}
                  </p>
                  <p className="truncate text-[12px] text-muted">
                    {[
                      job.assignees.length ? `${job.assignees.length} ${job.assignees.length === 1 ? 'person' : 'people'}` : 'Everyone',
                      job.startDate || job.endDate
                        ? `${job.startDate ? shortDate(job.startDate) : '…'} to ${job.endDate ? shortDate(job.endDate) : '…'}`
                        : null,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                </div>
                <div className="w-36 text-right text-[13px] tabular-nums">
                  <span className="font-semibold">{hoursText(job.minutes)}</span>
                  {job.estimatedHours > 0 && <span className="text-muted"> / {job.estimatedHours}h</span>}
                  {used !== null && (
                    <span className="mt-1 block h-1 overflow-hidden rounded-full bg-sunken">
                      <span
                        className={`block h-full rounded-full ${used >= 100 ? 'bg-rejected' : 'bg-accent'}`}
                        style={{ width: `${used}%` }}
                      />
                    </span>
                  )}
                </div>
                <span className="flex">
                  <IconButton label={`Edit ${job.name}`} onClick={() => onEditJob(job)}>
                    <Pencil className="h-4 w-4" />
                  </IconButton>
                  <IconButton label={job.active ? `Archive ${job.name}` : `Bring ${job.name} back`} onClick={() => onArchiveJob(job)}>
                    {job.active ? <Archive className="h-4 w-4" /> : <ArchiveRestore className="h-4 w-4" />}
                  </IconButton>
                  <IconButton label={`Delete ${job.name}`} className="hover:text-rejected!" onClick={() => onDeleteJob(job)}>
                    <Trash2 className="h-4 w-4" />
                  </IconButton>
                </span>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="px-4 py-4 text-[13px] text-muted sm:px-5">No jobs yet. Add one so people can log time to this project.</p>
      )}
      {archived > 0 && (
        <button
          type="button"
          onClick={() => setShowArchived(!showArchived)}
          className="w-full border-t border-line px-4 py-2 text-left text-[13px] text-accent hover:bg-sunken sm:px-5"
        >
          {showArchived ? 'Hide archived jobs' : `Show ${archived} archived ${archived === 1 ? 'job' : 'jobs'}`}
        </button>
      )}
    </Panel>
  );
}

// The projects and jobs people log time to, for assistant managers,
// managers and HR to keep.
export default function Projects() {
  const queryClient = useQueryClient();
  const toast = useToast();
  const [editing, setEditing] = useState(null); // { kind: 'project'|'job', project, job }
  const { data, isPending, isError, error, refetch } = useQuery({
    queryKey: ['time', 'projects'],
    queryFn: () => api.get('/time/projects'),
  });
  const toggle = useMutation({
    mutationFn: ({ path, active }) => api.patch(path, { active }),
    onSuccess: (_result, { active, name }) => {
      queryClient.invalidateQueries({ queryKey: ['time'] });
      toast.success(active ? `${name} is back` : `${name} archived`, active ? null : 'Its logged hours stay in the reports.');
    },
    onError: (issue) => toast.error('Could not change it', issue.message),
  });
  // Deleting: only what has no hours logged; otherwise the dialog offers
  // to archive it, so the hours stay in timesheets and reports.
  const [deleting, setDeleting] = useState(null); // { kind, item }
  const remove = useMutation({
    mutationFn: ({ kind, item }) => api.delete(`/time/${kind === 'project' ? 'projects' : 'jobs'}/${item.id}`),
    onSuccess: (_result, { item }) => {
      queryClient.invalidateQueries({ queryKey: ['time'] });
      toast.success(`${item.name} deleted`);
      setDeleting(null);
    },
    onError: (issue) => {
      toast.error('Could not delete it', issue.message);
      setDeleting(null);
    },
  });
  const locked = deleting && deleting.item.minutes > 0;
  const deleteTitle = !deleting ? '' : locked ? `${deleting.item.name} has hours logged` : `Delete ${deleting.item.name}?`;
  const deleteBody = !deleting
    ? ''
    : locked
      ? `${hoursText(deleting.item.minutes)} is logged to this ${deleting.kind}, so it cannot be deleted: those hours stay in timesheets and reports. ${
          deleting.item.active ? 'Archive it instead, and nobody can log to it any more.' : 'It is already archived.'
        }`
      : deleting.kind === 'project'
        ? `The project and its ${deleting.item.jobs.length} ${deleting.item.jobs.length === 1 ? 'job' : 'jobs'} are removed for good. Nobody has logged time to them.`
        : 'The job is removed for good. Nobody has logged time to it.';

  return (
    <div className="space-y-4">
      <PageHeading
        title="Projects & jobs"
        actions={
          <Button onClick={() => setEditing({ kind: 'project' })}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            New project
          </Button>
        }
      >
        What everyone logs their time to, in both branches. A job for some people shows only to them.
      </PageHeading>
      {isPending ? (
        <RowsSkeleton rows={6} />
      ) : isError ? (
        <LoadError error={error} onRetry={refetch} />
      ) : !data.items.length ? (
        <Panel>
          <Empty title="No projects yet">
            Add a project, like Contify (Internal), then its jobs, like Sourcing Rule or Daily Sync Meeting.
          </Empty>
        </Panel>
      ) : (
        <div className="grid gap-4 xl:grid-cols-2">
          {data.items.map((project) => (
            <ProjectCard
              key={project.id}
              project={project}
              onEdit={() => setEditing({ kind: 'project', project })}
              onAddJob={() => setEditing({ kind: 'job', project })}
              onEditJob={(job) => setEditing({ kind: 'job', project, job })}
              onArchive={() => toggle.mutate({ path: `/time/projects/${project.id}`, active: !project.active, name: project.name })}
              onArchiveJob={(job) => toggle.mutate({ path: `/time/jobs/${job.id}`, active: !job.active, name: job.name })}
              onDelete={() => setDeleting({ kind: 'project', item: project })}
              onDeleteJob={(job) => setDeleting({ kind: 'job', item: job })}
            />
          ))}
        </div>
      )}
      {editing?.kind === 'project' && <ProjectDialog project={editing.project} onClose={() => setEditing(null)} />}
      {editing?.kind === 'job' && <JobDialog project={editing.project} job={editing.job} onClose={() => setEditing(null)} />}
      <ConfirmDialog
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        title={deleteTitle}
        body={deleteBody}
        confirmLabel={!locked ? 'Delete' : deleting.item.active ? 'Archive instead' : 'OK'}
        danger={!locked}
        loading={remove.isPending || toggle.isPending}
        onConfirm={() => {
          if (!locked) return remove.mutate(deleting);
          if (!deleting.item.active) return setDeleting(null);
          const path = `/time/${deleting.kind === 'project' ? 'projects' : 'jobs'}/${deleting.item.id}`;
          return toggle.mutate({ path, active: false, name: deleting.item.name }, { onSettled: () => setDeleting(null) });
        }}
      />
    </div>
  );
}

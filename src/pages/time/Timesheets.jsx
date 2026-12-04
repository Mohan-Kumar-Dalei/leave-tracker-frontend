import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronRight } from 'lucide-react';
import { useState } from 'react';
import { StatusBadge } from '../../components/StatusBadge';
import { Tabs } from '../../components/Tabs';
import { Button, Empty, LoadError, LoadingBar, PageHeading, Panel, RowsSkeleton } from '../../components/ui';
import { api, toQuery } from '../../lib/api';
import { useToast } from '../../lib/toast';
import { TimesheetDialog, hoursText, sheetRange } from './timeShared';

const STATUS_TABS = [
  { id: 'pending', label: 'Pending' },
  { id: 'approved', label: 'Approved' },
  { id: 'rejected', label: 'Rejected' },
  { id: 'all', label: 'All' },
];

function SheetRow({ sheet, review, onOpen, action }) {
  return (
    <li className="flex items-center gap-3 px-4 py-3 sm:px-5">
      <button type="button" onClick={() => onOpen(sheet.id)} className="flex min-w-0 flex-1 items-center gap-3 text-left">
        <div className="min-w-0 flex-1">
          {review && (
            <p className="truncate text-sm font-medium">
              {sheet.user.name}
              <span className="font-normal text-muted"> · {sheet.user.employeeId || sheet.user.department}</span>
            </p>
          )}
          <p className={review ? 'text-[13px] text-muted' : 'text-sm font-medium'}>{sheetRange(sheet)}</p>
          {!review && sheet.note && <p className="mt-0.5 text-[13px] text-rejected">{sheet.note}</p>}
          {!review && sheet.reviewedBy && sheet.status !== 'pending' && (
            <p className="mt-0.5 text-[12px] text-muted">
              {sheet.status === 'approved' ? 'Approved' : 'Rejected'} by {sheet.reviewedBy.name}
            </p>
          )}
        </div>
        <div className="text-right">
          <p className="text-sm font-semibold tabular-nums">{hoursText(sheet.minutes)}</p>
          <p className="text-[12px] tabular-nums text-muted">{hoursText(sheet.billableMinutes)} billable</p>
        </div>
        <StatusBadge status={sheet.status} />
        <ChevronRight className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
      </button>
      {action}
    </li>
  );
}

// The timesheets someone sent, with what became of them; one still waiting
// can be withdrawn to change its logs.
export function MyTimesheets() {
  const queryClient = useQueryClient();
  const toast = useToast();
  const [opened, setOpened] = useState(null);
  const { data, isPending, isError, error, refetch, isFetching } = useQuery({
    queryKey: ['time', 'timesheets', 'mine'],
    queryFn: () => api.get('/time/timesheets'),
  });
  const withdraw = useMutation({
    mutationFn: (id) => api.post(`/time/timesheets/${id}/withdraw`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['time'] });
      toast.success('Timesheet withdrawn', 'Its logs can be changed again.');
    },
    onError: (issue) => toast.error('Could not withdraw it', issue.message),
  });

  return (
    <div className="space-y-4">
      <PageHeading title="Timesheets">The weeks you sent for approval. Submit a week from Time logs.</PageHeading>
      <Panel>
        <LoadingBar show={isFetching && !isPending} />
        {isPending ? (
          <RowsSkeleton rows={5} />
        ) : isError ? (
          <LoadError error={error} onRetry={refetch} />
        ) : !data.items.length ? (
          <Empty title="No timesheets yet">Log your hours in Time logs, then submit the week for approval.</Empty>
        ) : (
          <ul className="divide-y divide-line">
            {data.items.map((sheet) => (
              <SheetRow
                key={sheet.id}
                sheet={sheet}
                onOpen={setOpened}
                action={
                  sheet.status === 'pending' ? (
                    <Button
                      variant="ghost"
                      className="shrink-0"
                      loading={withdraw.isPending && withdraw.variables === sheet.id}
                      onClick={() => withdraw.mutate(sheet.id)}
                    >
                      Withdraw
                    </Button>
                  ) : null
                }
              />
            ))}
          </ul>
        )}
      </Panel>
      <TimesheetDialog id={opened} onClose={() => setOpened(null)} />
    </div>
  );
}

// The timesheets of the people whose leave the viewer decides, to approve.
export function TimesheetApprovals() {
  const [status, setStatus] = useState('pending');
  const [opened, setOpened] = useState(null);
  const { data, isPending, isError, error, refetch, isFetching } = useQuery({
    queryKey: ['time', 'timesheets', 'review', status],
    queryFn: () => api.get(`/time/timesheets${toQuery({ scope: 'review', status })}`),
    placeholderData: (previous) => previous,
  });

  return (
    <div className="space-y-4">
      <PageHeading title="Timesheet approvals">
        Your team's weekly timesheets. Open one to see its logs, then approve or reject it.
      </PageHeading>
      <Tabs tabs={STATUS_TABS} value={status} onChange={setStatus} label="Timesheet status" />
      <Panel>
        <LoadingBar show={isFetching && !isPending} />
        {isPending ? (
          <RowsSkeleton rows={5} />
        ) : isError ? (
          <LoadError error={error} onRetry={refetch} />
        ) : !data.items.length ? (
          <Empty title={status === 'pending' ? 'Nothing waiting for you' : 'No timesheets here'}>
            {status === 'pending' ? 'Timesheets your team submits show up here.' : null}
          </Empty>
        ) : (
          <ul className="divide-y divide-line">
            {data.items.map((sheet) => (
              <SheetRow key={sheet.id} sheet={sheet} review onOpen={setOpened} />
            ))}
          </ul>
        )}
      </Panel>
      <TimesheetDialog id={opened} onClose={() => setOpened(null)} />
    </div>
  );
}

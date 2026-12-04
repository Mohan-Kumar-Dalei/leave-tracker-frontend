import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarClock, Check, X } from 'lucide-react';
import { useState } from 'react';
import { StatusBadge } from '../../components/StatusBadge';
import { Tabs } from '../../components/Tabs';
import { Button, Dialog, Empty, FormError, LoadError, LoadingBar, PageHeading, Panel, RowsSkeleton, inputClass } from '../../components/ui';
import { api, toQuery } from '../../lib/api';
import { useToast } from '../../lib/toast';
import { RegularizeDialog, dayLabel } from './attendanceShared';

const STATUS_TABS = [
  { id: 'pending', label: 'Pending' },
  { id: 'approved', label: 'Approved' },
  { id: 'rejected', label: 'Rejected' },
  { id: 'all', label: 'All' },
];

function RequestRow({ item, review, children }) {
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 sm:px-5">
      <div className="min-w-0 flex-[1_1_260px]">
        {review && (
          <p className="truncate text-sm font-medium">
            {item.user.name}
            <span className="font-normal text-muted"> · {item.user.employeeId || item.user.department}</span>
          </p>
        )}
        <p className={review ? 'text-[13px]' : 'text-sm font-medium'}>
          {dayLabel(item.date)} <span className="text-muted">·</span>{' '}
          <span className="tabular-nums">
            {item.checkIn} to {item.checkOut}
          </span>
        </p>
        <p className="mt-0.5 text-[13px] text-muted">{item.reason}</p>
        {item.note && <p className="mt-0.5 text-[13px] text-rejected">{item.note}</p>}
        {item.reviewedBy && item.status !== 'pending' && (
          <p className="mt-0.5 text-[12px] text-muted">
            {item.status === 'approved' ? 'Approved' : 'Rejected'} by {item.reviewedBy.name}
          </p>
        )}
      </div>
      <StatusBadge status={item.status} />
      {children}
    </li>
  );
}

// The requests someone sent to put a day right, and what became of them.
export function MyRegularizations() {
  const queryClient = useQueryClient();
  const toast = useToast();
  const [asking, setAsking] = useState(false);
  const { data, isPending, isError, error, refetch, isFetching } = useQuery({
    queryKey: ['attendance', 'regularizations', 'mine'],
    queryFn: () => api.get('/attendance/regularizations'),
  });
  const withdraw = useMutation({
    mutationFn: (id) => api.post(`/attendance/regularizations/${id}/withdraw`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['attendance'] });
      toast.success('Request withdrawn', 'It no longer counts towards this month.');
    },
    onError: (issue) => toast.error('Could not withdraw it', issue.message),
  });
  return (
    <div className="space-y-4">
      <PageHeading
        title="Regularizations"
        actions={
          <Button onClick={() => setAsking(true)}>
            <CalendarClock className="h-4 w-4" aria-hidden="true" />
            Regularize a day
          </Button>
        }
      >
        Forgot to check in or out? Ask to put the day right. It goes to whoever approves your leave.
      </PageHeading>
      {asking && <RegularizeDialog onClose={() => setAsking(false)} />}
      <Panel>
        <LoadingBar show={isFetching && !isPending} />
        {isPending ? (
          <RowsSkeleton rows={4} />
        ) : isError ? (
          <LoadError error={error} onRetry={refetch} />
        ) : !data.items.length ? (
          <Empty title="No requests yet">If you forget to check in or out, use Regularize a day above.</Empty>
        ) : (
          <ul className="divide-y divide-line">
            {data.items.map((item) => (
              <RequestRow key={item.id} item={item}>
                {item.status === 'pending' && (
                  <Button
                    variant="ghost"
                    loading={withdraw.isPending && withdraw.variables === item.id}
                    onClick={() => withdraw.mutate(item.id)}
                  >
                    Withdraw
                  </Button>
                )}
              </RequestRow>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}

// The team's requests, to approve (the day takes the times) or reject.
export function RegularizationApprovals() {
  const queryClient = useQueryClient();
  const toast = useToast();
  const [status, setStatus] = useState('pending');
  const [rejecting, setRejecting] = useState(null);
  const [note, setNote] = useState('');
  const [problem, setProblem] = useState('');
  const { data, isPending, isError, error, refetch, isFetching } = useQuery({
    queryKey: ['attendance', 'regularizations', 'review', status],
    queryFn: () => api.get(`/attendance/regularizations${toQuery({ scope: 'review', status })}`),
    placeholderData: (previous) => previous,
  });
  const decide = useMutation({
    mutationFn: ({ item, decision }) =>
      api.post(`/attendance/regularizations/${item.id}/review`, { decision, note: note.trim() || undefined }),
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ['attendance'] });
      toast.success(
        `Request ${result.regularization.status}`,
        `${result.regularization.user.name}, ${dayLabel(result.regularization.date)}`,
      );
      setRejecting(null);
      setNote('');
    },
    onError: (issue) => (rejecting ? setProblem(issue.message) : toast.error('Could not decide it', issue.message)),
  });

  return (
    <div className="space-y-4">
      <PageHeading title="Regularization approvals">Your team's requests to put a day's check-in or check-out right.</PageHeading>
      <Tabs tabs={STATUS_TABS} value={status} onChange={setStatus} label="Request status" />
      <Panel>
        <LoadingBar show={isFetching && !isPending} />
        {isPending ? (
          <RowsSkeleton rows={4} />
        ) : isError ? (
          <LoadError error={error} onRetry={refetch} />
        ) : !data.items.length ? (
          <Empty title={status === 'pending' ? 'Nothing waiting for you' : 'No requests here'} />
        ) : (
          <ul className="divide-y divide-line">
            {data.items.map((item) => (
              <RequestRow key={item.id} item={item} review>
                {item.status === 'pending' && (
                  <span className="flex gap-2">
                    <Button
                      variant="secondary"
                      onClick={() => {
                        setProblem('');
                        setRejecting(item);
                      }}
                    >
                      <X className="h-4 w-4" aria-hidden="true" />
                      Reject
                    </Button>
                    <Button
                      loading={decide.isPending && decide.variables?.item.id === item.id && decide.variables.decision === 'approved'}
                      onClick={() => decide.mutate({ item, decision: 'approved' })}
                    >
                      <Check className="h-4 w-4" aria-hidden="true" />
                      Approve
                    </Button>
                  </span>
                )}
              </RequestRow>
            ))}
          </ul>
        )}
      </Panel>
      <Dialog
        open={Boolean(rejecting)}
        kind="modal"
        onClose={() => setRejecting(null)}
        title="Reject this request?"
        footer={
          <>
            <Button variant="ghost" onClick={() => setRejecting(null)}>
              Keep it
            </Button>
            <Button
              variant="danger"
              loading={decide.isPending}
              onClick={() =>
                note.trim() ? decide.mutate({ item: rejecting, decision: 'rejected' }) : setProblem('Say why it is rejected.')
              }
            >
              Reject
            </Button>
          </>
        }
      >
        {rejecting && (
          <div className="space-y-3">
            <p className="text-sm">
              {rejecting.user.name}, {dayLabel(rejecting.date)}, {rejecting.checkIn} to {rejecting.checkOut}
            </p>
            <textarea
              aria-label="Why"
              data-autofocus
              rows={3}
              maxLength={500}
              value={note}
              onChange={(event) => setNote(event.target.value)}
              className={`${inputClass(false)} h-auto! py-2`}
              placeholder="Why is it rejected?"
            />
            <FormError>{problem}</FormError>
          </div>
        )}
      </Dialog>
    </div>
  );
}

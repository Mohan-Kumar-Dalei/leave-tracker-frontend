import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { KeyRound, Mail } from 'lucide-react';
import { Link } from 'react-router-dom';
import { z } from 'zod';
import { api } from '../lib/api';
import { rules, showServerError, useZodForm } from '../lib/forms';
import { useToast } from '../lib/toast';
import { Button, Panel, PasswordInput } from './ui';
import { useAppPath } from '../hooks/useAppPath';

// Leave mails go from a person's own Gmail once they save a Gmail App
// Password: 16 letters made in their Google account. Without one, mail goes
// from the app under their name, if the server has a mailbox; else not at all.

export const useGmail = () => useQuery({ queryKey: ['gmail'], queryFn: () => api.get('/me/gmail') });

// Whether a mail this person sends can go anywhere.
export function useCanMail() {
  const { data } = useGmail();
  return !data || data.connected || data.appCanMail !== false;
}

function AppPasswordConnect({ app }) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const form = useZodForm(z.object({ appPassword: rules.appPassword }), { appPassword: '' });
  const { errors } = form.formState;

  const save = useMutation({
    mutationFn: ({ appPassword }) => api.post('/me/gmail/app-password', { appPassword }),
    onSuccess: () => {
      form.reset();
      queryClient.invalidateQueries({ queryKey: ['gmail'] });
      toast.success('App Password saved', 'Your leave mails can now go from your Gmail.');
    },
    // Whatever Google or the server says is about the App Password box.
    onError: (issue) => showServerError(form, { field: 'appPassword', message: issue.message }, ['appPassword']),
  });

  const remove = useMutation({
    mutationFn: () => api.delete('/me/gmail/app-password'),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['gmail'] });
      toast.success('App Password removed');
    },
    onError: (issue) => toast.error('Could not remove it', issue.message),
  });

  return (
    <section>
      <h3 className="flex items-center gap-1.5 text-sm font-semibold">
        <KeyRound className="h-3.5 w-3.5 text-muted" aria-hidden="true" />
        Gmail App Password
      </h3>
      {!app.available && <p className="mt-1 text-sm text-muted">Not set up on the server yet.</p>}

      {app.available && app.connected && (
        <>
          <p className="mt-1 text-sm">
            Saved for <span className="font-medium">{app.email}</span>. If you change your Google password, add a new one here.
          </p>
          <Button variant="secondary" className="mt-3" loading={remove.isPending} onClick={() => remove.mutate()}>
            Remove App Password
          </Button>
        </>
      )}

      {app.available && !app.connected && (
        <>
          {app.needsReconnect && (
            <p role="status" className="mt-1 rounded-lg bg-pending-soft px-3 py-2 text-sm text-pending">
              Google stopped accepting your App Password, which happens after a password change. Make a new one below.
            </p>
          )}
          <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm text-muted">
            <li>Turn on 2-Step Verification in your Google account.</li>
            <li>
              Open{' '}
              <a
                href="https://myaccount.google.com/apppasswords"
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-accent hover:underline"
              >
                myaccount.google.com/apppasswords
              </a>{' '}
              and make one named TeamDesk.
            </li>
            <li>Paste the 16 letters here. It is checked with Gmail and saved encrypted.</li>
          </ol>
          <form className="mt-3 space-y-3" noValidate onSubmit={form.handleSubmit((fields) => save.mutate(fields))}>
            <p className="text-sm">
              Gmail: <span className="font-medium">{app.email}</span>
            </p>
            <PasswordInput
              label="App Password"
              autoComplete="off"
              maxLength={24}
              placeholder="abcd efgh ijkl mnop"
              error={errors.appPassword?.message}
              {...form.register('appPassword')}
            />
            <Button type="submit" loading={save.isPending}>
              Save App Password
            </Button>
          </form>
        </>
      )}
    </section>
  );
}

export function GmailPanel() {
  const { data } = useGmail();
  if (!data) return null;

  return (
    <Panel className="p-5">
      <h2 className="flex items-center gap-2 text-base font-semibold">
        <Mail className="h-4 w-4 text-muted" aria-hidden="true" />
        Send from your Gmail
      </h2>
      <p className="mt-1 text-sm text-muted">Your mails go from your own address and show in your Sent folder.</p>
      {data.available && !data.connected && data.appCanMail === false && (
        <p role="status" className="mt-2 rounded-lg bg-pending-soft px-3 py-2 text-sm text-pending">
          Until an App Password is saved, your leave and work mails do not go to anyone. The requests themselves still reach TeamDesk.
        </p>
      )}
      <div className="mt-4">
        <AppPasswordConnect app={data} />
      </div>
    </Panel>
  );
}

// One line above a mail being written: where it will be sent from, or that it
// cannot go. `still` says what happens all the same.
export function SendingFrom({ still }) {
  const appPath = useAppPath();
  const { data } = useGmail();
  if (!data?.available) {
    if (data?.appCanMail !== false) return null;
    return <p className="rounded-lg bg-pending-soft px-3 py-2 text-[13px] text-pending">Mail will not go: it is not set up on the server yet.</p>;
  }

  if (data.connected) {
    return (
      <p className="text-[13px] text-muted">
        Goes from your Gmail, <span className="text-ink">{data.email}</span>.
      </p>
    );
  }
  if (data.appCanMail === false) {
    return (
      <p role="status" className="rounded-lg bg-pending-soft px-3 py-2 text-[13px] text-pending">
        {data.needsReconnect ? 'Mail will not go: Google stopped accepting your App Password. ' : 'Mail will not go from your account yet. '}
        <Link to={appPath('/profile')} className="font-medium underline">
          {data.needsReconnect ? 'Add a new one' : 'Add your Gmail App Password'}
        </Link>{' '}
        first.{still && ` ${still}`}
      </p>
    );
  }
  return (
    <p className="text-[13px] text-muted">
      {data.needsReconnect ? 'Your Gmail App Password needs adding again. ' : 'Goes from the app under your name. '}
      <Link to={appPath('/profile')} className="font-medium text-accent hover:underline">
        Add your Gmail App Password
      </Link>{' '}
      to send from your own address.
    </p>
  );
}

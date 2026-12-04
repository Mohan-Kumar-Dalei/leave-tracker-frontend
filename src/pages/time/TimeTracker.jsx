import { Navigate, useParams } from 'react-router-dom';
import { useAuth } from '../../lib/auth';
import { isStaff } from '../../lib/home';
import Projects from './Projects';
import Reports from './Reports';
import TimeLogs from './TimeLogs';
import { MyTimesheets, TimesheetApprovals } from './Timesheets';

// The time tracker, like Zoho People's, for everyone: time logs (with the
// timer), timesheets sent for approval, and reports; assistant managers and
// managers also approve their team's timesheets and keep the projects.
const PAGES = { timesheets: MyTimesheets, reports: Reports };
const STAFF_PAGES = { approvals: TimesheetApprovals, projects: Projects };

export default function TimeTracker() {
  const { tab } = useParams();
  const { user } = useAuth();
  if (!tab) return <TimeLogs />;
  const Page = PAGES[tab] ?? (isStaff(user) ? STAFF_PAGES[tab] : null);
  if (!Page) return <Navigate to=".." relative="path" replace />;
  return <Page key={tab} />;
}

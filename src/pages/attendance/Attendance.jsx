import { Navigate, useParams } from 'react-router-dom';
import { useAuth } from '../../lib/auth';
import { isStaff } from '../../lib/home';
import MyAttendance from './MyAttendance';
import { MyRegularizations, RegularizationApprovals } from './Regularizations';
import TeamAttendance from './TeamAttendance';

// Attendance, like Zoho People's, for everyone: check in and out, their
// month, and regularization requests; assistant managers and managers also
// see their team's day and approve its requests.
const PAGES = { regularizations: MyRegularizations };
const STAFF_PAGES = { team: TeamAttendance, approvals: RegularizationApprovals };

export default function Attendance() {
  const { tab } = useParams();
  const { user } = useAuth();
  if (!tab) return <MyAttendance />;
  const Page = PAGES[tab] ?? (isStaff(user) ? STAFF_PAGES[tab] : null);
  if (!Page) return <Navigate to=".." relative="path" replace />;
  return <Page key={tab} />;
}

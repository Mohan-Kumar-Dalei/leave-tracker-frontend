import { useState } from 'react';
import { SegmentedTabs } from '../components/Tabs';
import { TeamCalendarView } from '../components/TeamCalendarView';
import { PageHeading, StickyTop } from '../components/ui';
import { AttendanceGrid } from './attendance/AttendanceGrid';

const VIEWS = [
  ['leave', 'Leave'],
  ['attendance', 'Attendance'],
];

// Who is away (Leave), and who was present or absent each day (Attendance).
export default function TeamCalendar() {
  const now = new Date();
  const [{ year, month }, setShown] = useState({ year: now.getFullYear(), month: now.getMonth() });
  const [view, setView] = useState('leave');
  const [department, setDepartment] = useState('');
  const switcher = <SegmentedTabs tabs={VIEWS} value={view} onChange={setView} label="Calendar view" />;
  const onMonthChange = (nextYear, nextMonth) => setShown({ year: nextYear, month: nextMonth });

  if (view === 'attendance') {
    return (
      <div className="space-y-4">
        <StickyTop>
          <PageHeading title="Team calendar" actions={switcher}>
            Present in green, absent in red, leave in blue, for every day of the month.
          </PageHeading>
        </StickyTop>
        <AttendanceGrid
          year={year}
          month={month}
          onMonthChange={onMonthChange}
          department={department}
          onDepartmentChange={setDepartment}
        />
      </div>
    );
  }
  return (
    <TeamCalendarView
      heading={
        <PageHeading title="Team calendar" actions={switcher}>
          See who is away. Click a date to see everyone on leave that day.
        </PageHeading>
      }
      year={year}
      month={month}
      onMonthChange={onMonthChange}
    />
  );
}

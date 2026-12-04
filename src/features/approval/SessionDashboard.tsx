import { Card } from 'antd';
import type { CalibrationSession } from '@/domain/calibration/types';
import {
  useFrozenCriteria,
  useSessionGraphs,
  useSessionResults,
} from '@/features/calibration-data/useTestData';
import { useSessionTests } from '@/features/calibration-records/useSessionData';
import { SessionResultsDashboard } from './SessionResultsDashboard';

export interface SessionDashboardProps {
  session: CalibrationSession;
}

/** Loads the stored calculation of a session and shows the results dashboard. */
export function SessionDashboard({ session }: SessionDashboardProps) {
  const tests = useSessionTests(session.id);
  const results = useSessionResults(session.id);
  const graphs = useSessionGraphs(session.id);
  const criteriaByTest = useFrozenCriteria(tests);

  if (!tests || !results || !graphs || !criteriaByTest) {
    return <Card loading />;
  }
  return (
    <SessionResultsDashboard
      session={session}
      tests={tests}
      results={results}
      graphs={graphs}
      criteriaByTest={criteriaByTest}
    />
  );
}

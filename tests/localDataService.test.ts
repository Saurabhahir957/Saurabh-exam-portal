import { beforeEach, describe, expect, it } from 'vitest';
import { getDataService, resetLocalDevDatabase } from '@/services/dataService';

describe('LocalDevDataService end-to-end flow', () => {
  beforeEach(() => {
    resetLocalDevDatabase();
  });

  it('registers a student as student role, joins SSC-GEOM-40, submits idempotently, and prevents unauthorized admin access', async () => {
    const svc = getDataService();
    const reg = await svc.registerStudent({
      full_name: 'Test Candidate',
      email: 'candidate@example.com',
      password: 'Password123!',
      roll_number: 'SSC-999',
      board_class: '10th SSC',
    });
    expect(reg.user.role).toBe('student');

    // Student cannot access admin stats
    await expect(svc.getPortalStats()).rejects.toThrow(/Forbidden/i);

    // Join exam by code
    const session = await svc.joinExamByCode('SSC-GEOM-40');
    expect(session.exam.exam_code).toBe('SSC-GEOM-40');
    expect(session.questions.length).toBe(15);

    // Answer Q1 correctly ('B')
    await svc.saveResponse(session.attempt.id, 'q-ssc-01', {
      is_answered: true,
      response: { value: 'B' },
    });

    // Submit attempt
    const res1 = await svc.submitAttempt(session.attempt.id, false);
    expect(res1.evaluation_status).toBe('pending_evaluation');
    expect(res1.marks).toBe(1);

    // Duplicate submission is idempotent
    const res2 = await svc.submitAttempt(session.attempt.id, false);
    expect(res2.attempt_id).toBe(res1.attempt_id);

    // Admin login & manual evaluation + publish
    await svc.logout();
    await svc.login('admin.demo@saurabh-portal.local', 'Admin@1234');
    const published = await svc.saveManualEvaluation({
      attemptId: session.attempt.id,
      questionMarks: [{ questionId: 'q-ssc-13', manualMarks: 4, comment: 'Accurate bisector' }],
      overallFeedback: 'Good work',
      publish: true,
    });
    expect(published.evaluation_status).toBe('published');
    expect(published.marks).toBe(5);
  });
});

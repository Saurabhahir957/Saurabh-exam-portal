import { beforeEach, describe, expect, it } from 'vitest';
import { evaluateGeometryScene } from '@/geometry/geometryEvaluator';
import { PX_PER_CM, createEmptyScene } from '@/geometry/geometryMath';
import { evaluateObjectiveQuestion } from '@/services/evaluationEngine';
import { getDataService, resetLocalDevDatabase } from '@/services/dataService';
import type { AnswerKey, Question, StudentResponse } from '@/types/domain';

describe('Enterprise Security, Cross-Account Privacy, Certificates & Geometry Evaluation', () => {
  beforeEach(() => {
    resetLocalDevDatabase();
  });

  it('prevents cross-student access to results and certificates', async () => {
    const svc = getDataService();

    // Student A registers, takes exam, submits
    const stuA = await svc.registerStudent({
      full_name: 'Student Alpha',
      email: 'alpha@example.com',
      password: 'Password123!',
      board_class: '10th SSC',
    });
    const sessionA = await svc.joinExamByCode('SSC-GEOM-40');
    await svc.saveResponse(sessionA.attempt.id, 'q-ssc-01', { is_answered: true, response: { value: 'B' } });
    await svc.submitAttempt(sessionA.attempt.id, false);
    await svc.logout();

    // Admin evaluates, publishes, and issues certificate for Student A
    await svc.login('admin.demo@saurabh-portal.local', 'Admin@1234');
    await svc.saveManualEvaluation({
      attemptId: sessionA.attempt.id,
      questionMarks: [{ questionId: 'q-ssc-13', manualMarks: 4, comment: 'Good' }],
      overallFeedback: 'Well done',
      publish: true,
    });
    const cert = await svc.issueCertificate(sessionA.attempt.id, 'achievement');
    expect(cert.student_id).toBe(stuA.user.id);
    expect(cert.status).toBe('active');
    await svc.logout();

    // Student B registers and tries to access Student A's attempt/results/certificates
    await svc.registerStudent({
      full_name: 'Student Beta',
      email: 'beta@example.com',
      password: 'Password123!',
      board_class: '10th SSC',
    });

    await expect(svc.getResultDetail(sessionA.attempt.id)).rejects.toThrow(/Unauthorized/i);
    const betaResults = await svc.listStudentResults();
    expect(betaResults.length).toBe(0);
    const betaCerts = await svc.listCertificates(false);
    expect(betaCerts.length).toBe(0);

    // Public verification lookup succeeds by code without exposing private attempt responses
    const verified = await svc.getCertificateByVerificationCode(cert.verification_code);
    expect(verified?.student_name).toBe('Student Alpha');
    expect(verified?.status).toBe('active');
  });

  it('evaluates fill_blank with alternative answers and supports negative marking', () => {
    const q: Question = {
      id: 'q-fb',
      exam_id: 'e1',
      title: 'Blank',
      prompt: 'Sum of angles in triangle is ___ degrees',
      description: '',
      kind: 'fill_blank',
      options: [],
      marks: 2,
      position: 1,
      explanation: '',
      rubric: '',
      partial_marks_enabled: false,
      numerical_tolerance: 0,
      alternative_answers: ['180 degrees', 'one eighty'],
      difficulty: 'easy',
      subject_tag: 'Geometry',
      chapter_tag: 'Triangles',
    };
    const key: AnswerKey = { question_id: 'q-fb', answer: { value: '180' }, tolerance: 0, reference_solution: '' };
    const goodResp: StudentResponse = {
      attempt_id: 'a1',
      question_id: 'q-fb',
      response: { value: '180 degrees' },
      is_marked_for_review: false,
      is_answered: true,
      saved_at: new Date().toISOString(),
    };
    const badResp: StudentResponse = { ...goodResp, response: { value: '90' } };

    expect(evaluateObjectiveQuestion(q, goodResp, key, 0.25).awardedMarks).toBe(2);
    expect(evaluateObjectiveQuestion(q, badResp, key, 0.25).awardedMarks).toBe(-0.5);
  });

  it('deterministically evaluates structured Geometry Construction scenes', () => {
    const scene = createEmptyScene();
    scene.points.push(
      { id: 'p1', x: 100, y: 200, label: 'A' },
      { id: 'p2', x: 100 + 7 * PX_PER_CM, y: 200, label: 'B' },
      { id: 'p3', x: 100 + 3.5 * PX_PER_CM, y: 80, label: 'C' },
      { id: 'p4', x: 100 + 3.5 * PX_PER_CM, y: 320, label: 'D' }
    );
    scene.elements.push(
      { id: 'e1', type: 'segment', points: ['p1', 'p2'], color: '#0f294a', measurement: '7 cm' },
      { id: 'e2', type: 'line', points: ['p3', 'p4'], color: '#0f294a' }
    );

    const res = evaluateGeometryScene(scene, 4, {
      minPoints: 4,
      targetSegmentCm: 7,
      requirePerpendicular: true,
    });
    expect(res.awardedMarks).toBe(4);
    expect(res.requiresManualReview).toBe(true);
    expect(res.confidence).toBeLessThanOrEqual(0.65);
  });

  it('handles rechecking requests and notifications workflow', async () => {
    const svc = getDataService();
    await svc.login('student.demo@saurabh-portal.local', 'Student@1234');
    const session = await svc.joinExamByCode('SSC-GEOM-40');
    await svc.submitAttempt(session.attempt.id, false);
    const req = await svc.submitRecheckingRequest(session.attempt.id, 'Please recheck Q4');
    expect(req.status).toBe('pending');
    await svc.logout();

    await svc.login('admin.demo@saurabh-portal.local', 'Admin@1234');
    const reviewed = await svc.reviewRecheckingRequest(req.id, 'approved', 'Re-evaluated Q4');
    expect(reviewed.status).toBe('approved');

    await svc.logout();
    await svc.login('student.demo@saurabh-portal.local', 'Student@1234');
    const notifs = await svc.listNotifications();
    expect(notifs.some((n) => n.category === 'rechecking')).toBe(true);
  });
});

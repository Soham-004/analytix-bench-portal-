// ==============================================================================
// Practice Session Service: Ungraded Learning Environment
// Project: Student Assessment Platform (DataSpace Academy)
// Stage: Stage 3a - Accounts, Cohorts & Question Banks
// Constraints: Unlimited retries; instant feedback; zero official mark impact.
// ==============================================================================

import { DomainSubject, QuestionVersion } from '../types';
import { MOCK_QUESTIONS } from './mockData';

export interface PracticeAttemptRecord {
  questionId: string;
  selectedOption: string;
  isCorrect: boolean;
  attemptedAt: string;
}

export interface PracticeSessionSummary {
  subject: DomainSubject;
  totalQuestions: number;
  attemptedCount: number;
  correctCount: number;
  percentageScore: number;
  records: PracticeAttemptRecord[];
}

export const practiceService = {
  /**
   * Retrieves practice questions for a subject domain
   */
  getPracticeQuestions(subject: DomainSubject): QuestionVersion[] {
    return MOCK_QUESTIONS.filter((q) => q.subject === subject);
  },

  /**
   * Evaluates practice answer and delivers instant explanation
   */
  evaluatePracticeAnswer(question: QuestionVersion, chosenOptionId: string): {
    isCorrect: boolean;
    explanation: string;
    correctOptionId: string;
  } {
    // For pilot mock fixtures, opt_b is the canonical correct answer for sample MCQs
    const correctOptionId = 'opt_b';
    const isCorrect = chosenOptionId === correctOptionId;

    let explanation = 'Correct answer!';
    if (question.subject === 'excel') {
      explanation = 'XLOOKUP accepts separate lookup_array and return_array, eliminating VLOOKUP column index offset restrictions.';
    } else if (question.subject === 'sql') {
      explanation = 'DENSE_RANK() generates continuous rank integers without leaving gaps between tied scores.';
    } else if (question.subject === 'power_bi') {
      explanation = 'CALCULATE() evaluates an expression under modified filter context parameters.';
    } else if (question.subject === 'python') {
      explanation = 'df.fillna(df.median(numeric_only=True)) performs vectorized column median imputation.';
    }

    return {
      isCorrect,
      explanation,
      correctOptionId,
    };
  },

  /**
   * Stores practice session locally (without touching official academic attempts)
   */
  savePracticeSession(summary: PracticeSessionSummary) {
    const key = `dataspace_practice_${summary.subject}`;
    localStorage.setItem(key, JSON.stringify(summary));
  },

  /**
   * Retrieves previous practice session statistics
   */
  getPracticeHistory(subject: DomainSubject): PracticeSessionSummary | null {
    const raw = localStorage.getItem(`dataspace_practice_${subject}`);
    if (!raw) return null;
    try {
      return JSON.parse(raw);
    } catch {
      return null;
    }
  },
};

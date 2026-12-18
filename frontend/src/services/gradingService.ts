// ==============================================================================
// Grading Service: Objective Auto-Scoring & Rubric Calculations
// Project: Student Assessment Platform (DataSpace Academy)
// Stage: Stage 4a - Objective & Manual Marking, Rubrics & CSV Export
// ==============================================================================

import { RubricCriterion, RubricScoreItem } from '../types';

export class GradingService {
  /**
   * Calculates multi-select question partial credit:
   * Formula: max(0, (Correct Selected - Incorrect Selected) / Total Correct) * Marks
   */
  public static calculateMultiSelectScore(
    selectedOptions: string[],
    correctOptions: string[],
    maxMarks: number
  ): number {
    if (!selectedOptions || selectedOptions.length === 0 || !correctOptions || correctOptions.length === 0) {
      return 0.0;
    }

    const correctSet = new Set(correctOptions);
    let correctSelected = 0;
    let incorrectSelected = 0;

    selectedOptions.forEach((opt) => {
      if (correctSet.has(opt)) {
        correctSelected++;
      } else {
        incorrectSelected++;
      }
    });

    const netScoreRatio = Math.max(0, (correctSelected - incorrectSelected) / correctOptions.length);
    const earnedMarks = Math.round(netScoreRatio * maxMarks * 100) / 100;
    return earnedMarks;
  }

  /**
   * Calculates overall percentage formatted to two decimal places
   */
  public static calculatePercentage(earnedMarks: number, maxMarks: number): number {
    if (maxMarks <= 0) return 0.0;
    const pct = (earnedMarks / maxMarks) * 100.0;
    return Math.round(pct * 100) / 100;
  }

  /**
   * Validates rubric criterion scores against maximum allowed marks
   */
  public static validateRubricScores(
    criterionScores: RubricScoreItem[],
    questionMaxMarks: number
  ): { isValid: boolean; total: number; error?: string } {
    const total = criterionScores.reduce((acc, c) => acc + c.awarded, 0);

    if (total < 0) {
      return { isValid: false, total, error: 'Awarded marks cannot be negative.' };
    }

    if (total > questionMaxMarks + 0.01) {
      return {
        isValid: false,
        total,
        error: `Awarded marks (${total}) exceed question maximum (${questionMaxMarks}).`,
      };
    }

    return { isValid: true, total };
  }
}

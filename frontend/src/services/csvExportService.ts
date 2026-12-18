// ==============================================================================
// CSV Export Service: Formula-Sanitized Reporting Engine
// Project: Student Assessment Platform (DataSpace Academy)
// Stage: Stage 4a - Objective & Manual Marking, Rubrics & CSV Export
// Security Rule (DEC-027): Neutralizes CSV Formula Injection (=, +, -, @).
// ==============================================================================

import { StudentAttempt } from '../types';

export class CsvExportService {
  /**
   * Sanitizes a cell string to prevent Excel / Spreadsheet formula execution
   */
  public static sanitizeCell(val: string | number | null | undefined): string {
    if (val === null || val === undefined) return '""';
    const str = String(val).trim();

    // Check for dangerous formula starters: =, +, -, @, \t, \r
    const dangerousPrefixes = ['=', '+', '-', '@', '\t', '\r'];
    let safeStr = str;
    if (dangerousPrefixes.some((p) => str.startsWith(p))) {
      safeStr = `'${str}`; // Prepend single quote to neutralize formula
    }

    // Escape double quotes
    const escaped = safeStr.replace(/"/g, '""');
    return `"${escaped}"`;
  }

  /**
   * Generates sanitized CSV string from cohort examination attempts
   */
  public static generateCohortReport(
    cohortName: string,
    assessmentTitle: string,
    attempts: StudentAttempt[]
  ): string {
    const headers = [
      'Candidate Name',
      'Student ID',
      'Cohort',
      'Assessment Title',
      'Submission Timestamp (UTC)',
      'Grading Status',
      'Integrity Status',
      'Earned Marks',
      'Max Marks',
      'Percentage (%)',
      'Pass / Fail Status',
      'Result Released',
    ];

    const rows = attempts.map((a) => [
      this.sanitizeCell(a.studentName),
      this.sanitizeCell(a.studentId.substring(0, 13)),
      this.sanitizeCell(cohortName),
      this.sanitizeCell(assessmentTitle),
      this.sanitizeCell(a.submittedAt ? new Date(a.submittedAt).toISOString() : 'Unsubmitted'),
      this.sanitizeCell(a.gradingStatus),
      this.sanitizeCell(a.reviewStatus),
      this.sanitizeCell(a.totalEarnedMarks?.toFixed(2) || '0.00'),
      this.sanitizeCell(a.totalMaxMarks || '100.00'),
      this.sanitizeCell(a.percentage ? `${a.percentage.toFixed(2)}%` : '0.00%'),
      this.sanitizeCell(a.isPassed ? 'PASSED' : 'FAILED'),
      this.sanitizeCell(a.isReleased ? 'YES' : 'NO'),
    ]);

    const csvContent = [headers.join(','), ...rows.map((r) => r.join(','))].join('\r\n');
    return csvContent;
  }

  /**
   * Triggers client-side browser file download of CSV
   */
  public static downloadCsv(filename: string, content: string) {
    const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', filename);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }
}

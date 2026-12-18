import React, { useState } from 'react';
import { RubricCriterion } from '../types';
import { Check, Award, MessageSquare } from 'lucide-react';

interface RubricMarkingFormProps {
  rubric: RubricCriterion[];
  maxMarks?: number;
  onSubmitGrade?: (earned: number, criterionScores: any[], feedback: string) => void;
  onSaveMarks?: (scores: Record<string, number>, feedback: string) => void;
  initialScores?: Record<string, number>;
  initialFeedback?: string;
}

export const RubricMarkingForm: React.FC<RubricMarkingFormProps> = ({
  rubric,
  maxMarks: propMaxMarks,
  onSubmitGrade,
  onSaveMarks,
  initialScores = {},
  initialFeedback = '',
}) => {
  const [scores, setScores] = useState<Record<string, number>>(initialScores);
  const [feedback, setFeedback] = useState<string>(initialFeedback);

  const handleScoreChange = (criterionName: string, marks: number) => {
    setScores((prev) => ({
      ...prev,
      [criterionName]: marks,
    }));
  };

  const totalEarned = Object.values(scores).reduce((sum, m) => sum + m, 0);
  const calculatedMax = rubric.reduce((sum, c) => sum + c.maxMarks, 0);
  const maxMarks = propMaxMarks ?? (calculatedMax > 0 ? calculatedMax : 20);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (onSubmitGrade) {
      const criterionScores = Object.entries(scores).map(([criterion, marks]) => ({ criterion, marks }));
      onSubmitGrade(totalEarned, criterionScores, feedback);
    }
    if (onSaveMarks) {
      onSaveMarks(scores, feedback);
    }
  };

  return (
    <form 
      onSubmit={handleSubmit} 
      className="p-6 rounded-3xl border shadow-xl space-y-5"
      style={{
        backgroundColor: '#3A2418',
        borderColor: 'rgba(168, 132, 98, 0.35)',
      }}
    >
      <div 
        className="flex items-center justify-between pb-3 border-b"
        style={{ borderColor: 'rgba(168, 132, 98, 0.25)' }}
      >
        <div>
          <h4 className="font-bold text-sm flex items-center gap-2" style={{ color: '#D5C4AE' }}>
            <Award className="w-4 h-4" style={{ color: '#D5C4AE' }} /> Rubric Evaluation Workspace
          </h4>
          <p className="text-xs opacity-80" style={{ color: '#D5C4AE' }}>Score each criterion according to standard descriptors.</p>
        </div>
        <div className="text-right">
          <span className="text-xs uppercase font-mono tracking-wider opacity-80" style={{ color: '#D5C4AE' }}>Total Awarded</span>
          <p className="text-xl font-bold font-mono" style={{ color: '#D5C4AE' }}>
            {totalEarned.toFixed(2)} <span className="text-xs font-normal opacity-75">/ {maxMarks} marks</span>
          </p>
        </div>
      </div>

      <div className="space-y-4">
        {rubric.map((criterion, idx) => (
          <div 
            key={idx} 
            className="p-4 rounded-2xl border space-y-2.5"
            style={{
              backgroundColor: 'rgba(26, 18, 14, 0.75)',
              borderColor: 'rgba(107, 74, 46, 0.6)',
            }}
          >
            <div className="flex justify-between items-center text-xs font-bold" style={{ color: '#D5C4AE' }}>
              <span>{criterion.criterion}</span>
              <span className="font-mono opacity-85">Max: {criterion.maxMarks} marks</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {criterion.levels.map((level, lIdx) => {
                const isSelected = (scores[criterion.criterion] ?? 0) === level.marks;
                return (
                  <button
                    type="button"
                    key={lIdx}
                    onClick={() => handleScoreChange(criterion.criterion, level.marks)}
                    className="p-3 rounded-xl border text-left text-xs transition cursor-pointer flex flex-col justify-between active:scale-95 shadow-xs"
                    style={{
                      backgroundColor: isSelected ? 'rgba(107, 74, 46, 0.75)' : 'rgba(26, 18, 14, 0.85)',
                      borderColor: isSelected ? '#A88462' : 'rgba(168, 132, 98, 0.3)',
                      boxShadow: isSelected ? '0 4px 15px rgba(0, 0, 0, 0.4)' : undefined,
                    }}
                  >
                    <div className="flex justify-between items-center font-bold mb-1">
                      <span style={{ color: '#D5C4AE' }}>{level.level}</span>
                      <span 
                        className="font-mono text-2xs px-2 py-0.5 rounded border"
                        style={{
                          backgroundColor: 'rgba(26, 18, 14, 0.8)',
                          borderColor: 'rgba(168, 132, 98, 0.4)',
                          color: '#D5C4AE',
                        }}
                      >
                        {level.marks}m
                      </span>
                    </div>
                    <p className="text-2xs opacity-80 line-clamp-2 leading-relaxed" style={{ color: '#D5C4AE' }}>
                      {level.descriptor}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      <div className="space-y-1.5">
        <label className="block text-xs font-semibold flex items-center gap-1.5" style={{ color: '#D5C4AE' }}>
          <MessageSquare className="w-3.5 h-3.5" style={{ color: '#D5C4AE' }} /> Qualitative Feedback to Student
        </label>
        <textarea
          rows={3}
          value={feedback}
          onChange={(e) => setFeedback(e.target.value)}
          placeholder="Explain marks awarded, formatting comments, formula syntax improvements..."
          className="w-full text-xs p-3.5 rounded-2xl border focus:outline-hidden transition"
          style={{
            backgroundColor: 'rgba(26, 18, 14, 0.8)',
            borderColor: 'rgba(168, 132, 98, 0.4)',
            color: '#D5C4AE',
          }}
        />
      </div>

      <button
        type="submit"
        className="w-full py-2.5 rounded-xl font-bold text-xs transition flex items-center justify-center gap-2 cursor-pointer shadow-lg active:scale-95 border"
        style={{
          backgroundColor: '#6B4A2E',
          borderColor: '#A88462',
          color: '#D5C4AE',
        }}
      >
        <Check className="w-4 h-4" style={{ color: '#D5C4AE' }} />
        <span style={{ color: '#D5C4AE' }}>Save & Commit Marks</span>
      </button>
    </form>
  );
};

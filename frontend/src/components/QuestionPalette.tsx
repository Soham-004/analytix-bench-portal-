import React from 'react';
import { Bookmark } from 'lucide-react';

interface QuestionPaletteProps {
  totalQuestions: number;
  currentIndex: number;
  answeredIndices: number[];
  flaggedIndices: number[];
  visitedIndices: number[];
  onSelect: (index: number) => void;
}

export const QuestionPalette: React.FC<QuestionPaletteProps> = ({
  totalQuestions,
  currentIndex,
  answeredIndices,
  flaggedIndices,
  visitedIndices,
  onSelect,
}) => {
  return (
    <nav 
      aria-label="Question palette" 
      className="p-4 rounded-2xl border shadow-md space-y-3"
      style={{
        backgroundColor: '#3A2418',
        borderColor: 'rgba(168, 132, 98, 0.35)',
      }}
    >
      <div 
        className="flex items-center justify-between pb-2 border-b"
        style={{ borderColor: 'rgba(168, 132, 98, 0.25)' }}
      >
        <h3 className="font-bold text-xs tracking-wider uppercase" style={{ color: '#D5C4AE' }}>
          Question Navigator
        </h3>
        <span className="text-xs font-mono font-medium opacity-85" style={{ color: '#D5C4AE' }}>
          {answeredIndices.length} / {totalQuestions} answered
        </span>
      </div>

      <div className="grid grid-cols-4 sm:grid-cols-5 gap-2">
        {Array.from({ length: totalQuestions }).map((_, idx) => {
          const isCurrent = idx === currentIndex;
          const isAnswered = answeredIndices.includes(idx);
          const isFlagged = flaggedIndices.includes(idx);
          const isVisited = visitedIndices.includes(idx);

          let btnBg = '#1A120E';
          let btnBorder = 'rgba(107, 74, 46, 0.6)';

          if (isAnswered) {
            btnBg = '#6B4A2E';
            btnBorder = '#A88462';
          } else if (isVisited) {
            btnBg = 'rgba(58, 36, 24, 0.8)';
            btnBorder = 'rgba(168, 132, 98, 0.4)';
          }

          return (
            <button
              key={idx}
              onClick={() => onSelect(idx)}
              className={`relative h-10 rounded-xl text-xs font-mono font-bold flex items-center justify-center border transition-all cursor-pointer active:scale-95 ${
                isCurrent ? 'ring-2 ring-[#D5C4AE] ring-offset-2 ring-offset-[#1A120E]' : ''
              }`}
              style={{
                backgroundColor: isCurrent ? '#A88462' : btnBg,
                borderColor: isCurrent ? '#D5C4AE' : btnBorder,
                color: isCurrent ? '#1A120E' : '#D5C4AE',
              }}
              aria-label={`Question ${idx + 1} ${
                isAnswered ? '(Answered)' : isVisited ? '(Visited)' : '(Unvisited)'
              } ${isFlagged ? '(Flagged for review)' : ''}`}
              aria-current={isCurrent ? 'true' : undefined}
            >
              <span style={{ color: isCurrent ? '#1A120E' : '#D5C4AE' }}>{idx + 1}</span>
              {isFlagged && (
                <Bookmark className="w-2.5 h-2.5 absolute top-1 right-1 fill-[#D97706]" style={{ color: '#D97706' }} />
              )}
            </button>
          );
        })}
      </div>

      <div 
        className="pt-3 border-t grid grid-cols-2 gap-2 text-2xs"
        style={{ borderColor: 'rgba(168, 132, 98, 0.25)', color: '#D5C4AE' }}
      >
        <div className="flex items-center gap-1.5">
          <span 
            className="w-3 h-3 rounded-md border inline-block" 
            style={{ backgroundColor: '#6B4A2E', borderColor: '#A88462' }}
          />
          <span>Answered</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span 
            className="w-3 h-3 rounded-md border inline-block" 
            style={{ backgroundColor: 'rgba(58, 36, 24, 0.8)', borderColor: 'rgba(168, 132, 98, 0.4)' }}
          />
          <span>Visited</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span 
            className="w-3 h-3 rounded-md border inline-block" 
            style={{ backgroundColor: '#1A120E', borderColor: 'rgba(107, 74, 46, 0.6)' }}
          />
          <span>Unvisited</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span 
            className="w-3 h-3 rounded-md border inline-block ring-1 ring-[#D5C4AE]" 
            style={{ backgroundColor: '#A88462', borderColor: '#D5C4AE' }}
          />
          <span>Current</span>
        </div>
      </div>
    </nav>
  );
};

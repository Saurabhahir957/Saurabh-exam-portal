import { SubjectWebGL } from './SubjectWebGL';
import { subjectVisualKind, type SubjectVisualKind } from '@/utils/subjectVisual';

const symbols: Partial<Record<SubjectVisualKind, readonly string[]>> = {
  portal: ['S', '∠', '✓', 'Σ', 'S', 'π'],
  mathematics: ['π', '√', '△', 'x²', '∑', '∞'],
  chemistry: ['H₂O', 'NaCl', 'H', 'O', 'C', 'N'],
  biology: ['DNA', 'BIO', 'A', 'T', 'G', 'C'],
  history: ['H', '◷', 'I', 'II', 'III', 'IV'],
  language: ['Aa', 'अ', 'श', 'A', 'B', 'C'],
  computing: ['{ }', '01', '⌘', '0', '1', 'IT'],
  commerce: ['₹', '%', '+', 'Σ', '−', '='],
  general: ['S', '✓', 'A', 'B', 'C', '1'],
};
const faces = ['front', 'back', 'left', 'right', 'top', 'bottom'] as const;

export function SubjectVisual({ subject, size = 'card' }: { subject: string; size?: 'card' | 'hero' }) {
  const kind = subjectVisualKind(subject);
  const globe = kind === 'geography';
  const atom = kind === 'physics';
  return (
    <span className={`subject-visual subject-visual--${size}`} data-subject={kind} aria-hidden="true">
      {(['portal','mathematics','geography','physics'].includes(kind))&&<SubjectWebGL kind={kind}/>}
      <span className="subject-stage">
        <span className="subject-aura" />
        {globe ? (
          <span className="subject-globe-system">
            <span className="subject-globe"><span className="subject-globe-map" /><span className="subject-globe-shade" /></span>
            <span className="subject-globe-ring" />
          </span>
        ) : atom ? (
          <span className="subject-atom">
            <span className="subject-nucleus" />
            {[0, 1, 2].map((i) => <span className={`atom-orbit atom-orbit-${i}`} key={i}><span className="atom-electron" /></span>)}
          </span>
        ) : (
          <span className="subject-cube">
            {faces.map((face, i) => <span key={face} className={`subject-face subject-face-${face}`}>{(symbols[kind] ?? symbols.general)![i]}</span>)}
          </span>
        )}
      </span>
    </span>
  );
}

/* Small shared pieces. */
import React from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Link } from 'react-router-dom';

/* Overlays are addresses, so the phone's back button closes them. `inside`
   tells the overlay that going back stays on this page. */
export function Open({ kind, id, keys, children, ...rest }) {
  return (
    <Link to={`/grubs/${kind}/${encodeURIComponent(id)}`} state={{ inside: true, keys }} {...rest}>
      {children}
    </Link>
  );
}

const MD = {
  a: ({ node, children, ...p }) => (
    <a {...p} target="_blank" rel="noreferrer">
      {children}
    </a>
  ),
  // Pictures belong on the wall; an address in the text never loads by itself.
  img: ({ src, alt }) => (
    <a href={src} target="_blank" rel="noreferrer">
      {alt || src}
    </a>
  ),
  h1: 'h3',
  h2: 'h3',
  h3: 'h4',
  table: ({ node, ...p }) => (
    <div className="gb-md__table">
      <table {...p} />
    </div>
  ),
};
export function Markdown({ children }) {
  if (!children) return null;
  return (
    <div className="gb-md">
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={MD}>
        {children}
      </ReactMarkdown>
    </div>
  );
}

/* Progress as a running stitch: sewn so far in red, the rest only marked. */
export function Stitches({ value, label, count = 12 }) {
  const sewn = Math.round((value / 100) * count);
  return (
    <span className="gb-stitches" role="img" aria-label={label}>
      {Array.from({ length: count }, (_, i) => (
        <i key={i} className={i < sewn ? 'on' : undefined} />
      ))}
    </span>
  );
}

const VERDICT = { good: 'Good', rough: 'Still rough', rejected: 'Not this one' };
const MARKS = {
  good: 'M4 13c2 1 4 4 5 6C12 12 16 7 21 4',
  rough: 'M3 14c2-5 4-5 5-1s3 4 5-1 4-5 8-1',
  rejected: 'M5 5c5 4 9 9 14 14M19 5C14 9 9 14 5 19',
};
/* A grease-pencil mark, as on a contact sheet. */
export function Verdict({ value }) {
  if (!value) return null;
  return (
    <span className={`gb-verdict gb-verdict--${value}`}>
      <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
        <path d={MARKS[value]} fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      {VERDICT[value]}
    </span>
  );
}

export const notesText = (n) => (n === 1 ? '1 comment' : `${n} comments`);

export const STATUS = {
  blocked: 'Stuck',
  working: 'Being made',
  review: 'Being checked',
  planned: 'Next',
  joined: 'In the game',
  dropped: 'Dropped',
};

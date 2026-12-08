import React from 'react';

/* A redaction bar `n` characters wide. The withheld text is not in the page. */
export default function R({ n = 10 }) {
  return (
    <span className="cs-redact" style={{ width: `${n * 0.55}em` }} role="img" aria-label="redacted">
      {' '}
    </span>
  );
}

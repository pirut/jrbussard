import React, { useState } from 'react';

const storageKey = 'survey.fieldNotes.v1';

function readNotes() {
  try {
    return window.localStorage.getItem(storageKey) || '';
  } catch {
    return '';
  }
}

export default function FieldNotes() {
  const [notes, setNotes] = useState(readNotes);
  const [status, setStatus] = useState('');

  function change(event) {
    const text = event.target.value;
    setNotes(text);
    try {
      if (text) window.localStorage.setItem(storageKey, text);
      else window.localStorage.removeItem(storageKey);
      setStatus(text ? 'Saved in this browser.' : 'Notes cleared from this browser.');
    } catch {
      setStatus('This browser could not save your notes. Copy them before leaving this page.');
    }
  }

  return (
    <details className="cs-entries cs-personal">
      <summary>Field notes <span>Local copy</span></summary>
      <label htmlFor="cs-observations">Time, position and observations</label>
      <p id="cs-local" className="cs-muted">
        These notes stay in this browser. The Commission receives no copy.
      </p>
      <textarea id="cs-observations" rows={5} value={notes} onChange={change} aria-describedby="cs-local" />
      <p role="status">{status}</p>
      {notes && (
        <button className="cs-linkbtn" type="button" onClick={() => {
          const file = new Blob([notes], { type: 'text/plain;charset=utf-8' });
          const url = URL.createObjectURL(file);
          const link = document.createElement('a');
          link.href = url;
          link.download = 'Survey-field-notes.txt';
          link.click();
          setTimeout(() => URL.revokeObjectURL(url), 1000);
        }}>Download a copy</button>
      )}
    </details>
  );
}

import React from 'react';
import { Link } from 'react-router-dom';

export default function Breadcrumb({ trail }) {
  return (
    <nav className="cs-crumbs" aria-label="Breadcrumb">
      <ol>
        <li>
          <Link to="/survey">Home</Link>
        </li>
        {trail.map(([label, to]) => (
          <li key={label}>{to ? <Link to={to}>{label}</Link> : <span aria-current="page">{label}</span>}</li>
        ))}
      </ol>
    </nav>
  );
}

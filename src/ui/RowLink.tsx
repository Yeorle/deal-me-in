import React from 'react';
import { Link } from 'react-router-dom';

// A link in a table row that reacts to clicks anywhere in it, and to the keyboard. The row
// needs the class `relative`, and so does any other button in it.
const RowLink: React.FC<{ to: string; children: React.ReactNode }> = ({ to, children }) => (
    <Link to={to} className="font-semibold text-ink after:absolute after:inset-0 after:content-['']">
        {children}
    </Link>
);

export default RowLink;

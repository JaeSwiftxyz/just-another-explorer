import { motion } from 'motion/react';
import type { ReactNode } from 'react';
import { stagger } from '../lib/stagger';

/** A table in a raised card; rows are `motion.tr` with the stagger `item` variants. */
export default function DataTable({ label, columns, children }: { label: string; columns: string[]; children: ReactNode }) {
  return (
    // focusable so a keyboard user can scroll it sideways on a narrow screen
    <div className="neu-raised card table-card" role="region" aria-label={label} tabIndex={0}>
      <table>
        <thead>
          <tr>
            {columns.map((column) => (
              <th key={column} scope="col" className="label">
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <motion.tbody {...stagger}>{children}</motion.tbody>
      </table>
    </div>
  );
}

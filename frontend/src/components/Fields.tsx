import { motion } from 'motion/react';
import type { ReactNode } from 'react';
import { item, stagger } from '../lib/stagger';

/** Label/value pairs in a raised card; `false` entries are left out. */
export default function Fields({ fields }: { fields: ([string, ReactNode] | false)[] }) {
  return (
    <motion.dl className="neu-raised card fields" {...stagger}>
      {fields.map(
        (field) =>
          field && (
            <motion.div key={field[0]} variants={item}>
              <dt className="label">{field[0]}</dt>
              <dd>{field[1]}</dd>
            </motion.div>
          ),
      )}
    </motion.dl>
  );
}

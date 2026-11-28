import { normalizeDataDir } from './fsContent';

const changed = normalizeDataDir();
console.log(changed.length ? `content:normalize — rewrote ${changed.join(', ')}` : 'content:normalize — nothing to change');

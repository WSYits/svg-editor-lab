import { defaults } from '../src/host/defaults.js';

export const builtins = (await defaults(message => { throw new Error(message); })).registry;

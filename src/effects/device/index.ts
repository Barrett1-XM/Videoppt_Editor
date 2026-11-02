import { meta } from './meta';
import { render } from './render';
import type { EffectPlugin } from '../types';

export const deviceEffect: EffectPlugin = { meta, render };

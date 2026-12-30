import '@fontsource-variable/cairo/wght.css';
// The data file is chosen in vite.config.ts, so that code and data stay separate
import data from '@data';
import type { Data } from './data/types';
import { demoTopics } from './handbook/demo';
import { start } from './page';
import './styles.css';

start(data as unknown as Data, demoTopics);

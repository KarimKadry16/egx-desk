// "Test signals" for the browser tests: the invented companies of the recordings, without their pictures
import { ownSite } from '../../recording/own.ts';

ownSite(+process.argv[2]!, 'signals', new Map());

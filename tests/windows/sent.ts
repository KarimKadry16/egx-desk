// The file an invented sender gives to another person: for the test of the finished program and for the guide
import { figureId, seal } from '../../local/figures.ts';
import { fileText, makeFile } from '../../local/shared.ts';
import { figure, invented, world } from '../local/world.ts';

export function sentFile() {
  const sender = world(['XAAA']);
  const report = invented();
  report.bank = false;
  report.figures.push(
    figure({ key: 'cash', printed: '6,000' }),
    figure({ key: 'invest', printed: '700' }),
    figure({ key: 'interest', printed: '500' }),
  );
  sender.setFigures({ XAAA: report });
  for (const f of report.figures)
    sender.store.saveCheck('XAAA', figureId(f), { answer: 'correct', seal: seal(report, f), at: '' }, '2026-12-27');
  return fileText(makeFile(sender.store, ['XAAA'], new Date().toISOString().slice(0, 10))!);
}

// Going to the Handbook and back: the page looks as before, also what was typed in a form and not sent yet
const fields = () =>
  [...document.querySelectorAll<HTMLFormElement>('#view form')].map((form) =>
    [...form.elements].filter(
      (x): x is HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement =>
        x instanceof HTMLSelectElement ||
        x instanceof HTMLTextAreaElement ||
        (x instanceof HTMLInputElement && !['password', 'file'].includes(x.type)),
    ),
  );
const names = (list: ReturnType<typeof fields>) => list.map((f) => f.map((x) => x.name || x.id).join()).join(';');
const parts = () => [...document.querySelectorAll<HTMLDetailsElement>('#view details')];

/** Remembers the page that is shown now. The answer puts everything back once the same page is drawn again. */
export function remember() {
  const y = scrollY;
  const open = parts().map((d) => d.open);
  const list = fields();
  const form = names(list);
  const typed = list.map((f) => f.map((x) => x.value));
  return () => {
    const now = parts();
    if (now.length === open.length) now.forEach((d, i) => (d.open = open[i]!));
    const again = fields();
    // A form that has changed in the meantime stays as it is
    if (names(again) === form) again.forEach((f, i) => f.forEach((x, j) => (x.value = typed[i]![j]!)));
    scrollTo(0, y);
  };
}

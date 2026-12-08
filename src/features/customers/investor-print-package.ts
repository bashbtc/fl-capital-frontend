export const investorPackageTitle = 'Пакет документов инвестора';

export function composeInvestorPrintPackage(forms: readonly string[]): string {
  const bundle =
    document.implementation.createHTMLDocument(investorPackageTitle);
  bundle.documentElement.lang = 'ru';
  const parser = new DOMParser();
  const styles = new Set<string>();
  for (const html of forms) {
    const form = parser.parseFromString(html, 'text/html');
    for (const style of form.head.querySelectorAll('style')) {
      styles.add(style.textContent);
    }
    const section = bundle.createElement('section');
    section.className = 'investor-print-document';
    section.append(...form.body.childNodes);
    bundle.body.append(section);
  }
  const style = bundle.createElement('style');
  style.textContent = [
    ...styles,
    '@media print{.investor-print-document+.investor-print-document{break-before:page}}',
  ].join('\n');
  bundle.head.append(style);
  return `<!doctype html>${bundle.documentElement.outerHTML}`;
}

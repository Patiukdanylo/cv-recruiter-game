import { useState } from 'react';

/**
 * "How would a company's AI screener read my CV?" Runs entirely in this browser: the PDF is read with pdf.js,
 * nothing is uploaded. It is a rule-based simulation (text extraction + checks), not a real ATS.
 */
type Check = { ok: boolean; title: string; detail: string };
type Report = { score: number; words: number; checks: Check[]; found: string[]; missing: string[]; preview: string };

const SECTIONS: [string, RegExp][] = [
  ['Experience', /\b(experience|work history|employment|werkervaring)\b/i],
  ['Education', /\b(education|opleiding|studies)\b/i],
  ['Skills', /\b(skills|vaardigheden|competences|tech stack)\b/i],
];
const ACTION = /\b(built|led|created|designed|improved|reduced|increased|launched|developed|organised|organized|automated|delivered|managed)\b/gi;
const KEYWORDS = ['Git', 'SQL', 'Python', 'Java', 'JavaScript', 'TypeScript', 'React', 'Docker', 'Linux', 'API', 'Agile', 'Scrum', 'Testing', 'Cloud', 'C#', '.NET'];

async function extractText(file: File): Promise<{ text: string; pages: number | null }> {
  if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf'))
    return { text: await file.text(), pages: null };
  const pdfjs = await import('pdfjs-dist');
  const worker = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  const doc = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
  const pages: string[] = [];
  for (let i = 1; i <= Math.min(doc.numPages, 4); i++) {
    const page = await doc.getPage(i);
    const content = await page.getTextContent();
    pages.push(content.items.map((it) => ('str' in it ? it.str : '')).join(' '));
  }
  const count = doc.numPages;
  await doc.destroy();
  return { text: pages.join('\n'), pages: count };
}

function analyse(text: string, pages: number | null): Report {
  const clean = text.replace(/\s+/g, ' ').trim();
  const words = clean ? clean.split(' ').length : 0;
  const checks: Check[] = [];
  checks.push(
    words < 80
      ? { ok: false, title: 'Readable text', detail: `Only ${words} words found. Is it an image or a scan? Screeners can't read pictures.` }
      : { ok: true, title: 'Readable text', detail: `${words} words could be read.` },
  );
  for (const [name, re] of SECTIONS)
    checks.push({
      ok: re.test(clean),
      title: `"${name}" heading`,
      detail: re.test(clean) ? 'Found: the screener knows where this section starts.' : 'Not found. Use a plain, standard heading.',
    });
  const email = /[\w.+-]+@[\w-]+\.[\w.]+/.test(clean);
  checks.push({ ok: email, title: 'E-mail address', detail: email ? 'Found as text.' : 'Not found as text (an icon or image?).' });
  const actions = clean.match(ACTION)?.length ?? 0;
  checks.push({
    ok: actions >= 3,
    title: 'Action verbs',
    detail: `${actions} found (built, led, improved…). ${actions >= 3 ? 'Good.' : 'Start bullets with what you did.'}`,
  });
  const numbers = clean.match(/\b\d+(%|\+| ?(users|people|students|hours|weeks|k))\b/gi)?.length ?? 0;
  checks.push({ ok: numbers >= 1, title: 'Numbers / results', detail: numbers ? `${numbers} measurable results.` : 'No numbers. Add one result you can count.' });
  const symbols = (clean.match(/[^\w\s.,;:()@'"/&+%#-]/g)?.length ?? 0) / Math.max(1, clean.length);
  checks.push({
    ok: symbols < 0.02,
    title: 'Clean characters',
    detail: symbols < 0.02 ? 'No garbled icons or symbols.' : 'Lots of odd symbols: icons or columns may come out garbled.',
  });
  if (pages !== null) checks.push({ ok: pages <= 2, title: 'Length', detail: `${pages} page${pages === 1 ? '' : 's'}.` });
  const found = KEYWORDS.filter((k) => new RegExp(`(^|[^\\w])${k.replace(/[.+#]/g, '\\$&')}([^\\w]|$)`, 'i').test(clean));
  const missing = KEYWORDS.filter((k) => !found.includes(k)).slice(0, 6);
  const passed = checks.filter((c) => c.ok).length;
  const score = Math.round((passed / checks.length) * 80 + Math.min(20, found.length * 4));
  return { score, words, checks, found, missing, preview: clean.slice(0, 280) };
}

export function CvScanner({ onClose }: { onClose: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [report, setReport] = useState<Report | null>(null);

  const onFile = async (file?: File) => {
    if (!file) return;
    setError('');
    setReport(null);
    if (file.size > 8_000_000) return setError('That file is over 8 MB. Try a normal PDF export.');
    setBusy(true);
    try {
      const { text, pages } = await extractText(file);
      setReport(analyse(text, pages));
    } catch {
      setError("Couldn't read that file. Try a PDF exported from Word or Google Docs.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="flex flex-col gap-3" aria-label="Scan my own CV">
      <div className="flex items-center justify-between gap-2">
        <h2 className="m-0 text-[19px] font-extrabold">Scan my own CV</h2>
        <button type="button" className="ghost" onClick={onClose}>
          Close
        </button>
      </div>
      <p className="m-0 text-[13px] leading-snug text-muted">
        A rule-based simulation of a screener, not a real company's AI. Your file is read <b>in this browser only</b>:
        nothing is uploaded or saved.
      </p>
      <label className="ghost grid cursor-pointer place-items-center text-center" data-testid="cv-file-label">
        {busy ? 'Reading…' : 'Choose a PDF'}
        <input
          type="file"
          accept="application/pdf,.pdf,.txt"
          className="sr-only"
          data-testid="cv-file"
          onChange={(e) => void onFile(e.target.files?.[0])}
        />
      </label>
      {error && (
        <p role="alert" className="m-0 text-[13px] font-semibold text-bad">
          {error}
        </p>
      )}
      {report && (
        <div className="flex flex-col gap-2.5" data-testid="cv-report">
          <div className="flex items-center justify-between rounded-[12px] bg-[#0f1626] px-3.5 py-2 text-white">
            <span className="text-[13px] font-bold uppercase tracking-[.08em] text-[#8B95A8]">Screener score</span>
            <span className={`tabular text-[30px] font-extrabold ${report.score >= 70 ? 'text-[#3FD08C]' : report.score >= 45 ? 'text-[#F2C14E]' : 'text-[#FF6B6B]'}`}>
              {report.score}%
            </span>
          </div>
          <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
            {report.checks.map((c) => (
              <li key={c.title} className={`rounded-[10px] px-3 py-2 text-[13px] ${c.ok ? 'bg-good-tint' : 'bg-bad-tint'}`}>
                <b>{c.ok ? '✓' : '✕'} {c.title}</b> · {c.detail}
              </li>
            ))}
          </ul>
          <div className="label">Tech keywords the screener found</div>
          <div className="flex flex-wrap gap-1.5">
            {report.found.length ? report.found.map((k) => <span key={k} className="kw hit">✓ {k}</span>) : <span className="text-[13px] text-muted">None from the list.</span>}
            {report.missing.map((k) => (
              <span key={k} className="kw">
                {k}
              </span>
            ))}
          </div>
          <details className="text-[12px] text-muted">
            <summary>What the screener actually read</summary>
            <p className="m-0 mt-1 break-words">{report.preview || '(no text)'}…</p>
          </details>
          <p className="m-0 text-[12px] text-muted">Keywords only count if they match the job ad. Never stuff them in.</p>
        </div>
      )}
    </section>
  );
}

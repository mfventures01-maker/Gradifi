import { describe, expect, it } from 'vitest';
import {
  buildCanonicalTextDocument,
  findTextSpans,
  verifyOffsetSlice,
} from '../src/services/verify/canonicalTextOffsetService';
import {
  buildRenderedSegments,
  renderHighlightedHtml,
  resolveMatchedEvidenceSpans,
  stripHighlightingMarkup,
} from '../src/services/verify/matchedTextHighlightingService';
import { applyHighlights } from '../src/components/verify/highlightUtils';
import { buildCanonicalAnalysisDocument } from '../src/services/verify/documentNormalizer';
import {
  evaluateDocumentSimilarity,
  toCanonicalEvidenceText,
} from '../src/services/verify/deterministicEngine';
import type { SimilarityFinding } from '../src/services/verify/types';

function finding(
  text: string,
  start: number,
  end: number,
  findingId: string,
  matchMethod: SimilarityFinding['matchMethod'] = 'EXACT_PHRASE',
): SimilarityFinding {
  return {
    findingId,
    sourceDocumentId: 'student-doc',
    matchedDocumentId: 'source-doc',
    sourceSegment: text.slice(start, end),
    matchedSegment: text.slice(start, end),
    similarityScore: 100,
    matchMethod,
    sourceStart: start,
    sourceEnd: end,
    matchedStart: start,
    matchedEnd: end,
    offsetBasis: 'CANONICAL_EVIDENCE_TEXT_UTF16',
    provenance: 'DETERMINISTIC',
  };
}

describe('HOEOS P0 G5-to-G4 canonical offset certification', () => {
  it('takes a known-positive G5 finding through G4 and highlights the exact student passage', () => {
    const sharedPassage =
      'Federated learning across decoupled edge networks faces significant communication latency and security challenges. In this paper, we propose a novel quantum-inspired architectural paradigm for high-order evidence-oriented systems.';
    const studentRaw = `Student introduction.\n\n${sharedPassage}\n\nStudent conclusion.`;
    const sourceRaw = `Source abstract.\n\n${sharedPassage}\n\nSource conclusion.`;

    const student = buildCanonicalAnalysisDocument({ rawText: studentRaw, filename: 'student.txt' });
    const source = buildCanonicalAnalysisDocument({ rawText: sourceRaw, filename: 'source.txt' });
    const result = evaluateDocumentSimilarity(student, source);
    const knownPositive = result.findings.find(
      (item) =>
        Number.isInteger(item.sourceStart) &&
        Number.isInteger(item.sourceEnd) &&
        item.sourceSegment.length > 0,
    );

    expect(result.findings.length).toBeGreaterThan(0);
    expect(knownPositive).toBeDefined();

    const canonicalStudentText = toCanonicalEvidenceText(student.rawText);
    const start = knownPositive!.sourceStart!;
    const end = knownPositive!.sourceEnd!;
    expect(canonicalStudentText.slice(start, end)).toBe(knownPositive!.sourceSegment);

    const rendered = applyHighlights(canonicalStudentText, [knownPositive!]);
    const marked = rendered.filter((segment) => segment.findingId === knownPositive!.findingId);
    expect(marked).toHaveLength(1);
    expect(marked[0].start).toBe(start);
    expect(marked[0].end).toBe(end);
    expect(marked[0].text).toBe(knownPositive!.sourceSegment);
    expect(rendered.map((segment) => segment.text).join('')).toBe(canonicalStudentText);
  });

  it('preserves UTF-16 half-open offsets with emoji, accented characters, combining marks and non-Latin text', () => {
    const canonicalText = '🚀 Preface: café; decomposed e\u0301; 東京. Exact copied evidence passage.';
    const phrase = 'Exact copied evidence passage.';
    const spans = findTextSpans(canonicalText, phrase);

    expect(spans).toHaveLength(1);
    expect(spans[0].startOffset).toBe(canonicalText.indexOf(phrase));
    expect(spans[0].endOffset).toBe(spans[0].startOffset + phrase.length);
    expect(canonicalText.slice(spans[0].startOffset, spans[0].endOffset)).toBe(phrase);
    expect(verifyOffsetSlice(canonicalText, {
      startOffset: spans[0].startOffset,
      endOffset: spans[0].endOffset,
      text: phrase,
    })).toBe(true);

    const unicodeFinding = finding(canonicalText, spans[0].startOffset, spans[0].endOffset, 'unicode-positive');
    const segments = applyHighlights(canonicalText, [unicodeFinding]);
    const marked = segments.find((segment) => segment.findingId === 'unicode-positive');
    expect(marked?.text).toBe(phrase);
    expect(marked?.start).toBe(spans[0].startOffset);
    expect(segments.map((segment) => segment.text).join('')).toBe(canonicalText);
  });

  it('resolves every repeated and overlapping occurrence without confusing identical passages', () => {
    const repeatedText = 'echo echo echo';
    const repeated = findTextSpans(repeatedText, 'echo');
    expect(repeated.map((span) => span.startOffset)).toEqual([0, 5, 10]);
    expect(repeated.every((span) => repeatedText.slice(span.startOffset, span.endOffset) === 'echo')).toBe(true);

    const overlapText = 'aaaaa';
    const overlapping = findTextSpans(overlapText, 'aaa');
    expect(overlapping.map((span) => [span.startOffset, span.endOffset])).toEqual([
      [0, 3],
      [1, 4],
      [2, 5],
    ]);
    expect(overlapping.every((span) => verifyOffsetSlice(overlapText, {
      startOffset: span.startOffset,
      endOffset: span.endOffset,
      text: span.matchedText,
    }))).toBe(true);
  });

  it('merges overlapping G4 findings deterministically while preserving all canonical text', () => {
    const canonicalText = 'Quantum federated learning systems require mathematical verification algorithms.';
    const firstStart = canonicalText.indexOf('Quantum federated learning');
    const firstEnd = firstStart + 'Quantum federated learning'.length;
    const secondStart = canonicalText.indexOf('federated learning systems');
    const secondEnd = secondStart + 'federated learning systems'.length;

    const segments = applyHighlights(canonicalText, [
      finding(canonicalText, firstStart, firstEnd, 'overlap-exact', 'EXACT_PHRASE'),
      finding(canonicalText, secondStart, secondEnd, 'overlap-token', 'TOKEN_OVERLAP'),
    ]);
    const marked = segments.filter((segment) => segment.findingId);

    expect(marked).toHaveLength(1);
    expect(marked[0]).toMatchObject({
      start: firstStart,
      end: secondEnd,
      text: canonicalText.slice(firstStart, secondEnd),
      method: 'EXACT_PHRASE',
    });
    expect(segments.map((segment) => segment.text).join('')).toBe(canonicalText);
  });

  it('keeps overlapping evidence spans attached to the correct rendered character intervals', () => {
    const canonicalText = '0123456789';
    const first = finding(canonicalText, 1, 6, 'span-a');
    const second = finding(canonicalText, 4, 9, 'span-b');
    const spans = resolveMatchedEvidenceSpans(canonicalText, [], [first, second]);
    const rendered = buildRenderedSegments(canonicalText, spans);

    expect(rendered.map((segment) => segment.text).join('')).toBe(canonicalText);
    expect(rendered[0]).toMatchObject({ text: '0', isMatch: false, startOffset: 0, endOffset: 1 });
    const overlap = rendered.find((segment) => segment.startOffset === 4 && segment.endOffset === 6);
    expect(overlap?.isMatch).toBe(true);
    expect(overlap?.spans.map((span) => span.spanId).sort()).toEqual(['span-a', 'span-b']);
    expect(rendered.every((segment, index) =>
      index === 0 || rendered[index - 1].endOffset === segment.startOffset,
    )).toBe(true);
  });

  it('defines line-ending normalization before calculating canonical offsets', () => {
    const built = buildCanonicalTextDocument('Header\r\nCopied passage\rFooter');
    expect(built.text).toBe('Header\nCopied passage\nFooter');

    const phrase = 'Copied passage\nFooter';
    const spans = findTextSpans(built.text, phrase);
    expect(spans).toHaveLength(1);
    expect(built.text.slice(spans[0].startOffset, spans[0].endOffset)).toBe(phrase);
    expect(built.characterCount).toBe(built.text.length);
  });

  it('escapes HTML in highlighted evidence and round-trips the original text exactly', () => {
    const canonicalText = '<script>alert("x")</script> & <b>copied evidence</b>';
    const start = canonicalText.indexOf('<b>copied evidence</b>');
    const end = canonicalText.length;
    const spans = resolveMatchedEvidenceSpans(
      canonicalText,
      [],
      [finding(canonicalText, start, end, 'html-evidence')],
    );
    const html = renderHighlightedHtml(canonicalText, spans);

    expect(html).toContain('&lt;script&gt;');
    expect(html).toContain('&lt;b&gt;copied evidence&lt;/b&gt;');
    expect(html).not.toContain('<script>');
    expect(stripHighlightingMarkup(html)).toBe(canonicalText);
  });
});

export function tokenize(text: string): string[] {
  return text.toLowerCase().match(/[a-z0-9+#]+/g) ?? [];
}

export class BM25Index {
  private docTokens: string[][];
  private docLengths: number[];
  private avgDocLen: number;
  private df: Map<string, number>;
  private nDocs: number;
  private k1 = 1.5;
  private b = 0.75;

  constructor(docs: string[]) {
    this.nDocs = docs.length;
    this.docTokens = docs.map((d) => tokenize(d));
    this.docLengths = this.docTokens.map((t) => t.length);
    const totalLen = this.docLengths.reduce((a, b) => a + b, 0);
    this.avgDocLen = this.nDocs > 0 ? totalLen / this.nDocs : 1;

    this.df = new Map<string, number>();
    for (const tokens of this.docTokens) {
      const unique = new Set(tokens);
      for (const term of unique) {
        this.df.set(term, (this.df.get(term) ?? 0) + 1);
      }
    }
  }

  scoreAll(query: string): Array<{ score: number; matchedTerms: string[] }> {
    const qTokens = Array.from(new Set(tokenize(query)));
    if (qTokens.length === 0) {
      return this.docTokens.map(() => ({ score: 0, matchedTerms: [] }));
    }

    return this.docTokens.map((tokens, docIdx) => {
      const tfMap = new Map<string, number>();
      for (const t of tokens) {
        tfMap.set(t, (tfMap.get(t) ?? 0) + 1);
      }
      const docLen = this.docLengths[docIdx];
      let score = 0;
      const matchedTerms: string[] = [];

      for (const qt of qTokens) {
        const tf = tfMap.get(qt) ?? 0;
        if (tf === 0) continue;
        matchedTerms.push(qt);
        const dfVal = this.df.get(qt) ?? 0;
        const idf = Math.log((this.nDocs - dfVal + 0.5) / (dfVal + 0.5) + 1);
        const denom = tf + this.k1 * (1 - this.b + this.b * (docLen / this.avgDocLen));
        score += idf * ((tf * (this.k1 + 1)) / denom);
      }

      return { score, matchedTerms };
    });
  }
}

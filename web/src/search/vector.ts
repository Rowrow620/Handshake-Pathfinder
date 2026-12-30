import { Projector } from '../types';
import { tokenize } from './bm25';

export class DenseProjector {
  private vocabIdx: Map<string, number>;
  private idf: number[];
  private weights: number[][];
  private intercept: number[];
  private dims: number;

  constructor(projector: Projector) {
    this.vocabIdx = new Map();
    projector.vocab.forEach((term, i) => this.vocabIdx.set(term, i));
    this.idf = projector.idf;
    this.weights = projector.weights;
    this.intercept = projector.intercept;
    this.dims = projector.intercept.length;
  }

  projectQuery(query: string): number[] {
    const tokens = tokenize(query);
    if (tokens.length === 0) {
      return new Array(this.dims).fill(0);
    }

    const terms = [...tokens];
    for (let i = 0; i < tokens.length - 1; i++) {
      terms.push(`${tokens[i]} ${tokens[i + 1]}`);
    }

    const tfCounts = new Map<number, number>();
    for (const term of terms) {
      const idx = this.vocabIdx.get(term);
      if (idx !== undefined) {
        tfCounts.set(idx, (tfCounts.get(idx) ?? 0) + 1);
      }
    }

    if (tfCounts.size === 0) {
      return new Array(this.dims).fill(0);
    }

    const sparse = new Map<number, number>();
    let normSq = 0;
    for (const [idx, cnt] of tfCounts.entries()) {
      const val = (1 + Math.log(cnt)) * this.idf[idx];
      sparse.set(idx, val);
      normSq += val * val;
    }

    const sparseNorm = Math.sqrt(normSq) || 1;
    const out = [...this.intercept];
    for (const [idx, val] of sparse.entries()) {
      const normalized = val / sparseNorm;
      const row = this.weights[idx];
      for (let d = 0; d < this.dims; d++) {
        out[d] += normalized * row[d];
      }
    }

    let outNormSq = 0;
    for (let d = 0; d < this.dims; d++) {
      outNormSq += out[d] * out[d];
    }
    const outNorm = Math.sqrt(outNormSq) || 1;
    for (let d = 0; d < this.dims; d++) {
      out[d] /= outNorm;
    }
    return out;
  }
}

export function cosineDot(a: number[], b: number[]): number {
  let sum = 0;
  const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i++) {
    sum += a[i] * b[i];
  }
  return sum;
}

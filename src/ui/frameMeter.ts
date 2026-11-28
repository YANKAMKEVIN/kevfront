/**
 * Mesure du coût des images (simulation + rendu), sans allocation par image :
 * un anneau de 120 valeurs. Lue par les tests de performance (`__kev.frameStats`).
 */
export class FrameMeter {
  private readonly work = new Float32Array(120);
  private readonly gap = new Float32Array(120);
  private n = 0;

  /** `work` : durée du travail de l'image ; `gap` : intervalle depuis l'image précédente (ms). */
  add(work: number, gap: number): void {
    const i = this.n++ % this.work.length;
    this.work[i] = work;
    this.gap[i] = gap;
  }

  reset(): void {
    this.n = 0;
  }

  /** Moyenne et 95e centile du travail, intervalle moyen et images par seconde. */
  stats(): { frames: number; avgWork: number; p95Work: number; avgGap: number; fps: number } {
    const k = Math.min(this.n, this.work.length);
    if (k === 0) return { frames: 0, avgWork: 0, p95Work: 0, avgGap: 0, fps: 0 };
    const work = Array.from(this.work.subarray(0, k)).sort((a, b) => a - b);
    const gaps = this.gap.subarray(0, k);
    let sw = 0;
    let sg = 0;
    for (let i = 0; i < k; i++) {
      sw += work[i] as number;
      sg += gaps[i] as number;
    }
    const avgGap = sg / k;
    return { frames: this.n, avgWork: sw / k, p95Work: work[Math.min(k - 1, Math.floor(k * 0.95))] as number, avgGap, fps: avgGap > 0 ? 1000 / avgGap : 0 };
  }
}

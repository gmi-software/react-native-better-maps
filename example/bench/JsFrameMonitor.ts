import { nativeNow } from '../modules/frame-stats';

/**
 * Stamps every `requestAnimationFrame` callback on the native clock.
 *
 * The callbacks run on the JS thread, so a long gap between two of them is a
 * stretch in which the JS thread could not serve a frame. The host summarizer
 * turns the stamps into intervals.
 */
export class JsFrameMonitor {
  private stamps: number[] = [];
  private handle: number | null = null;

  begin(): void {
    this.stamps = [];
    const tick = () => {
      this.stamps.push(nativeNow());
      this.handle = requestAnimationFrame(tick);
    };
    this.handle = requestAnimationFrame(tick);
  }

  end(): number[] {
    if (this.handle != null) {
      cancelAnimationFrame(this.handle);
    }
    this.handle = null;
    return this.stamps;
  }
}

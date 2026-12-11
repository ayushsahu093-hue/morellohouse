import type { TextureSource } from './webgl';

export const CLIP_URL =
  'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20261210_171916_9f530c06-4809-4ecf-9052-1e9b716f0c8e.mp4';

export const STILL_URL =
  'https://images.higgs.ai/?default=1&output=webp&url=https%3A%2F%2Fd8j0ntlcm91z4.cloudfront.net%2Fuser_38xzZboKViGWJOttwIXH07lWA1P%2Fhf_20261210_171720_a6fb38d4-4bf8-4a45-b2ae-01b97577a138.png&w=810&q=85';

export const CLIP_FPS = 25;
export const TOTAL_FRAMES = 306;
const LRU_LIMIT = 48;

const WORKER_SOURCE = `
'use strict';
importScripts('https://unpkg.com/mp4box@0.5.2/dist/mp4box.all.min.js');

self.onmessage = async function (e) {
  const url = e.data && e.data.url;
  if (!url) return;

  try {
    if (typeof VideoDecoder === 'undefined' || typeof EncodedVideoChunk === 'undefined' || typeof OffscreenCanvas === 'undefined') {
      throw new Error('WebCodecs or OffscreenCanvas is not supported in this browser');
    }

    const res = await fetch(url, { mode: 'cors' });
    if (!res.ok) {
      throw new Error('Failed to fetch clip: HTTP ' + res.status);
    }
    const buf = await res.arrayBuffer();
    buf.fileStart = 0;

    const mp4 = MP4Box.createFile();
    let trackInfo = null;
    let description = null;
    const samples = [];

    mp4.onError = function (err) {
      self.postMessage({ err: String(err) });
    };

    mp4.onReady = function (info) {
      const track = info.videoTracks && info.videoTracks[0];
      if (!track) {
        self.postMessage({ err: 'No video track found in MP4' });
        return;
      }
      trackInfo = track;

      const trak = mp4.getTrackById(track.id);
      const entry = trak && trak.mdia && trak.mdia.minf && trak.mdia.minf.stbl && trak.mdia.minf.stbl.stsd && trak.mdia.minf.stbl.stsd.entries[0];
      const box = entry && (entry.avcC || entry.hvcC || entry.vpcC || entry.av1C);
      if (box) {
        const stream = new DataStream(undefined, 0, DataStream.BIG_ENDIAN);
        box.write(stream);
        description = new Uint8Array(stream.buffer, 8);
      }

      mp4.setExtractionOptions(track.id, null, { nbSamples: 100000 });
      mp4.start();
    };

    mp4.onSamples = function (_id, _user, list) {
      for (let i = 0; i < list.length; i++) {
        samples.push(list[i]);
      }
    };

    mp4.appendBuffer(buf);
    mp4.flush();

    if (!trackInfo || samples.length === 0) {
      throw new Error('MP4 demux produced no video samples');
    }

    const POOL_SIZE = 6;
    const pool = [];
    for (let p = 0; p < POOL_SIZE; p++) {
      const c = new OffscreenCanvas(810, 1080);
      pool.push({ canvas: c, ctx: c.getContext('2d', { alpha: false }) });
    }

    let pendingEncodes = 0;
    let decoderError = null;
    const encodePromises = [];

    const decoder = new VideoDecoder({
      output: function (frame) {
        const idx = Math.round((frame.timestamp / 1e6) * 25);
        const slot = pool.pop() || (() => {
          const c = new OffscreenCanvas(810, 1080);
          return { canvas: c, ctx: c.getContext('2d', { alpha: false }) };
        })();

        slot.ctx.drawImage(frame, 0, 0, 810, 1080);
        frame.close();

        pendingEncodes++;
        const pr = slot.canvas
          .convertToBlob({ type: 'image/jpeg', quality: 0.9 })
          .then(function (blob) {
            self.postMessage({ i: idx, blob: blob });
          })
          .catch(function (err) {
            decoderError = err;
          })
          .finally(function () {
            pendingEncodes--;
            if (pool.length < POOL_SIZE) {
              pool.push(slot);
            }
          });
        encodePromises.push(pr);
      },
      error: function (err) {
        decoderError = err;
        self.postMessage({ err: String(err) });
      },
    });

    const codedWidth = (trackInfo.video && trackInfo.video.width) || trackInfo.track_width || 1248;
    const codedHeight = (trackInfo.video && trackInfo.video.height) || trackInfo.track_height || 1664;

    const config = {
      codec: trackInfo.codec,
      codedWidth: codedWidth,
      codedHeight: codedHeight,
    };
    if (description) {
      config.description = description;
    }

    decoder.configure(config);

    for (let sIdx = 0; sIdx < samples.length; sIdx++) {
      if (decoderError) throw decoderError;
      while (decoder.decodeQueueSize > 8 || pendingEncodes > 6) {
        await new Promise(function (r) { setTimeout(r, 4); });
        if (decoderError) throw decoderError;
      }
      const s = samples[sIdx];
      const chunk = new EncodedVideoChunk({
        type: s.is_sync ? 'key' : 'delta',
        timestamp: Math.round((s.cts * 1e6) / s.timescale),
        duration: Math.round((s.duration * 1e6) / s.timescale),
        data: s.data,
      });
      decoder.decode(chunk);
    }

    await decoder.flush();
    await Promise.all(encodePromises);
    decoder.close();

    if (decoderError) {
      throw decoderError;
    }
    self.postMessage({ done: true });
  } catch (err) {
    self.postMessage({ err: err && err.message ? err.message : String(err) });
  }
};
`;

export interface FrameSelection {
  sourceA: TextureSource | null;
  sourceB: TextureSource | null;
  mix: number;
  forceUploadA: boolean;
  forceUploadB: boolean;
}

export class StoryMediaProvider {
  private frames: Array<Blob | undefined> = new Array(TOTAL_FRAMES);
  private lru = new Map<number, ImageBitmap>();
  private decoding = new Set<number>();
  private lastGoodBitmap: ImageBitmap | null = null;
  private lastGoodIndex = -1;

  private stillImg: HTMLImageElement;
  private stillReady = false;

  private worker: Worker | null = null;
  private workerUrl: string | null = null;

  private fallbackVideo: HTMLVideoElement | null = null;
  private usingFallbackVideo = false;
  private fallbackVideoReady = false;
  private lastVideoTime = -1;

  public decodedCount = 0;
  public allDecoded = false;

  private onReadyForIntro?: () => void;
  private introNotified = false;

  constructor(onReadyForIntro?: () => void) {
    this.onReadyForIntro = onReadyForIntro;

    this.stillImg = new Image();
    this.stillImg.crossOrigin = 'anonymous';
    this.stillImg.decoding = 'async';
    this.stillImg.onload = () => {
      this.stillReady = true;
    };
    this.stillImg.src = STILL_URL;

    this.startDecoder();
  }

  public isClipReady(): boolean {
    return this.decodedCount >= 56 || this.fallbackVideoReady;
  }

  private notifyIntroReady(): void {
    if (!this.introNotified && this.isClipReady()) {
      this.introNotified = true;
      this.onReadyForIntro?.();
    }
  }

  private startDecoder(): void {
    const supportsWebCodecs =
      typeof Worker !== 'undefined' &&
      typeof VideoDecoder !== 'undefined' &&
      typeof EncodedVideoChunk !== 'undefined' &&
      typeof OffscreenCanvas !== 'undefined';

    if (!supportsWebCodecs) {
      this.activateVideoFallback();
      return;
    }

    try {
      const blob = new Blob([WORKER_SOURCE], { type: 'application/javascript' });
      this.workerUrl = URL.createObjectURL(blob);
      const worker = new Worker(this.workerUrl);
      this.worker = worker;

      worker.onmessage = (ev: MessageEvent) => {
        const msg = ev.data;
        if (!msg) return;
        if (msg.err) {
          this.cleanupWorker();
          if (this.decodedCount < 56) {
            this.activateVideoFallback();
          }
          return;
        }
        if (msg.done) {
          this.allDecoded = true;
          this.cleanupWorker();
          if (this.decodedCount > 0) {
            this.introNotified = true;
            this.onReadyForIntro?.();
          }
          return;
        }
        if (typeof msg.i === 'number' && msg.blob instanceof Blob) {
          const i = msg.i;
          if (i >= 0 && i < TOTAL_FRAMES) {
            if (!this.frames[i]) {
              this.decodedCount++;
            }
            this.frames[i] = msg.blob;
            if (i < 12) {
              this.requestBitmap(i);
            }
            if (this.decodedCount >= 56) {
              this.notifyIntroReady();
            }
          }
        }
      };

      worker.onerror = () => {
        this.cleanupWorker();
        if (this.decodedCount < 56) {
          this.activateVideoFallback();
        }
      };

      worker.postMessage({ url: CLIP_URL });
    } catch {
      this.cleanupWorker();
      this.activateVideoFallback();
    }
  }

  private cleanupWorker(): void {
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
    }
    if (this.workerUrl) {
      URL.revokeObjectURL(this.workerUrl);
      this.workerUrl = null;
    }
  }

  private activateVideoFallback(): void {
    if (this.usingFallbackVideo) return;
    this.usingFallbackVideo = true;

    const video = document.createElement('video');
    video.crossOrigin = 'anonymous';
    video.muted = true;
    video.playsInline = true;
    video.preload = 'auto';
    video.setAttribute('playsinline', '');
    video.setAttribute('muted', '');

    const markReady = () => {
      if (!this.fallbackVideoReady && video.readyState >= 2) {
        this.fallbackVideoReady = true;
        this.notifyIntroReady();
      }
    };

    video.addEventListener('loadeddata', markReady);
    video.addEventListener('canplay', markReady);
    video.src = CLIP_URL;
    video.load();
    this.fallbackVideo = video;
  }

  private touchBitmap(idx: number): ImageBitmap | null {
    const bmp = this.lru.get(idx);
    if (!bmp) return null;
    // Refresh recency in Map insertion order
    this.lru.delete(idx);
    this.lru.set(idx, bmp);
    return bmp;
  }

  private setLastGood(idx: number, bmp: ImageBitmap): void {
    if (this.lastGoodBitmap === bmp) return;
    const prev = this.lastGoodBitmap;
    const prevIdx = this.lastGoodIndex;
    this.lastGoodBitmap = bmp;
    this.lastGoodIndex = idx;
    // Close old pinned bitmap only if it is no longer in the LRU cache
    if (prev && this.lru.get(prevIdx) !== prev) {
      try {
        prev.close();
      } catch {
        // Ignore already-closed bitmaps
      }
    }
  }

  private requestBitmap(idx: number): void {
    if (idx < 0 || idx >= TOTAL_FRAMES) return;
    if (this.lru.has(idx) || this.decoding.has(idx)) return;
    const blob = this.frames[idx];
    if (!blob) return;

    this.decoding.add(idx);
    createImageBitmap(blob)
      .then((bmp) => {
        this.decoding.delete(idx);
        if (this.lru.has(idx)) {
          bmp.close();
          return;
        }
        while (this.lru.size >= LRU_LIMIT) {
          const oldestKey = this.lru.keys().next().value;
          if (oldestKey === undefined) break;
          const oldestBmp = this.lru.get(oldestKey);
          this.lru.delete(oldestKey);
          if (oldestBmp && oldestBmp !== this.lastGoodBitmap) {
            try {
              oldestBmp.close();
            } catch {
              // Ignore
            }
          }
        }
        this.lru.set(idx, bmp);
      })
      .catch(() => {
        this.decoding.delete(idx);
      });
  }

  public getDrawSources(ct: number): FrameSelection {
    // Fallback video path
    if (this.usingFallbackVideo && this.fallbackVideo && this.fallbackVideoReady) {
      const video = this.fallbackVideo;
      const clamped = Math.max(0, Math.min(ct, (TOTAL_FRAMES - 1) / CLIP_FPS));
      if (!video.seeking && Math.abs(video.currentTime - clamped) > 0.025) {
        try {
          video.currentTime = clamped;
        } catch {
          // Ignore seek errors before metadata stabilizes
        }
      }
      const changed = video.currentTime !== this.lastVideoTime;
      this.lastVideoTime = video.currentTime;
      return {
        sourceA: video,
        sourceB: video,
        mix: 0,
        forceUploadA: changed,
        forceUploadB: changed,
      };
    }

    // Primary WebCodecs ImageBitmap LRU path
    if (this.decodedCount > 0) {
      const f = Math.max(0, Math.min(ct * CLIP_FPS, TOTAL_FRAMES - 1));
      const iA = Math.floor(f);
      const iB = Math.min(iA + 1, TOTAL_FRAMES - 1);
      const mix = f - iA;

      // Look-ahead requests: i - 3 ... i + 8
      for (let k = iA - 3; k <= iA + 8; k++) {
        this.requestBitmap(k);
      }

      const bmpA = this.touchBitmap(iA);
      const bmpB = iB === iA ? bmpA : this.touchBitmap(iB);

      if (bmpA) {
        this.setLastGood(iA, bmpA);
      } else if (bmpB) {
        this.setLastGood(iB, bmpB);
      }

      if (bmpA && bmpB) {
        return {
          sourceA: bmpA,
          sourceB: bmpB,
          mix,
          forceUploadA: false,
          forceUploadB: false,
        };
      }

      if (bmpA) {
        return {
          sourceA: bmpA,
          sourceB: bmpA,
          mix: 0,
          forceUploadA: false,
          forceUploadB: false,
        };
      }

      if (bmpB) {
        return {
          sourceA: bmpB,
          sourceB: bmpB,
          mix: 0,
          forceUploadA: false,
          forceUploadB: false,
        };
      }

      if (this.lastGoodBitmap) {
        return {
          sourceA: this.lastGoodBitmap,
          sourceB: this.lastGoodBitmap,
          mix: 0,
          forceUploadA: false,
          forceUploadB: false,
        };
      }
    }

    // Load still until frames are ready
    if (this.stillReady) {
      return {
        sourceA: this.stillImg,
        sourceB: this.stillImg,
        mix: 0,
        forceUploadA: false,
        forceUploadB: false,
      };
    }

    return {
      sourceA: null,
      sourceB: null,
      mix: 0,
      forceUploadA: false,
      forceUploadB: false,
    };
  }
}

import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { WavStream } from "@/domain/wavStream";
import { playAudioStream } from "@/store/audioPlayer";
import { getAudioContext } from "@/store/audioContext";

vi.mock("@/store/audioContext", () => ({
  getAudioContext: vi.fn(),
  isAudioContextAvailable: () => false,
  audioContextStorePlugins: [],
}));

const sampleRate = 256;
const samplesPerChunk = 256; // 1チャンク1秒

/** 時刻が進まないAudioContextのモック。出力デバイスの起動が遅れている状態を再現する。 */
function createStalledAudioContextMock() {
  const sources: { onended: (() => void) | null; stop: () => void }[] = [];
  const context = {
    state: "running",
    currentTime: 0,
    destination: {},
    createBuffer: (_: number, length: number, sampleRate: number) => ({
      duration: length / sampleRate,
      getChannelData: () => new Float32Array(length),
    }),
    createBufferSource: () => {
      const source = {
        buffer: null,
        onended: null,
        connect: vi.fn(),
        disconnect: vi.fn(),
        start: vi.fn(),
        stop: vi.fn(),
      };
      sources.push(source);
      return source;
    },
  };
  return { context: context as unknown as AudioContext, sources };
}

function createWavStreamMock(numChunks: number) {
  return {
    readHeader: () => Promise.resolve({ sampleRate }),
    async *readSamples() {
      for (let i = 0; i < numChunks; i++) {
        yield [
          new Float32Array(samplesPerChunk),
          new Float32Array(samplesPerChunk),
        ];
      }
    },
  } as unknown as WavStream;
}

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

test("AudioContextの時刻が遅れていても、最後のチャンクが鳴り終わるまで停止しない", async () => {
  const { context, sources } = createStalledAudioContextMock();
  vi.mocked(getAudioContext).mockReturnValue(context);

  let finished = false;
  const playing = playAudioStream(
    createWavStreamMock(2),
    0,
    new AbortController().signal,
  ).then(() => {
    finished = true;
  });

  // 実時間では再生時間（2秒）を過ぎている
  await vi.advanceTimersByTimeAsync(3000);
  expect(sources).toHaveLength(2);
  expect(finished).toBe(false);
  expect(sources[1].stop).not.toHaveBeenCalled();

  // 途中のチャンクが終わっただけでは完了しない
  sources[0].onended?.();
  await vi.advanceTimersByTimeAsync(0);
  expect(finished).toBe(false);

  sources[1].onended?.();
  await playing;
  expect(finished).toBe(true);
});

test("再生中に中断すると、最後まで待たずに停止する", async () => {
  const { context, sources } = createStalledAudioContextMock();
  vi.mocked(getAudioContext).mockReturnValue(context);

  const abortController = new AbortController();
  const playing = playAudioStream(
    createWavStreamMock(1),
    0,
    abortController.signal,
  );
  await vi.advanceTimersByTimeAsync(100);

  abortController.abort();
  await playing;
  expect(sources[0].stop).toHaveBeenCalled();
});

test("再生するチャンクがなければすぐに完了する", async () => {
  const { context } = createStalledAudioContextMock();
  vi.mocked(getAudioContext).mockReturnValue(context);

  await expect(
    playAudioStream(createWavStreamMock(0), 0, new AbortController().signal),
  ).resolves.toBeUndefined();
});

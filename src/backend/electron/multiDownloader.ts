import fs from "node:fs";
import path from "node:path";
import { net } from "electron";
import { createLogger } from "@/helpers/log";
import type { ProgressCallback } from "@/helpers/progressHelper";

const log = createLogger("multiDownloader");

export type RemoteFileInfo = {
  url: string;
  size: number;
  name: string;
};

/**
 * 複数のファイルを並列にダウンロードするクラス。
 * ダウンロードしたファイルは、[Symbol.asyncDispose]で削除される。
 *
 * downloadDirに元からあるファイルを上書き・削除しないように、
 * ファイルはdownloadDir内に作成した一時フォルダに保存される。
 */
export class MultiDownloader {
  private internalDownloadedPaths: string[] = [];
  private tempDir: string | undefined;
  public readonly totalBytes: number;

  constructor(
    public downloadDir: string,
    public remoteFiles: RemoteFileInfo[],
    private callbacks?: { onProgress: ProgressCallback<"download"> },
  ) {
    // ダウンロード進捗の初期化
    callbacks?.onProgress?.({ type: "download", progress: 0 });

    let totalBytes = 0;
    for (const file of remoteFiles) {
      totalBytes += file.size;
    }

    this.totalBytes = totalBytes;
  }

  async download() {
    const tempDir = await fs.promises.mkdtemp(
      path.join(this.downloadDir, "voicevox-download-"),
    );
    this.tempDir = tempDir;

    let downloadedBytes = 0;
    const abort = new AbortController();
    const downloads = this.remoteFiles.map(async (p, i) => {
      try {
        const { url, name } = p;
        log.info(`Download ${name} from ${url}`);

        const res = await net.fetch(url, { signal: abort.signal });
        if (!res.ok || res.body == null)
          throw new Error(`Failed to download ${name} from ${url}`);
        const downloadPath = path.join(tempDir, name);
        this.internalDownloadedPaths[i] = downloadPath;

        // ファイルに書き込む
        await using file = await fs.promises.open(downloadPath, "w");
        await res.body.pipeTo(
          new WritableStream({
            write: async (chunk) => {
              await file.writeFile(chunk);
              downloadedBytes += chunk.length;
              this.callbacks?.onProgress?.({
                type: "download",
                progress: (downloadedBytes / this.totalBytes) * 100,
              });
            },
          }),
        );

        log.info(`Downloaded ${name} to ${downloadPath}`);

        // TODO: ハッシュチェック
      } catch (error) {
        abort.abort();
        throw error;
      }
    });

    try {
      await Promise.all(downloads);
    } finally {
      // 書き込み中のまま一時フォルダが削除されないように、中断したものも含めて終了を待つ
      await Promise.allSettled(downloads);
    }
  }

  get downloadedPaths() {
    return this.internalDownloadedPaths.filter((p) => p != undefined);
  }

  async [Symbol.asyncDispose]() {
    if (this.tempDir == undefined) return;

    // ダウンロードしたファイルを一時フォルダごと削除
    log.info(`Delete downloaded files: ${this.tempDir}`);
    await fs.promises.rm(this.tempDir, {
      recursive: true,
      force: true,
      maxRetries: 3,
    });
  }
}

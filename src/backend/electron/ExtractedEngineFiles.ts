import fs from "node:fs";
import { moveFile } from "move-file";
import type { MinimumEngineManifestType } from "@/type/preload";

/**
 * VVPPインストール直前に展開されたエンジンファイル群。
 * 実態はディレクトリ。
 *
 * `await using`で宣言すると、スコープを抜けるときに展開先のディレクトリを自動で削除する。
 * ただし、`move`で移動したあとや、`transferOwnership`で所有権を渡したあとは何もしない。
 */
export class ExtractedEngineFiles {
  private manifest: MinimumEngineManifestType;
  private extractedEngineDir: string;
  /** 展開先のディレクトリを後処理する責任を持っているかどうか */
  private isOwner = true;

  constructor(params: {
    manifest: MinimumEngineManifestType;
    engineDir: string;
  }) {
    this.manifest = params.manifest;
    this.extractedEngineDir = params.engineDir;
  }

  getManifest() {
    return this.manifest;
  }

  getExtractedEngineDir() {
    return this.extractedEngineDir;
  }

  async move(destDir: string) {
    this.assertOwner();
    await moveFile(this.extractedEngineDir, destDir);
    this.isOwner = false;
  }

  /**
   * 所有権を新しいインスタンスに移す。
   * スコープを抜けたあとも展開したファイルを残したいときに使う。
   */
  transferOwnership(): ExtractedEngineFiles {
    this.assertOwner();
    this.isOwner = false;
    return new ExtractedEngineFiles({
      manifest: this.manifest,
      engineDir: this.extractedEngineDir,
    });
  }

  async [Symbol.asyncDispose]() {
    if (!this.isOwner) return;
    await fs.promises.rm(this.extractedEngineDir, {
      recursive: true,
      force: true,
    });
    this.isOwner = false;
  }

  private assertOwner() {
    if (!this.isOwner) {
      throw new Error(
        "展開されたエンジンファイル群は、すでに移動・削除されているか、所有権が移っています。",
      );
    }
  }
}

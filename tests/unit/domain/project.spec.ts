import fs from "node:fs";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { migrateProjectFileObject } from "@/infrastructures/projectFile/migration";
import { EngineId, SpeakerId, StyleId } from "@/type/preload";
import { resetMockMode } from "@/helpers/random";
import path from "@/helpers/path";

const engineId = EngineId("074fc39e-678b-4c13-8916-ffca8d505d1d");

const vvprojDir = "tests/unit/domain/vvproj/";

beforeEach(() => {
  resetMockMode();
});

describe("migrateProjectFileObject", () => {
  test("v0.14.11", async () => {
    // ８期生のプロジェクトファイル
    const vvprojFile = path.join(vvprojDir, "0.14.11.vvproj");
    const projectData: unknown = JSON.parse(
      fs.readFileSync(vvprojFile, "utf-8"),
    );

    // マイグレーションのテスト
    const project = await migrateProjectFileObject(projectData, {
      fetchMoraData: async () => {
        throw new Error("fetchMoraData is not implemented");
      },
      voices: [
        {
          engineId,
          speakerId: SpeakerId("04dbd989-32d0-40b4-9e71-17c920f2a8a9"),
          styleId: StyleId(67),
        },
        {
          engineId,
          speakerId: SpeakerId("dda44ade-5f9c-4a3a-9d2c-2a976c7476d9"),
          styleId: StyleId(68),
        },
        ...[69, 70, 71, 72, 73].map((styleId) => ({
          engineId,
          speakerId: SpeakerId("287aa49f-e56b-4530-a469-855776c84a8d"),
          styleId: StyleId(styleId),
        })),
        {
          engineId,
          speakerId: SpeakerId("97a4af4b-086e-4efd-b125-7ae2da85e697"),
          styleId: StyleId(74),
        },
      ],
      showNewerVersionWarningDialog: async () => false,
    });

    // スナップショットテスト
    expect(project).toMatchSnapshot();
  });
});

test("未来のバージョンのプロジェクトを読み込むと警告を出す", async () => {
  const vvprojFile = path.join(vvprojDir, "0.14.11.vvproj");
  const projectData = JSON.parse(fs.readFileSync(vvprojFile, "utf-8")) as {
    appVersion: string;
    [key: string]: unknown;
  };
  projectData.appVersion = "9999.9999.9999"; // 未来のバージョンに書き換え

  const showNewerVersionWarningDialog = vi.fn(async () => false);
  const project = await migrateProjectFileObject(projectData, {
    fetchMoraData: async () => {
      throw new Error("fetchMoraData is not implemented");
    },
    voices: [],
    showNewerVersionWarningDialog,
  });
  expect(showNewerVersionWarningDialog).toHaveBeenCalled();
  expect(project).toEqual("projectCreatedByNewerVersion");
});

describe("プレビュー版や-dev版で保存したプロジェクトを開く", () => {
  const trackId = "00000000-0000-4000-0000-0000000000aa";
  const audioKey = "00000000-0000-4000-0000-0000000000bb";
  const noteId = "00000000-0000-4000-0000-0000000000cc";

  const migrate = async (projectData: unknown) => {
    const project = await migrateProjectFileObject(projectData, {
      fetchMoraData: async () => {
        throw new Error("fetchMoraData is not implemented");
      },
      voices: [],
      showNewerVersionWarningDialog: async () => false,
    });
    if (project === "projectCreatedByNewerVersion") {
      throw new Error("project is created by newer version");
    }
    return project;
  };

  // 全ての値を初期値とは異なるものにした、最新の形式のプロジェクト
  const createProjectData = (appVersion: string) => ({
    appVersion,
    talk: {
      audioKeys: [audioKey],
      audioItems: {
        [audioKey]: {
          text: "テスト",
          voice: {
            engineId,
            speakerId: "04dbd989-32d0-40b4-9e71-17c920f2a8a9",
            styleId: 0,
          },
          query: {
            accentPhrases: [],
            speedScale: 1,
            pitchScale: 0,
            intonationScale: 1,
            volumeScale: 1,
            pauseLengthScale: 1.5,
            prePhonemeLength: 0.1,
            postPhonemeLength: 0.1,
            outputSamplingRate: 24000,
            outputStereo: false,
          },
        },
      },
    },
    song: {
      tpqn: 480,
      tempos: [{ position: 0, bpm: 120 }],
      timeSignatures: [{ measureNumber: 1, beats: 4, beatType: 4 }],
      tracks: {
        [trackId]: {
          name: "テストトラック",
          singer: { engineId, styleId: 3000 },
          singingTeacher: { styleId: 6001 },
          keyRangeAdjustment: 1,
          volumeRangeAdjustment: 2,
          notes: [
            {
              id: noteId,
              position: 0,
              duration: 480,
              noteNumber: 60,
              lyric: "ド",
              phonemeSeedSource: 1,
            },
          ],
          pitchEditData: [440],
          volumeEditData: [1],
          tensionEditData: [1],
          phonemeTimingEditData: {
            [noteId]: [{ phonemeIndexInNote: 0, offsetSeconds: 0.1 }],
          },
          solo: true,
          mute: true,
          gain: 0.5,
          pan: 0.5,
        },
      },
      trackOrder: [trackId],
    },
  });

  test.each([
    "0.20.0-dev",
    "0.20.0-preview.0",
    "0.22.0-dev",
    "0.24.0-dev",
    "0.26.0-dev",
    "0.27.0-dev",
    "0.27.0-preview.0",
  ])("%sのプロジェクトに既にあるデータは変わらない", async (appVersion) => {
    const project = await migrate(createProjectData(appVersion));

    const expected = createProjectData(appVersion);
    expect(project.talk).toEqual(expected.talk);
    expect(project.song).toEqual(expected.song);
  });

  test("0.19.0-devのプロジェクトに既にある声量調整値とピッチ編集値は変わらない", async () => {
    // 0.20.0より前の形式なので、tracksは配列
    const projectData = createProjectData("0.19.0-dev");
    const project = await migrate({
      ...projectData,
      song: {
        ...projectData.song,
        tracks: Object.values(projectData.song.tracks),
        trackOrder: undefined,
      },
    });

    expect(project.song.trackOrder).toHaveLength(1);
    const track = project.song.tracks[project.song.trackOrder[0]];
    expect(track.volumeRangeAdjustment).toBe(2);
    expect(track.pitchEditData).toEqual([440]);
  });

  test("0.17.1-devのプロジェクトに既にある声量調整値は変わらない", async () => {
    const projectData = createProjectData("0.17.1-dev");
    const project = await migrate({
      ...projectData,
      song: {
        ...projectData.song,
        tracks: Object.values(projectData.song.tracks),
        trackOrder: undefined,
      },
    });

    const track = project.song.tracks[project.song.trackOrder[0]];
    expect(track.volumeRangeAdjustment).toBe(2);
  });

  test("0.20.0-devのプロジェクトにトラック名などがない場合は初期値を補う", async () => {
    const projectData = createProjectData("0.20.0-dev");
    const { name, solo, mute, gain, pan, ...oldTrack } =
      projectData.song.tracks[trackId];
    const project = await migrate({
      ...projectData,
      song: { ...projectData.song, tracks: { [trackId]: oldTrack } },
    });

    expect(project.song.trackOrder).toEqual([trackId]);
    expect(Object.values(project.song.tracks)).toEqual([
      {
        ...oldTrack,
        name: "無名トラック",
        solo: false,
        mute: false,
        gain: 1,
        pan: 0,
      },
    ]);
  });
});

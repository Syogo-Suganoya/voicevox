# CLIオプション

VOICEVOXは、コマンドライン引数を指定して起動することで、画面を開かずに一部の操作を行えます。

## エンジンのインストール

`--install-engine` を指定すると、GUIを開かずにデフォルトエンジンをダウンロードしてインストールし、終了します。

実行前にVOICEVOXを終了してください。例えば、WindowsのPowerShellでx64向けのCPU版をインストールするには、次のコマンドを実行します。

```powershell
Start-Process -FilePath "$env:LOCALAPPDATA/Programs\VOICEVOX\VOICEVOX.exe" -ArgumentList "--install-engine --target windows-x64-cpu" -Wait
```

<!-- TODO: Runtime Target についてちゃんとしたドキュメントを作る -->
`--target` には、[エンジンの配布情報](https://voicevox.hiroshiba.jp/latestDefaultEngineInfos.json)の`packages` のキーを指定してください。

進捗は標準出力に表示されます。
使い方を確認するには `--install-engine --help` を指定してください。
